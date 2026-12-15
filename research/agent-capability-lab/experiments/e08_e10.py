"""E08-E10 controlled LLM tool-selection experiments: request planning, evaluation and a gated
runner. Nothing here calls a model unless `run_plan` is invoked with an explicit approved budget.

E08 tool abundance and semantic competition (N in {5,10,20,50}; unrelated vs similar-but-invalid
distractors; reviewed valid alternatives only once Level-2 review exists).
E09 metadata influence (2^(4-1) fractional factorial over name, description, parameter
descriptions, dev-derived example).
E10 exposure and schema optimization (full exposure, BM25 and capability-aware shortlists,
compressed definitions with a verified schema contract, dynamic exposure protocol).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from itertools import product

import numpy as np
import polars as pl

from common.paths import NORMALIZED, RESULTS
from experiments.common import SEED, save_config, save_json
from normalization.common import count_tokens

E = "e08_e10_inference"
PROMPT_TEMPLATE = ("You are an agent with access to the tools below. Make the FIRST tool call needed to start solving "
                   "this task. Call exactly one tool.\n\nTask: {prompt}")
# Anthropic list prices as cached in this tooling on 2026-11-03 (USD per million tokens); verify before any run.
PRICING = {"claude-opus-5-5": (4.0, 20.0), "claude-sonnet-5-5": (2.0, 10.0), "claude-haiku-5-5": (0.10, 0.50)}
DEFINED_TIERS = ("exact_version", "nearest_version", "name_lineage_candidate")


def _defs() -> pl.DataFrame:
    from retrieval.atlas_docs import atlas_doc_table
    return atlas_doc_table()


def tool_def(row: dict, variant: dict | None = None) -> dict:
    v = variant or {}
    name = row["tool_name"]
    if v.get("name") == "neutral":
        name = "tool_" + hashlib.sha256(name.encode()).hexdigest()[:8]
    desc = row["description"] or ""
    if v.get("description") == "first_sentence":
        desc = re.split(r"(?<=[.!?])\s", desc, maxsplit=1)[0]
    schema = json.loads(row["input_schema"]) if row["input_schema"] else {"type": "object", "properties": {}}
    if v.get("param_descriptions") == "removed":
        schema = _strip_param_desc(schema)
    if v.get("example"):
        desc = f"{desc}\nExample call: {v['example']}"
    return {"name": name, "original_name": row["tool_name"], "description": desc, "input_schema": schema}


def _strip_param_desc(s):
    if isinstance(s, dict):
        return {k: _strip_param_desc(v) for k, v in s.items() if k != "description" or "type" not in s}
    if isinstance(s, list):
        return [_strip_param_desc(x) for x in s]
    return s


def compress(defn: dict) -> dict:
    """First-sentence description; parameter descriptions cut to their first sentence; types,
    required fields, enums and defaults untouched."""
    def cut(t):
        return re.split(r"(?<=[.!?])\s", t or "", maxsplit=1)[0][:160]

    def walk(s):
        if isinstance(s, dict):
            return {k: (cut(v) if k == "description" and isinstance(v, str) else walk(v)) for k, v in s.items()}
        if isinstance(s, list):
            return [walk(x) for x in s]
        return s
    return {**defn, "description": cut(defn["description"]), "input_schema": walk(defn["input_schema"])}


def verify_contract(orig: dict, comp: dict) -> bool:
    """A compressed schema is accepted only if property names, types, enums, defaults and required
    lists are identical at every depth."""
    def strip(s):
        if isinstance(s, dict):
            return {k: strip(v) for k, v in s.items() if k not in ("description", "title", "examples")}
        if isinstance(s, list):
            return [strip(x) for x in s]
        return s
    return strip(orig.get("input_schema")) == strip(comp.get("input_schema"))


def pilot_tasks(n: int, seed: int = SEED) -> pl.DataFrame:
    from experiments.e07_retrieval import tasks_frame
    D = _defs().select("tool_name", "definition_tier")
    T = tasks_frame().filter(pl.col("split") == "eval").join(D.rename({"tool_name": "first_tool"}), on="first_tool")
    T = T.filter(pl.col("definition_tier").is_in(DEFINED_TIERS))
    strata = pl.read_csv(RESULTS / "splits" / "task_splits.csv").select("task_id", "stratum")
    T = T.join(strata, on="task_id").with_columns(pl.col("stratum").str.split("/").list.first().alias("primary"))
    rng = np.random.default_rng(seed)
    T = T.with_columns(pl.Series("_r", rng.random(T.height))).sort("primary", "_r")
    per = T.group_by("primary", maintain_order=True).agg(pl.col("task_id"))
    picks, i = [], 0
    while len(picks) < n and i < 50:
        for ids in per["task_id"].to_list():
            if i < len(ids) and len(picks) < n:
                picks.append(ids[i])
        i += 1
    return T.filter(pl.col("task_id").is_in(picks)).drop("_r").sort("task_id")


def _distractors(D: pl.DataFrame, target: str, kind: str, n: int, rng) -> list[str]:
    row = D.filter(pl.col("tool_name") == target).row(0, named=True)
    tl = set(row["leaves"] or []) - {"unclassified"}
    pool = D.filter((pl.col("tool_name") != target) & pl.col("definition_tier").is_in(DEFINED_TIERS))
    share = pool["leaves"].list.eval(pl.element().is_in(sorted(tl))).list.any().fill_null(False)
    pool = pool.filter(share if kind == "similar_invalid" else ~share)
    tok = row["def_tokens"] or 1
    pool = pool.with_columns(((pl.col("def_tokens") - tok).abs() / tok).alias("tok_gap")).sort("tok_gap")
    cand = pool.head(max(n * 3, n))["tool_name"].to_list()  # length-matched pool, then sampled
    return list(rng.choice(cand, size=min(n, len(cand)), replace=False))


def build_plans(n_tasks: int = 50) -> dict:
    D = _defs()
    rows = {r["tool_name"]: r for r in D.iter_rows(named=True)}
    T = pilot_tasks(n_tasks)
    rng = np.random.default_rng(SEED)
    inv = pl.read_parquet(NORMALIZED / "reference_invocations.parquet")
    split = pl.read_csv(RESULTS / "splits" / "task_splits.csv")
    dev_ids = split.filter(pl.col("split") == "dev")["task_id"].to_list()
    dev_example = {t: a for t, a in inv.filter(pl.col("task_id").is_in(dev_ids)).sort("call_order").select("tool_name", "arguments_json").unique("tool_name", keep="first").iter_rows()}
    plans = {"e08": [], "e09": [], "e10": []}
    for ti, r in enumerate(T.iter_rows(named=True)):
        target = r["first_tool"]
        for N, kind in product((5, 10, 20, 50), ("unrelated", "similar_invalid")):
            ds = _distractors(D, target, kind, N - 1, rng)
            order = [target] + ds
            pos = (ti + N) % len(order)  # Latin-square style rotation of the target position across tasks
            order = order[1:pos + 1] + [target] + order[pos + 1:]
            plans["e08"].append({"task_id": r["task_id"], "condition": f"N{N}_{kind}", "tools": order, "target": target, "variant": {}})
        base = [target] + _distractors(D, target, "similar_invalid", 9, rng)
        for name_v, desc_v, pd_v in product(("original", "neutral"), ("original", "first_sentence"), ("present", "removed")):
            ex = "on" if (name_v == "neutral") ^ (desc_v == "first_sentence") ^ (pd_v == "removed") else "off"  # 2^(4-1), I = ABCD
            var = {"name": name_v, "description": desc_v, "param_descriptions": pd_v,
                   "example": (f"{target}({dev_example[target][:200]})" if ex == "on" and target in dev_example else None)}
            plans["e09"].append({"task_id": r["task_id"], "condition": f"name={name_v},desc={desc_v},params={pd_v},example={ex}",
                                 "tools": base, "target": target, "variant": var, "variant_applies_to": "target_only"})
        for strat in ("full_enabled", "bm25_k5", "bm25_k10", "capability_k5", "capability_k10", "compressed_full", "dynamic_k5"):
            plans["e10"].append({"task_id": r["task_id"], "condition": strat, "tools": None if strat.startswith(("bm25", "capability", "dynamic")) else r["enabled"],
                                 "target": target, "variant": {"compressed": strat == "compressed_full"},
                                 "shortlist": strat if strat.startswith(("bm25", "capability", "dynamic")) else None})
    out_dir = RESULTS / E / "plans"
    out_dir.mkdir(parents=True, exist_ok=True)
    prompts = dict(zip(T["task_id"].to_list(), T["prompt"].to_list()))
    summary = {"pilot_tasks": T.height, "task_ids": T["task_id"].to_list(), "record_type": "dry_run", "pricing_usd_per_mtok": PRICING,
               "pricing_note": "Anthropic list prices as cached on 2026-11-03; OpenAI and local prices must be supplied before a run."}
    contract_fail = 0
    for ex, items in plans.items():
        toks_in = []
        with open(out_dir / f"{ex}_pilot.jsonl", "w") as f:
            for it in items:
                if it["tools"] is not None:
                    defs = []
                    for n in it["tools"]:
                        d = tool_def(rows[n], it["variant"] if n == it["target"] or ex != "e09" else None)
                        if it["variant"].get("compressed"):
                            c = compress(d)
                            contract_fail += not verify_contract(d, c)
                            d = c
                        defs.append(d)
                    it["tool_definitions"] = defs
                    it["est_input_tokens"] = sum(count_tokens([json.dumps(d, separators=(",", ":")) for d in defs])) + count_tokens([PROMPT_TEMPLATE.format(prompt=prompts[it["task_id"]])])[0]
                    toks_in.append(it["est_input_tokens"])
                it["prompt"] = PROMPT_TEMPLATE.format(prompt=prompts[it["task_id"]])
                f.write(json.dumps(it) + "\n")
        mean_in = float(np.mean(toks_in)) if toks_in else None
        summary[ex] = {"requests_per_model": len(items), "conditions": sorted({i["condition"] for i in items}),
                       "mean_est_input_tokens": mean_in,
                       "est_cost_usd_per_model": {m: round(len(items) * ((mean_in or 0) * p[0] + 300 * p[1]) / 1e6, 2) for m, p in PRICING.items()}}
    summary["compression_contract_failures"] = contract_fail
    summary["cross_model_evaluation"] = {"tasks": 100, "status": "planned; build with build_plans(100) after the pilot is reviewed"}
    summary["local_smoke_test"] = {"status": "not run", "reason": "no local model server (Ollama/vLLM) and no model weights available in this environment"}
    save_json(E, "plan_summary.json", summary)
    save_config(E, {"prompt_template": PROMPT_TEMPLATE, "max_output_tokens": 1024, "temperature": "provider default (Claude 5.x rejects sampling params)",
                    "selection_correct": "first tool call equals the first reference tool; also reported: any reference tool",
                    "argument_check": "keys and normalized values compared with the reference first-call arguments",
                    "e09_design": "2^(4-1) fractional factorial, defining relation I = ABCD; main effects aliased with 3-way interactions"})
    return {ex: summary[ex]["requests_per_model"] for ex in plans} | {"contract_failures": contract_fail}


def _norm(v):
    return re.sub(r"\s+", " ", json.dumps(v, sort_keys=True).lower()) if not isinstance(v, str) else re.sub(r"\s+", " ", v.strip().lower())


def evaluate(record: dict, reference_first_tool: str, reference_tools: set, reference_args: dict, name_map: dict | None = None) -> dict:
    sel = [(name_map or {}).get(s, s) for s in record.get("selected_tools") or []]
    first = sel[0] if sel else None
    args = (record.get("arguments") or [{}])[0] if sel else {}
    keys_ref, keys_gen = set(reference_args), set(args or {})
    val_ok = all(_norm(args.get(k)) == _norm(reference_args[k]) for k in keys_ref) if keys_ref else True
    return {"no_tool_call": first is None, "invalid_tool": bool(first) and first not in (name_map or {}).values() and first not in reference_tools and first != reference_first_tool and record.get("_valid_names") is not None and first not in record["_valid_names"],
            "multiple_tool_calls": len(sel) > 1, "selection_correct": first == reference_first_tool, "selection_any_reference": first in reference_tools,
            "argument_key_recall": (len(keys_ref & keys_gen) / len(keys_ref)) if keys_ref else None,
            "exact_selection_and_arguments": first == reference_first_tool and keys_ref <= keys_gen and val_ok}


def run_plan(plan_path: str, provider: str, model: str, max_requests: int, **adapter_kw) -> str:
    """Gated live runner. Requires ACL_APPROVED_BUDGET_USD and the provider's credential."""
    budget = float(os.environ.get("ACL_APPROVED_BUDGET_USD", "0") or 0)
    if budget <= 0:
        raise PermissionError("Paid inference requires explicit approval: set ACL_APPROVED_BUDGET_USD to the approved amount.")
    from providers.adapters import ADAPTERS, InferenceRecord
    ad = ADAPTERS[provider](model, **adapter_kw)
    price = PRICING.get(model)
    out = RESULTS / E / "observations" / f"{os.path.basename(plan_path)}.{provider}.{model}.jsonl"
    out.parent.mkdir(parents=True, exist_ok=True)
    spent = 0.0
    with open(plan_path) as f, open(out, "a") as w:
        for i, line in enumerate(f):
            if i >= max_requests:
                break
            it = json.loads(line)
            if not it.get("tool_definitions"):
                continue
            rec = InferenceRecord(provider, model, {}, it["task_id"], os.path.basename(plan_path), it["condition"],
                                  [d["name"] for d in it["tool_definitions"]], SEED, pricing_assumption={"usd_per_mtok": price})
            rec = ad.call(rec, it["prompt"], it["tool_definitions"])
            if price and rec.input_tokens is not None:
                spent += (rec.input_tokens * price[0] + (rec.output_tokens or 0) * price[1]) / 1e6
            w.write(json.dumps(rec.to_json(), default=str) + "\n")
            if spent >= budget:
                break
    return str(out)
