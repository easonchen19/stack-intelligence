"""E08-E10 controlled LLM tool-selection experiments: request planning, a gated live runner and the
analysis of measured observations. Nothing here calls a model unless `run_inference` is invoked with
an explicitly approved budget.

E08 tool abundance and semantic competition: N in {5, 10, 20, 50} tools; distractors are either the
    N-1 tools most similar to the target (embedding cosine) or length-matched unrelated tools (no
    shared capability label, below-median similarity). Some "similar" distractors may be valid
    alternatives, so strict accuracy is a lower bound; a same-capability score is reported too.
E09 metadata influence: 2^(4-1) fractional factorial over the target's name, description,
    parameter descriptions and a dev-derived example call (I = ABCD; main effects are aliased with
    three-way interactions). Each request shows the target plus its 9 most similar tools.
E10 exposure strategies: the task's enabled tools, the full 220-tool inventory, BM25 and
    capability-aware shortlists (k = 5, 10, frozen E07 parameters), compressed definitions with a
    verified schema contract, and a dynamic protocol (top 5 plus a find_more_tools meta-tool that
    adds 5 BM25 results once).

The plan directory is self-contained (inventory, frozen retrieval parameters, request plans), so a
live run needs neither the raw data nor the embedding cache.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
from collections import defaultdict
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from itertools import product

import numpy as np
import polars as pl

from common.paths import NORMALIZED, RESULTS
from experiments.common import SEED, holm, mcnemar, paired_bootstrap, save_config, save_json, save_table, wilson

E = "e08_e10_inference"
PLANS = RESULTS / E / "plans"
OBS = RESULTS / E / "observations"
PROMPT_TEMPLATE = ("You are an agent with access to the tools below. Make the FIRST tool call needed to start solving "
                   "this task. Call exactly one tool.\n\nTask: {prompt}")
# Anthropic list prices (USD per million tokens) as cached in this tooling on 2026-11-03; verify before a run.
# Cache prices are assumptions for budgeting only (write 1.25x input, read 0.1x input); billing is authoritative.
PRICING = {"claude-opus-5-5": (4.0, 20.0), "claude-sonnet-5-5": (2.0, 10.0), "claude-haiku-5-5": (0.10, 0.50)}
# Long-prompt rate: above this many prompt tokens (uncached + cache reads + cache writes, per request) the model is
# billed at a higher list price. Claude Haiku 5.5: $0.50 / $2.50 above 100,000 tokens (same cache multipliers assumed).
LONG_PROMPT = {"claude-haiku-5-5": (100_000, 0.50, 2.50)}
CACHE_WRITE_X, CACHE_READ_X = 1.25, 0.10
TOKENIZER_MARGIN = 1.35      # the o200k estimate can undercount Claude's tokenizer; budget with a margin
EST_OUTPUT_TOKENS = 600      # per request, for the pre-flight estimate only
DEFINED_TIERS = ("exact_version", "nearest_version", "name_lineage_candidate")
NS = (5, 10, 20, 50)
META_TOOL = {"name": "find_more_tools",
             "description": "Search the full tool inventory when none of the available tools fits the task. "
                            "Returns up to 5 additional tools, which then become callable.",
             "input_schema": {"type": "object", "properties": {"query": {"type": "string", "description": "What the needed tool should do."}},
                              "required": ["query"]}}


# ---------------------------------------------------------------- definitions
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


def materialize(item: dict, inv: dict[str, dict]) -> tuple[list[dict], dict[str, str]]:
    """API tool definitions for one planned request, and the shown-name -> original-name map."""
    defs = []
    for n in item["tools"]:
        d = tool_def(inv[n], item["variant"] if (item["exp"] != "e09" or n == item["target"]) else None)
        if item.get("compressed"):
            d = compress(d)
        defs.append(d)
    name_map = {d["name"]: d["original_name"] for d in defs}
    api = [{"name": d["name"], "description": d["description"], "input_schema": d["input_schema"]} for d in defs]
    if item.get("dynamic"):
        api.append(dict(META_TOOL))
    if item.get("cache_tools") and api:
        api[-1] = {**api[-1], "cache_control": {"type": "ephemeral"}}
    return api, name_map


# ---------------------------------------------------------------- plan building
def pilot_tasks(n: int, T: pl.DataFrame, tiers: dict[str, str], seed: int = SEED) -> pl.DataFrame:
    T = T.filter((pl.col("split") == "eval") & pl.col("first_tool").map_elements(lambda t: tiers.get(t) in DEFINED_TIERS, return_dtype=pl.Boolean))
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


def distractors(names: list[str], defined: list[bool], leaves: list[set], toks: list[float], S: np.ndarray,
                t: int, kind: str, n: int, exclude: set[str], rng) -> list[str]:
    cand = [i for i in range(len(names)) if defined[i] and i != t and names[i] not in exclude]
    if kind == "similar":
        pick = sorted(cand, key=lambda i: (-S[t, i], names[i]))[:n]
    elif kind == "unrelated":
        unrel = [i for i in cand if not (leaves[i] & leaves[t])]
        med = float(np.median([S[t, i] for i in cand]))
        pool = [i for i in unrel if S[t, i] < med]
        if len(pool) < n:  # widen to the least similar unrelated tools
            pool = sorted(unrel, key=lambda i: (S[t, i], names[i]))[:n]
        tok = toks[t] or 1.0
        pool = sorted(pool, key=lambda i: (abs((toks[i] or 0) - tok) / tok, names[i]))[:3 * n]
        pick = [int(x) for x in rng.choice(pool, size=min(n, len(pool)), replace=False)] if pool else []
    else:
        raise ValueError(kind)
    if len(pick) < n:
        raise ValueError(f"only {len(pick)} {kind} distractors available for {names[t]} (need {n})")
    return [names[i] for i in pick]


def _place(target: str, others: list[str], pos: int) -> list[str]:
    pos = pos % (len(others) + 1)
    return others[:pos] + [target] + others[pos:]


SOURCE_ALIAS = {"histor_api": "histor"}


def write_attribution(inv_out: list[dict]) -> dict:
    """Licence check and attribution for every tool definition the plans embed. Refuses any source that does not allow
    redistribution, and any MCP Research Alliance record from its Glama-originated third-party stream."""
    import yaml
    from common.paths import ROOT
    cfg = {s["id"]: s for s in yaml.safe_load((ROOT / "configs" / "sources.yaml").read_text())["sources"]}
    counts = defaultdict(int)
    for t in inv_out:
        if t.get("definition_source"):
            counts[t["definition_source"]] += 1
    bad = [s for s in counts if cfg.get(SOURCE_ALIAS.get(s, s), {}).get("redistribution") != "allowed_with_attribution"]
    mra_ids = [t["definition_tool_record_id"] for t in inv_out if t.get("definition_source") == "mcp_research_alliance"]
    if mra_ids and (NORMALIZED / "tools.parquet").exists():
        third = (pl.scan_parquet(NORMALIZED / "tools.parquet").filter(pl.col("tool_record_id").is_in(mra_ids))
                 .filter(pl.col("observation_type") != "introspected").select(pl.len()).collect().item())
        if third:
            bad.append(f"mcp_research_alliance third-party records: {third}")
    if bad:
        raise RuntimeError(f"Plans would embed definitions that may not be redistributed: {bad}")
    lines = ["# Attribution for the tool definitions in this folder", "",
             "Every tool definition in `inventory.json`, `e08.jsonl`, `e09.jsonl` and `e10.jsonl` is copied from a source",
             "published under CC BY 4.0. Each definition keeps its `definition_source` and `definition_tool_record_id`.",
             "MCP Research Alliance definitions are protocol-introspected records only; its Glama-originated",
             "third-party stream is never used. Tool names may be replaced by neutral hashes in some conditions;",
             "descriptions may be shortened in compressed conditions.", "",
             "| Source | Definitions | Attribution |", "|---|---|---|"]
    for s, n in sorted(counts.items(), key=lambda kv: -kv[1]):
        c = cfg[SOURCE_ALIAS.get(s, s)]
        lines.append(f"| {c['name']} | {n} | {c['attribution']} |")
    lines += ["", f"Tools with no published definition (name only, not embedded): {sum(1 for t in inv_out if not t.get('definition_source'))}.",
              "", "Task prompts are from Scale AI MCP-Atlas (2026), CC BY 4.0."]
    (PLANS / "ATTRIBUTION.md").write_text("\n".join(lines) + "\n")
    return dict(counts)


def build_plans(n_tasks: int = 50) -> dict:
    from experiments.e07_retrieval import atlas_setup, score_all
    from normalization.common import count_tokens
    D, pos, C, T, Q, pop = atlas_setup()
    fp = json.loads((RESULTS / "e07_retrieval" / "frozen_params.json").read_text())
    params = {"bm25": {k: tuple(v) for k, v in fp["bm25"].items()}, "alpha": fp["alpha"], "beta": fp["beta"]}
    names = D["tool_name"].to_list()
    rows = list(D.iter_rows(named=True))
    inv = {r["tool_name"]: r for r in rows}
    tiers = {r["tool_name"]: r["definition_tier"] for r in rows}
    defined = [tiers[n] in DEFINED_TIERS for n in names]
    leaves = [set(r["leaves"] or []) - {"unclassified"} for r in rows]
    toks = [float(r["def_tokens"] or 0) for r in rows]
    U = C.emb / (np.linalg.norm(C.emb, axis=1, keepdims=True) + 1e-12)
    S = U @ U.T
    P = pilot_tasks(n_tasks, T, tiers)
    tidx = {t: i for i, t in enumerate(T["task_id"].to_list())}
    inv_calls = pl.read_parquet(NORMALIZED / "reference_invocations.parquet").sort("task_id", "call_order")
    first_args = {}
    for tid, a in inv_calls.group_by("task_id", maintain_order=True).agg(pl.col("arguments_json").first()).iter_rows():
        try:
            first_args[tid] = json.loads(a) if a else {}
        except Exception:
            first_args[tid] = {}
    split = pl.read_csv(RESULTS / "splits" / "task_splits.csv")
    dev_ids = set(split.filter(pl.col("split") == "dev")["task_id"].to_list())
    dev_example = {t: a for t, a in inv_calls.filter(pl.col("task_id").is_in(list(dev_ids))).select("tool_name", "arguments_json")
                   .unique("tool_name", keep="first", maintain_order=True).iter_rows()}
    rng = np.random.default_rng(SEED)
    full = np.ones(C.n, dtype=bool)
    plans: dict[str, list[dict]] = {"e08": [], "e09": [], "e10": []}
    for ti, r in enumerate(P.iter_rows(named=True)):
        target, t = r["first_tool"], pos[r["first_tool"]]
        refs = set(r["refs"])
        base = {"task_id": r["task_id"], "prompt": PROMPT_TEMPLATE.format(prompt=r["prompt"]), "target": target,
                "reference_tools": list(r["refs"]), "reference_first_args": first_args.get(r["task_id"], {}),
                "variant": {}, "compressed": False, "cache_tools": False, "dynamic": None}
        for N, kind in product(NS, ("unrelated", "similar")):
            ds = distractors(names, defined, leaves, toks, S, t, kind, N - 1, refs, rng)
            order = _place(target, ds if kind == "unrelated" else [ds[i] for i in rng.permutation(len(ds))], ti + N)
            plans["e08"].append({**base, "exp": "e08", "condition": f"N{N}_{kind}", "tools": order})
        sim9 = distractors(names, defined, leaves, toks, S, t, "similar", 9, refs, rng)
        e09_tools = _place(target, [sim9[i] for i in rng.permutation(9)], ti)
        for name_v, desc_v, pd_v in product(("original", "neutral"), ("original", "first_sentence"), ("present", "removed")):
            ex = "on" if (name_v == "neutral") ^ (desc_v == "first_sentence") ^ (pd_v == "removed") else "off"  # 2^(4-1), I = ABCD
            var = {"name": name_v, "description": desc_v, "param_descriptions": pd_v,
                   "example": (f"{target}({dev_example[target][:200]})" if ex == "on" and target in dev_example else None)}
            plans["e09"].append({**base, "exp": "e09", "condition": f"name={name_v},desc={desc_v},params={pd_v},example={ex}",
                                 "tools": e09_tools, "variant": var, "example_available": target in dev_example})
        i = tidx[r["task_id"]]
        sc, _ = score_all(C, r["prompt"], Q[i], full, params, pop, set(r["prompt_leaves"] or []), SEED)
        top = {m: [names[int(j)] for j in np.argsort(-sc[m], kind="stable")[:10]] for m in ("bm25_name_desc_schema", "capability_aware")}
        enabled = sorted(r["enabled"])
        for cond, tools, extra in (
                ("full_enabled", enabled, {}), ("compressed_full", enabled, {"compressed": True}),
                ("full_inventory", sorted(names), {"cache_tools": True}),
                ("bm25_k5", top["bm25_name_desc_schema"][:5], {}), ("bm25_k10", top["bm25_name_desc_schema"][:10], {}),
                ("capability_k5", top["capability_aware"][:5], {}), ("capability_k10", top["capability_aware"][:10], {}),
                ("dynamic_k5", top["capability_aware"][:5], {"dynamic": {"expand_k": 5, "method": "bm25_name_desc_schema", "max_expansions": 1}})):
            plans["e10"].append({**base, "exp": "e10", "condition": cond, "tools": tools, **extra})
    # self-contained plan directory
    PLANS.mkdir(parents=True, exist_ok=True)
    for old in PLANS.glob("*_pilot.jsonl"):
        old.unlink()
    inv_out = [{"tool_name": n, "description": inv[n]["description"], "input_schema": inv[n]["input_schema"],
                "definition_tier": inv[n]["definition_tier"], "definition_source": inv[n].get("definition_source"),
                "definition_tool_record_id": inv[n].get("definition_tool_record_id"), "leaves": sorted(leaves[k]),
                "name_text": inv[n]["name_text"], "desc_text": inv[n]["desc_text"], "schema_text": inv[n]["schema_text"]}
               for k, n in enumerate(names)]
    (PLANS / "inventory.json").write_text(json.dumps(inv_out, indent=0))
    write_attribution(inv_out)
    (PLANS / "frozen_params.json").write_text(json.dumps(fp, indent=1))
    invd = {x["tool_name"]: x for x in inv_out}
    summary = {"pilot_tasks": P.height, "task_ids": P["task_id"].to_list(), "record_type": "plan",
               "pricing_usd_per_mtok": PRICING, "pricing_note": "Anthropic list prices cached 2026-11-03; cache prices are budgeting assumptions."}
    contract_fail = 0
    for ex, items in plans.items():
        toks_in, ntools = defaultdict(list), defaultdict(list)
        with open(PLANS / f"{ex}.jsonl", "w") as f:
            for it in items:
                api, _ = materialize(it, invd)
                if it.get("compressed"):
                    contract_fail += sum(not verify_contract(tool_def(invd[n]), compress(tool_def(invd[n]))) for n in it["tools"])
                it["est_input_tokens"] = int(sum(count_tokens([json.dumps({k: v for k, v in d.items() if k != "cache_control"}, separators=(",", ":")) for d in api]))
                                             + count_tokens([it["prompt"]])[0])
                toks_in[it["condition"]].append(it["est_input_tokens"]); ntools[it["condition"]].append(len(it["tools"]))
                f.write(json.dumps(it) + "\n")
        summary[ex] = {"requests_per_model": len(items),
                       "conditions": {c: {"requests": len(v), "tools_min": min(ntools[c]), "tools_max": max(ntools[c]),
                                          "mean_est_input_tokens": float(np.mean(v))} for c, v in sorted(toks_in.items())}}
    summary["compression_contract_failures"] = contract_fail
    summary["estimate_usd"] = {m: estimate_cost([json.loads(l) for ex in ("e08", "e09", "e10") for l in open(PLANS / f"{ex}.jsonl")], m)
                               for m in PRICING}
    save_json(E, "plan_summary.json", summary)
    save_config(E, {"prompt_template": PROMPT_TEMPLATE, "max_output_tokens": 4096, "effort": "low (set in the request)",
                    "sampling": "provider default (Claude 5.x rejects sampling parameters)",
                    "selection_correct": "first tool call equals the task's first reference tool",
                    "also_reported": "any reference tool; same capability label as the target (lenient bound for similar distractors)",
                    "argument_check": "keys and normalized values compared with the reference first-call arguments",
                    "e08_distractors": "similar = N-1 most similar defined tools by bge-small cosine; unrelated = length-matched tools with no shared "
                                       "capability label and below-median cosine; the task's reference tools are never distractors",
                    "e09_design": "2^(4-1) fractional factorial, defining relation I = ABCD; main effects aliased with 3-way interactions; "
                                  "target plus its 9 most similar tools",
                    "e10_shortlists": "environment B rankings over 220 tools with frozen E07 parameters",
                    "dynamic_protocol": "turn 1: top 5 capability_aware + find_more_tools; if called, BM25 (name+desc+schema) over the inventory "
                                        "with the model's query adds 5 unseen tools and turn 2 is sent; one expansion at most",
                    "full_inventory_caching": "identical 220-tool prefix for every task, cached with cache_control (does not change model behaviour)"})
    return {ex: len(items) for ex, items in plans.items()} | {"contract_failures": contract_fail, "estimate_usd": summary["estimate_usd"]}


# ---------------------------------------------------------------- cost
def prices(model: str, prompt_tokens: float) -> tuple[float, float]:
    """List input and output price per million tokens for a request with this many prompt tokens."""
    long = LONG_PROMPT.get(model)
    if long and prompt_tokens > long[0]:
        return long[1], long[2]
    return PRICING[model]


def _turn_cost(t: dict, model: str) -> float:
    inp, cw, cr = (t.get("input_tokens") or 0), (t.get("cache_write_tokens") or 0), (t.get("cache_read_tokens") or 0)
    pin, pout = prices(model, inp + cw + cr)
    return (inp * pin + cw * pin * CACHE_WRITE_X + cr * pin * CACHE_READ_X + (t.get("output_tokens") or 0) * pout) / 1e6


def record_cost(rec: dict, model: str) -> float:
    """List-price cost of a record, priced per request turn (the long-prompt rate applies per request)."""
    turns = rec.get("turns") or [rec]
    return sum(_turn_cost(t, model) for t in turns)


def estimate_cost(items: list[dict], model: str, input_ratio: float = TOKENIZER_MARGIN, output_per_turn: float = EST_OUTPUT_TOKENS) -> float:
    total, seen_cache = 0.0, set()
    for it in items:
        tin = it["est_input_tokens"] * input_ratio
        pin, pout = prices(model, tin)
        turns = 2 if it.get("dynamic") else 1
        if it.get("cache_tools"):
            key = tuple(it["tools"])
            total += tin * pin * (CACHE_WRITE_X if key not in seen_cache else CACHE_READ_X) / 1e6
            seen_cache.add(key)
        else:
            total += turns * tin * pin / 1e6
        total += turns * output_per_turn * pout / 1e6
    return round(total, 4)


CALIBRATION_N = 24
SAFETY = 1.15  # applied on top of the measured input ratio and output tokens


def calibration(model: str, items: list[dict]) -> dict | None:
    """Measured tokenizer ratio (API input tokens / o200k estimate, uncached requests) and p90 output
    tokens per turn, from successful records on disk. None until there are at least 10."""
    est = {_key(i): i["est_input_tokens"] for i in items if not i.get("cache_tools") and not i.get("dynamic")}
    ok, _, _ = existing(model)
    pairs = [((r.get("input_tokens") or 0) + (r.get("cache_read_tokens") or 0) + (r.get("cache_write_tokens") or 0), est[k])
             for k, r in ok.items() if k in est]
    outs = [(r.get("output_tokens") or 0) / max(1, len(r.get("turns") or [1])) for r in ok.values()]
    if len(pairs) < 10:
        return None
    return {"n": len(pairs), "input_ratio": sum(a for a, _ in pairs) / sum(b for _, b in pairs),
            "output_p90_per_turn": float(np.percentile(outs, 90)), "output_mean_per_turn": float(np.mean(outs))}


def calibration_items(pending: list[dict], n: int = CALIBRATION_N) -> list[dict]:
    """Round-robin over conditions (uncached, single-turn), so the sample spans request sizes."""
    by = defaultdict(list)
    for it in pending:
        if not it.get("cache_tools") and not it.get("dynamic"):
            by[(it["exp"], it["condition"])].append(it)
    out, keys, i = [], sorted(by), 0
    while len(out) < n and any(by.values()):
        k = keys[i % len(keys)]
        if by[k]:
            out.append(by[k].pop(0))
        i += 1
        if i > 10 * n:
            break
    return out


# ---------------------------------------------------------------- live runner
def load_plans(exps=("e08", "e09", "e10")) -> tuple[dict, list[dict]]:
    inv = {x["tool_name"]: x for x in json.loads((PLANS / "inventory.json").read_text())}
    items = [json.loads(l) for ex in exps for l in open(PLANS / f"{ex}.jsonl")]
    return inv, items


def _key(d: dict) -> tuple:
    return (d["exp"], d["task_id"], d["condition"])


def existing(model: str) -> tuple[dict[tuple, dict], float, int]:
    """Latest successful record per request key, total spend, and records on disk for this model."""
    ok, spent, n = {}, 0.0, 0
    for p in sorted(OBS.glob(f"*.{model}.jsonl")) if OBS.exists() else []:
        for line in open(p):
            r = json.loads(line)
            n += 1
            spent += record_cost(r, model)  # recomputed, so a pricing fix also corrects the spend of earlier records
            if not r.get("error"):
                ok[_key(r)] = r
    return ok, spent, n


def _expander(inv: dict, params: dict):
    from retrieval.methods import BM25
    names = sorted(inv)
    bm = BM25([" ".join((inv[n]["name_text"], inv[n]["desc_text"], inv[n]["schema_text"])) for n in names])
    k1, b = params["bm25"]["bm25_name_desc_schema"]

    def expand(query: str, shown: set[str], k: int) -> list[str]:
        s = bm.scores(query or "", k1, b)
        out = []
        for j in np.argsort(-s, kind="stable"):
            if names[int(j)] not in shown:
                out.append(names[int(j)])
            if len(out) == k:
                break
        return out
    return expand


def run_inference(model: str, approved_budget_usd: float, workers: int = 4, effort: str | None = "low",
                  max_tokens: int = 4096, exps=("e10", "e09", "e08"), limit: int | None = None) -> dict:
    """Gated live runner. Refuses without an approved budget. Sends a small calibration batch first
    (stratified across conditions) unless calibration data exists, re-estimates the remaining cost
    from measured token counts, and refuses the main run if it would not fit the budget. During the
    run it stops submitting once spend comes within one batch of the budget. Resumes from records
    on disk; failed requests are retried on the next run."""
    if not approved_budget_usd or approved_budget_usd <= 0:
        raise PermissionError("Paid inference requires explicit approval: pass an approved budget in USD.")
    if model not in PRICING:
        raise ValueError(f"no pricing for {model}; add it to PRICING before a run")
    from providers.adapters import ADAPTERS, InferenceRecord
    inv, items = load_plans(tuple(sorted(exps)))
    params = json.loads((PLANS / "frozen_params.json").read_text())
    done, spent0, _ = existing(model)
    pending = [it for it in items if _key(it) not in done]
    if limit:
        pending = pending[:limit]
    holder: dict = {}  # the client is created only once a request is actually about to be sent

    def adapter():
        if "ad" not in holder:
            holder["ad"] = ADAPTERS["anthropic"](model, max_tokens=max_tokens, effort=effort)
        return holder["ad"]
    expand = _expander(inv, params)
    OBS.mkdir(parents=True, exist_ok=True)
    per_req_cap = max(estimate_cost([it], model) for it in items if not it.get("cache_tools"))  # worst uncached request
    lock, spent, stop = threading.Lock(), [spent0], threading.Event()
    guard = approved_budget_usd - per_req_cap * workers * 2
    counts = defaultdict(int)
    report: dict = {"model": model, "approved_budget_usd": approved_budget_usd, "spent_before_usd": round(spent0, 4)}

    def one(it: dict, fh) -> None:
        if stop.is_set():
            return
        api, name_map = materialize(it, inv)
        rec = InferenceRecord("anthropic", model, {}, it["task_id"], it["exp"], it["condition"], [t["name"] for t in api], SEED,
                              pricing_assumption={"usd_per_mtok": PRICING[model], "long_prompt": LONG_PROMPT.get(model), "cache_write_x": CACHE_WRITE_X, "cache_read_x": CACHE_READ_X},
                              exp=it["exp"], target=it["target"], name_map=name_map)
        if it.get("dynamic"):
            shown = set(it["tools"])
            rec = adapter().call_dynamic(rec, it["prompt"], api, lambda q: _dyn_tools(inv, expand(q, shown, it["dynamic"]["expand_k"])))
        else:
            rec = adapter().call(rec, it["prompt"], api)
        d = rec.to_json()
        d["cost_usd"] = record_cost(d, model)
        with lock:
            fh[it["exp"]].write(json.dumps(d, default=str) + "\n"); fh[it["exp"]].flush()
            spent[0] += d["cost_usd"]
            counts["error" if d.get("error") else "ok"] += 1
            if spent[0] >= guard:
                stop.set()

    def execute(batch: list[dict]) -> None:
        adapter()  # created here, in the calling thread, only after the budget checks passed
        fh = {ex: open(OBS / f"{ex}.{model}.jsonl", "a") for ex in exps}
        try:
            cache_first = {}
            for it in batch:  # one request per cached prefix goes first so the rest can read the cache
                if it.get("cache_tools"):
                    cache_first.setdefault(tuple(it["tools"]), it)
            for it in cache_first.values():
                one(it, fh)
            rest = sorted((it for it in batch if it not in cache_first.values()), key=lambda it: not it.get("cache_tools"))  # cached group first, within the cache TTL
            with ThreadPoolExecutor(max_workers=workers) as pool:
                futs = set()
                for it in rest:
                    if stop.is_set():
                        break
                    futs.add(pool.submit(one, it, fh))
                    if len(futs) >= workers * 2:
                        _, futs = wait(futs, return_when=FIRST_COMPLETED)
                wait(futs)
        finally:
            for f in fh.values():
                f.close()

    t0 = time.perf_counter()
    cal = calibration(model, items)
    if cal is None:
        cb = calibration_items(pending)
        cb_est = estimate_cost(cb, model)
        if spent0 + cb_est > approved_budget_usd:
            raise PermissionError(f"Calibration batch estimate ${cb_est:.2f} exceeds the remaining budget; nothing was sent.")
        execute(cb)
        report["calibration_requests"] = len(cb)
        cal = calibration(model, items)
        if cal is None:
            report.update({"status": "stopped after calibration: too few successful requests to calibrate", **counts,
                           "spent_usd_total": round(spent[0], 4)})
            return report
        done, _, _ = existing(model)
        pending = [it for it in pending if _key(it) not in done]
    report["calibration"] = cal
    est = estimate_cost(pending, model, input_ratio=cal["input_ratio"] * SAFETY, output_per_turn=cal["output_p90_per_turn"] * SAFETY)
    report["estimate_remaining_usd"] = est
    if spent[0] + est > approved_budget_usd:
        report.update({"status": f"stopped before the main run: estimated ${est:.2f} more would exceed the approved ${approved_budget_usd:.2f}",
                       **counts, "spent_usd_total": round(spent[0], 4), "pending": len(pending)})
        return report
    execute(pending)
    done, _, _ = existing(model)
    report.update({"status": "stopped at budget guard" if stop.is_set() else "complete", **counts,
                   "spent_usd_total": round(spent[0], 4), "spent_usd_this_run": round(spent[0] - spent0, 4),
                   "remaining_unsent": len([it for it in items if _key(it) not in done]), "seconds": round(time.perf_counter() - t0, 1)})
    return report


def _dyn_tools(inv: dict, names: list[str]) -> tuple[list[dict], dict[str, str]]:
    defs = [tool_def(inv[n]) for n in names]
    return ([{"name": d["name"], "description": d["description"], "input_schema": d["input_schema"]} for d in defs],
            {d["name"]: d["original_name"] for d in defs})


# ---------------------------------------------------------------- evaluation and analysis
def _norm(v):
    return re.sub(r"\s+", " ", json.dumps(v, sort_keys=True).lower()) if not isinstance(v, str) else re.sub(r"\s+", " ", v.strip().lower())


def evaluate(rec: dict, item: dict, inv: dict) -> dict:
    nm = rec.get("name_map") or {}
    sel = [nm.get(s, s) for s in rec.get("selected_tools") or [] if s != META_TOOL["name"]]
    first = sel[0] if sel else None
    args = (rec.get("arguments") or [{}])[0] if sel else {}
    ref_args = item.get("reference_first_args") or {}
    keys_ref, keys_gen = set(ref_args), set(args or {})
    val_ok = all(_norm((args or {}).get(k)) == _norm(ref_args[k]) for k in keys_ref) if keys_ref else True
    shown = set(item["tools"]) | set((rec.get("meta") or {}).get("added") or [])
    tleaves = set(inv[item["target"]]["leaves"])
    return {"no_tool_call": first is None, "invalid_tool": first is not None and first not in shown,
            "multiple_tool_calls": len(sel) > 1, "selection_correct": first == item["target"],
            "selection_any_reference": first in set(item["reference_tools"]),
            "same_capability_as_target": bool(first in inv and tleaves and set(inv[first]["leaves"]) & tleaves) or first == item["target"],
            "argument_key_recall": (len(keys_ref & keys_gen) / len(keys_ref)) if keys_ref and first == item["target"] else None,
            "exact_selection_and_arguments": first == item["target"] and keys_ref <= keys_gen and val_ok,
            "target_exposed": item["target"] in shown, "expanded": bool((rec.get("meta") or {}).get("expanded")),
            "refusal": rec.get("stop_reason") == "refusal", "max_tokens_stop": rec.get("stop_reason") == "max_tokens"}


def scored_frame(model: str) -> pl.DataFrame:
    inv, items = load_plans()
    by = {_key(it): it for it in items}
    ok, _, _ = existing(model)
    rows = []
    for k, rec in ok.items():
        it = by.get(k)
        if it is None:
            continue
        ev = evaluate(rec, it, inv)
        rows.append({"exp": k[0], "task_id": k[1], "condition": k[2], "n_tools_shown": len(it["tools"]), **ev,
                     "input_tokens": rec.get("input_tokens"), "cache_read_tokens": rec.get("cache_read_tokens"),
                     "cache_write_tokens": rec.get("cache_write_tokens"), "output_tokens": rec.get("output_tokens"),
                     "cost_usd": record_cost(rec, model), "latency_s": rec.get("latency_s"), "stop_reason": rec.get("stop_reason"),
                     "retries": rec.get("retries"), "request_id": rec.get("request_id")})
    return pl.DataFrame(rows, infer_schema_length=None)


def _rate(df: pl.DataFrame, col: str) -> dict:
    k, n = int(df[col].sum()), df.height
    lo, hi = wilson(k, n)
    return {f"{col}": (k / n) if n else None, f"{col}_ci95": [lo, hi]}


def analyze(model: str = "claude-haiku-5-5") -> dict:
    """Summaries, paired tests and E09 effects from measured observations only."""
    S = scored_frame(model)
    if S.is_empty():
        return {"status": "no observations", "model": model}
    _, spent, n_records = existing(model)
    inv, items = load_plans()
    planned = defaultdict(int)
    for it in items:
        planned[it["exp"]] += 1
    out: dict = {"model": model, "record_type": "actual_inference", "records_on_disk": n_records, "spent_usd": round(spent, 4),
                 "successful": {ex: int((S["exp"] == ex).sum()) for ex in ("e08", "e09", "e10")}, "planned": dict(planned)}
    tables = {}
    for ex in ("e08", "e09", "e10"):
        X = S.filter(pl.col("exp") == ex)
        rows = []
        for (cond,), g in sorted(X.group_by("condition"), key=lambda kv: kv[0]):
            r = {"condition": cond, "n": g.height, "mean_tools_shown": float(g["n_tools_shown"].mean())}
            for c in ("selection_correct", "selection_any_reference", "same_capability_as_target", "exact_selection_and_arguments",
                      "no_tool_call", "invalid_tool", "multiple_tool_calls", "target_exposed", "expanded", "refusal", "max_tokens_stop"):
                r.update(_rate(g, c))
            r["argument_key_recall_mean"] = g["argument_key_recall"].drop_nulls().mean()
            r["mean_input_tokens"] = float((g["input_tokens"].fill_null(0) + g["cache_read_tokens"].fill_null(0) + g["cache_write_tokens"].fill_null(0)).mean())
            r["mean_output_tokens"] = float(g["output_tokens"].fill_null(0).mean())
            r["cost_usd"] = float(g["cost_usd"].fill_null(0).sum())
            rows.append(r)
        if rows:
            T = pl.DataFrame(rows, infer_schema_length=None)
            tables[ex] = T
            save_table(E, f"{ex}_conditions.csv", pl.DataFrame([{k: (json.dumps(v) if k.endswith("_ci95") else v) for k, v in r.items()} for r in rows],
                                                               infer_schema_length=None))

    def paired(ex, a, b, col="selection_correct"):
        X = S.filter(pl.col("exp") == ex)
        A = X.filter(pl.col("condition") == a).select("task_id", pl.col(col).alias("a"))
        B = X.filter(pl.col("condition") == b).select("task_id", pl.col(col).alias("b"))
        J = A.join(B, on="task_id").sort("task_id")
        if J.is_empty():
            return None
        return {"a": a, "b": b, "metric": col, **paired_bootstrap(J["a"].cast(float), J["b"].cast(float)), **mcnemar(J["a"], J["b"])}

    tests = {}
    for N in NS:
        tests[f"E08_N{N}_similar_vs_unrelated"] = paired("e08", f"N{N}_similar", f"N{N}_unrelated")
    for kind in ("unrelated", "similar"):
        tests[f"E08_{kind}_N50_vs_N5"] = paired("e08", f"N50_{kind}", f"N5_{kind}")
    for c in ("full_inventory", "bm25_k5", "bm25_k10", "capability_k5", "capability_k10", "compressed_full", "dynamic_k5"):
        tests[f"E10_{c}_vs_full_enabled"] = paired("e10", c, "full_enabled")
    tests = {k: v for k, v in tests.items() if v}
    for fam in ("E08", "E10"):
        fam_p = {k: v["p_exact"] for k, v in tests.items() if k.startswith(fam)}
        for k, p in holm(fam_p).items():
            tests[k]["holm_p"] = p
    out["paired_tests"] = tests
    # E09 main effects (task-level contrasts, paired bootstrap over tasks)
    X = S.filter(pl.col("exp") == "e09")
    if not X.is_empty():
        def lvl(c, f):
            m = dict(x.split("=") for x in c.split(","))
            return {"name": m["name"] == "neutral", "description": m["desc"] == "first_sentence",
                    "param_descriptions": m["params"] == "removed", "example": m["example"] == "on"}[f]
        effects = {}
        for f in ("name", "description", "param_descriptions", "example"):
            Y = X.with_columns(pl.col("condition").map_elements(lambda c: lvl(c, f), return_dtype=pl.Boolean).alias("lv"))
            G = Y.group_by("task_id", "lv").agg(pl.col("selection_correct").cast(float).mean().alias("acc"))
            W = G.pivot(on="lv", index="task_id", values="acc").drop_nulls().sort("task_id")
            if W.height:
                effects[f] = {"changed_level": {"name": "neutral hashed name", "description": "first sentence only",
                                                "param_descriptions": "removed", "example": "example call added"}[f],
                              **paired_bootstrap(W["true"], W["false"]), "aliased_with": "three-way interaction of the other factors (I = ABCD)"}
        out["e09_main_effects"] = effects
        save_table(E, "e09_effects.csv", pl.DataFrame([{"factor": k, "effect": v["diff"], "ci_low": v["ci95"][0], "ci_high": v["ci95"][1],
                                                         "p_bootstrap": v["p_bootstrap"], "n_tasks": v["n_tasks"]} for k, v in effects.items()]))
    S.write_parquet(RESULTS / E / "observations_scored.parquet")
    save_table(E, "observations_scored.csv", S.drop("request_id"))
    save_json(E, "inference_summary.json", out)
    return {"successful": out["successful"], "spent_usd": out["spent_usd"], "tests": len(tests)}
