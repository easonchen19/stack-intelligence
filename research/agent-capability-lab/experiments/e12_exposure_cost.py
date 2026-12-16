"""E12: the cost of exposing tools to a model, and where capabilities overlap (offline, modelled).

Exposure cost. For each held-out MCP-Atlas task, the definition tokens a model would read per request under five
exposure strategies, multiplied by the task's model turns: the sequential tool-call steps of its reference solution,
plus one turn for the final answer (tool definitions are re-sent with every request). Dollar figures apply Anthropic
list input prices to those counts. This is a model, not a measurement:
  - counts use the o200k_base tokenizer; Claude's tokenizers count the same text differently;
  - 67 of the 220 benchmark tools have no recovered definition and are counted by name only (lower bound);
  - the task prompt, tool results, model output, thinking and prompt caching are all excluded.

Overlap. Reads committed E02 (identical definitions), E06 (supply per capability; candidate alternatives for the
benchmark's reference tools) and E05 (capabilities that co-occur in tasks) results. Nothing new is inferred here:
alternatives remain unvalidated similarity candidates, and co-occurrence describes reference solutions only."""
from __future__ import annotations

import json

import numpy as np
import polars as pl

from common.paths import RESULTS
from experiments.common import bootstrap_mean_ci, describe, save_config, save_json, save_table
from taxonomy.taxonomy import LEAVES, PARENTS

E = "e12_cost_overlap"
RETRIEVAL_METHOD = "capability_aware"  # best recall@5 and @10 in E07 environment B, parameters frozen on dev tasks
SHORTLIST_K = (20, 10, 5)
COS_MAIN = "0.8"
# Anthropic list input prices, USD per million tokens (same source and date as the E08-E10 budget plan). Claude Haiku
# 5.5's price applies to prompts of 100K tokens or fewer; every modelled request here is below that.
PRICES_AS_OF = "2026-11-03"
INPUT_PRICE = {"claude-haiku-5-5": 0.10, "claude-sonnet-5-5": 2.00, "claude-opus-5-5": 4.00}
MODEL_LABEL = {"claude-haiku-5-5": "Claude Haiku 5.5", "claude-sonnet-5-5": "Claude Sonnet 5.5", "claude-opus-5-5": "Claude Opus 5.5"}


def _leaf_label(leaf: str) -> str:
    return LEAVES[leaf][1] if leaf in LEAVES else leaf.replace("_", " ").capitalize()


def _parent_label(parent: str | None) -> str:
    if not parent:
        return "Unclassified"
    p = PARENTS.get(parent)
    return p if isinstance(p, str) else parent.replace("_", " ").capitalize()


def _inventory_tokens() -> tuple[float, int, dict]:
    from retrieval.atlas_docs import atlas_doc_table

    d = atlas_doc_table()
    tiers = d.group_by("definition_tier").len().sort("definition_tier").to_dicts() if "definition_tier" in d.columns else []
    return float(d["def_tokens"].sum()), d.height, {r["definition_tier"]: r["len"] for r in tiers}


def exposure_cost() -> dict:
    splits = pl.read_csv(RESULTS / "splits" / "task_splits.csv").select("task_id", "split")
    turns = pl.read_csv(RESULTS / "e03_task_anatomy" / "task_analysis.csv").select(
        "task_id", (pl.col("sequential_steps") + 1).alias("turns"))
    ev = splits.filter(pl.col("split") == "eval").join(turns, on="task_id", how="inner")
    inv_tokens, inv_tools, tiers = _inventory_tokens()

    fe = pl.read_csv(RESULTS / "e07_retrieval" / "full_exposure_A.csv").select(
        "task_id", pl.col("tokens").alias("per_request"), pl.col("k_effective").alias("tools_shown"))
    obs = pl.read_parquet(RESULTS / "e07_retrieval" / "retrieval_observations.parquet").filter(
        (pl.col("environment") == "B_atlas_inventory") & (pl.col("method") == RETRIEVAL_METHOD) & (pl.col("split") == "eval"))
    S = pl.read_csv(RESULTS / "e07_retrieval" / "retrieval_summary.csv").filter(
        (pl.col("environment") == "B_atlas_inventory") & (pl.col("method") == RETRIEVAL_METHOD))

    parts = [ev.select("task_id", pl.lit("all_220").alias("strategy"), pl.lit(inv_tokens).alias("per_request"),
                       pl.lit(inv_tools).cast(pl.Int64).alias("tools_shown"))]
    for k in SHORTLIST_K:
        parts.append(obs.filter(pl.col("k") == k).select("task_id", pl.lit(f"top_{k}").alias("strategy"),
                                                          pl.col("tokens").alias("per_request"), pl.col("k_effective").alias("tools_shown")))
    parts.append(ev.select("task_id").join(fe, on="task_id", how="inner").select(
        "task_id", pl.lit("task_enabled").alias("strategy"), "per_request", pl.col("tools_shown").cast(pl.Int64)))
    T = pl.concat(parts, how="vertical_relaxed").join(ev.select("task_id", "turns"), on="task_id", how="inner").with_columns(
        (pl.col("per_request") * pl.col("turns")).alias("per_task"))
    save_table(E, "exposure_cost_tasks.csv", T.sort("strategy", "task_id"))

    label = {"all_220": "All 220 benchmark tools", "task_enabled": "The task's own tools (hand-picked by the benchmark)",
             **{f"top_{k}": f"Top {k} of 220 by retrieval" for k in SHORTLIST_K}}
    order = ["all_220", *[f"top_{k}" for k in SHORTLIST_K], "task_enabled"]
    base = T.filter(pl.col("strategy") == "task_enabled")["per_task"].mean()
    rows = []
    for s in order:
        g = T.filter(pl.col("strategy") == s)
        pr, pt = g["per_request"].to_numpy(), g["per_task"].to_numpy()
        lo, hi = bootstrap_mean_ci(pt)
        if s.startswith("top_"):
            r = S.filter(pl.col("k") == int(s.split("_")[1])).to_dicts()[0]
            needed = {"recall": r["recall"], "recall_lo": r["recall_ci95_lo"], "recall_hi": r["recall_ci95_hi"],
                      "complete": r["complete_coverage"], "complete_lo": r["complete_coverage_ci95_lo"], "complete_hi": r["complete_coverage_ci95_hi"]}
        else:  # every enabled reference tool is in these sets by construction (E07 relevance definition)
            needed = {"recall": 1.0, "recall_lo": 1.0, "recall_hi": 1.0, "complete": 1.0, "complete_lo": 1.0, "complete_hi": 1.0}
        row = {"strategy": s, "label": label[s], "tasks": g.height, "tools_shown_median": float(np.median(g["tools_shown"].to_numpy())),
               "per_request_median": float(np.median(pr)), "per_request_mean": float(pr.mean()),
               "per_task_median": float(np.median(pt)), "per_task_mean": float(pt.mean()), "per_task_p90": float(np.percentile(pt, 90)),
               "per_task_mean_lo": lo, "per_task_mean_hi": hi, "ratio_to_task_enabled": float(pt.mean() / base), **needed}
        for m, p in INPUT_PRICE.items():
            row[f"usd_per_1000_tasks_{m}"] = float(pt.mean() * p / 1e6 * 1000)
        rows.append(row)
    R = pl.DataFrame(rows)
    save_table(E, "exposure_cost_by_strategy.csv", R)

    te = T.filter(pl.col("strategy") == "task_enabled")
    resent_share = 1 - float(te["per_request"].sum() / te["per_task"].sum())
    return {"tasks": ev.height, "inventory_tools": inv_tools, "inventory_tokens": inv_tokens, "inventory_definition_tiers": tiers,
            "turns": describe(ev["turns"].to_list()), "resent_share_task_enabled": resent_share,
            "strategies": R.to_dicts()}


def overlap() -> dict:
    A = pl.read_csv(RESULTS / "e06_alignment" / "supply_demand_alignment.csv")
    alt = pl.read_csv(RESULTS / "e06_alignment" / "reference_tool_alternatives.csv")
    col = f"alt_providers_cos_ge_{COS_MAIN}"
    per_leaf = (alt.with_columns(pl.col("leaves").fill_null("").str.split("|").alias("leaf")).explode("leaf")
                .filter(pl.col("leaf") != "").group_by("leaf").agg(
                    pl.len().alias("reference_tools_with_candidates_checked"),
                    (pl.col(col).fill_null(0) > 0).sum().alias("reference_tools_with_alternative"),
                    pl.col(col).fill_null(0).median().alias("median_alternative_providers")))
    tasks_total = json.loads((RESULTS / "e05_composition" / "composition_summary.json").read_text())["tasks"]
    O = (A.filter(pl.col("capability_id") != "unclassified").join(per_leaf, left_on="capability_id", right_on="leaf", how="left")
         .with_columns((pl.col("demand_tasks") / tasks_total).alias("demand_share"),
                       pl.col("capability_id").map_elements(_leaf_label, return_dtype=pl.Utf8).alias("label"),
                       pl.col("parent_id").map_elements(_parent_label, return_dtype=pl.Utf8).alias("parent_label"))
         .sort(["demand_tasks", "supply_providers"], descending=True))
    save_table(E, "overlap_by_capability.csv", O.select(
        "capability_id", "label", "parent_id", "parent_label", "demand_tasks", "demand_share", "demand_calls", "reference_tools",
        "supply_providers", "supply_projects", "supply_identities", "reference_tools_with_candidates_checked",
        "reference_tools_with_alternative", "median_alternative_providers"))

    C = pl.read_csv(RESULTS / "e05_composition" / "capability_cooccurrence.csv").filter(
        (pl.col("a") != "unclassified") & (pl.col("b") != "unclassified")).sort(["tasks_both", "lift"], descending=True)
    C = C.with_columns(pl.col("a").map_elements(_parent_label, return_dtype=pl.Utf8).alias("a_label"),
                       pl.col("b").map_elements(_parent_label, return_dtype=pl.Utf8).alias("b_label"))
    save_table(E, "cooccurrence_top.csv", C.head(12))

    e02 = json.loads((RESULTS / "e02_redundancy" / "redundancy_summary.json").read_text())["concept2_identical_definitions"]
    e06 = json.loads((RESULTS / "e06_alignment" / "alignment_summary.json").read_text())["alternatives"]
    comp = json.loads((RESULTS / "e05_composition" / "composition_summary.json").read_text())
    return {"tasks": tasks_total, "capabilities_demanded": O.height,
            "median_providers_per_demanded_capability": float(O["supply_providers"].median()),
            "min_providers_per_demanded_capability": int(O["supply_providers"].min()),
            "identical_definitions": {k: e02[k] for k in ("identities", "share_identities_in_shared_fps", "fps_shared_across_2plus_providers",
                                                          "identities_in_cross_provider_fps")},
            "reference_tool_alternatives": {"reference_tools": e06["reference_tools"],
                                            **{t: e06[f"cos_ge_{t}"]["tools_with_any_alternative"] for t in ("0.7", "0.8", "0.9")},
                                            "status": e06["status"]},
            "distinct_capability_stacks": comp["distinct_capability_stacks"], "top_capability_stacks": comp["top_capability_stacks"][:5]}


def run() -> dict:
    save_config(E, {"retrieval_method": RETRIEVAL_METHOD, "shortlist_k": list(SHORTLIST_K), "turns": "sequential reference steps + 1 final answer",
                    "tokenizer": "o200k_base (stand-in; Claude tokenizers differ)", "input_price_usd_per_mtok": INPUT_PRICE,
                    "prices_as_of": PRICES_AS_OF, "excluded": ["task prompt", "tool results", "output", "thinking", "prompt caching"],
                    "population": "MCP-Atlas held-out (eval) split", "status": "modelled from offline results; no model was called"})
    summary = {"status": "modelled (offline); no inference", "exposure": exposure_cost(), "overlap": overlap(),
               "prices_as_of": PRICES_AS_OF, "input_price_usd_per_mtok": INPUT_PRICE, "model_labels": MODEL_LABEL}
    save_json(E, "summary.json", summary)
    ex = summary["exposure"]["strategies"]
    return {"tasks": summary["exposure"]["tasks"], "all_220_vs_enabled": round(ex[0]["ratio_to_task_enabled"], 2)}
