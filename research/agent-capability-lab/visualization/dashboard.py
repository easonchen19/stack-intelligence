"""Standalone interactive research dashboard (reports/dashboard.html).

All values are read from result files at build time and embedded as one JSON blob; the page
uses vanilla JS + SVG (no CDN, no framework) so it opens offline and stays small. Graph
layouts are computed here with a fixed seed so the page does no physics work.
"""
from __future__ import annotations

import html
import json
from pathlib import Path

import duckdb
import networkx as nx
import polars as pl

from common.paths import MANIFESTS, NORMALIZED, REPORTS, RESULTS
from common.provenance import utc_now
from experiments.common import SEED, git_commit, to_jsonable

OBSERVED = "('introspected', 'third_party_reported')"
STREAM = """case when source_id='mcp_research_alliance' and observation_type='third_party_reported' then 'mra_glama_reported'
             when source_id='mcp_research_alliance' then 'mra_probe' else source_id end"""


def _j(rel: str):
    p = RESULTS / rel
    return json.loads(p.read_text()) if p.exists() else None


def _csv(rel: str) -> list[dict]:
    p = RESULTS / rel
    return pl.read_csv(p, infer_schema_length=5000).to_dicts() if p.exists() else []


def _round(rows: list[dict], nd: int = 4) -> list[dict]:
    return [{k: (round(v, nd) if isinstance(v, float) else v) for k, v in r.items()} for r in rows]


def _layout(g: nx.Graph, iterations: int = 200) -> dict:
    pos = nx.spring_layout(g, seed=SEED, weight="weight", iterations=iterations, k=1.6 / max(1, len(g)) ** 0.5)
    xs = [p[0] for p in pos.values()]
    ys = [p[1] for p in pos.values()]
    nx0, nx1, ny0, ny1 = min(xs), max(xs), min(ys), max(ys)
    return {n: (round((p[0] - nx0) / ((nx1 - nx0) or 1), 4), round((p[1] - ny0) / ((ny1 - ny0) or 1), 4)) for n, p in pos.items()}


def _galaxy() -> dict:
    g = _j("e01_universe/galaxy.json")
    G = nx.Graph()
    for p in g["parents"]:
        G.add_node("p:" + p["parent_id"])
    for leaf in g["leaves"]:
        G.add_edge("l:" + leaf["capability_id"], "p:" + leaf["parent_id"], weight=3.0)
    for e in g["provider_edges"]:
        G.add_edge("v:" + e["provider_id"], "l:" + e["capability_id"], weight=min(3.0, 0.3 + e["w"] / 50))
    pos = _layout(G)
    prov_tot: dict[str, int] = {}
    for e in g["provider_edges"]:
        prov_tot[e["provider_id"]] = prov_tot.get(e["provider_id"], 0) + e["w"]
    nodes = ([{"id": "p:" + p["parent_id"], "kind": "parent", "label": p["parent_label"], "parent": p["parent_id"], "n": p["identities"]} for p in g["parents"]]
             + [{"id": "l:" + x["capability_id"], "kind": "leaf", "label": x["label"], "parent": x["parent_id"], "n": x["identities"]} for x in g["leaves"]]
             + [{"id": "v:" + k, "kind": "provider", "label": k, "parent": None, "n": v} for k, v in prov_tot.items()])
    for n in nodes:
        n["x"], n["y"] = pos.get(n["id"], (0.5, 0.5))
    edges = ([{"s": "l:" + x["capability_id"], "t": "p:" + x["parent_id"], "w": None} for x in g["leaves"]]
             + [{"s": "v:" + e["provider_id"], "t": "l:" + e["capability_id"], "w": e["w"]} for e in g["provider_edges"]])
    return {"nodes": nodes, "edges": edges, "note": g["note"]}


def _composition() -> dict:
    rows = _csv("e05_composition/capability_cooccurrence.csv")
    tasks: dict[str, int] = {}
    G = nx.Graph()
    for r in rows:
        tasks[r["a"]], tasks[r["b"]] = r["tasks_a"], r["tasks_b"]
        G.add_edge(r["a"], r["b"], weight=max(0.1, r["jaccard"] * 4))
    pos = _layout(G, 300)
    nodes = [{"id": k, "n": v, "x": pos[k][0], "y": pos[k][1]} for k, v in tasks.items()]
    return {"nodes": nodes, "edges": _round([{k: r[k] for k in ("a", "b", "tasks_both", "jaccard", "lift", "confidence_a_to_b", "confidence_b_to_a")} for r in rows])}


def _token_hist() -> list[dict]:
    """Definition-token histogram per stream, log-spaced bins, unique definitions per stream. Cached as a committed CSV so
    the dashboard can be rebuilt without the 1.2 GB normalized data."""
    cache = RESULTS / "e01_universe" / "definition_token_histogram.csv"
    if not (NORMALIZED / "tools.parquet").exists():
        return _csv("e01_universe/definition_token_histogram.csv") if cache.exists() else []
    c = duckdb.connect()
    q = f"""
      with d as (select {STREAM} stream, definition_fp, any_value(def_tokens) tok
                 from '{NORMALIZED / "tools.parquet"}' where observation_type in {OBSERVED} and definition_fp is not null
                 group by all)
      select stream, least(floor(log10(greatest(tok,1)) * 8)::int, 32) b, count(*) n from d group by all order by stream, b"""
    rows = [{"stream": s, "lo": round(10 ** (b / 8)), "hi": round(10 ** ((b + 1) / 8)), "n": n} for s, b, n in c.sql(q).fetchall()]
    pl.DataFrame(rows).write_csv(cache)
    return rows


def _tasks() -> list[dict]:
    t = pl.read_csv(RESULTS / "e03_task_anatomy/task_analysis.csv", infer_schema_length=5000)
    u = pl.read_csv(RESULTS / "e04_utilization/utilization_analysis.csv", infer_schema_length=5000).select("task_id", "utilization")
    s = pl.read_csv(RESULTS / "splits/task_splits.csv").select("task_id", "split", "stratum")
    d = t.join(u, on="task_id", how="left").join(s, on="task_id", how="left")
    out = []
    for r in d.iter_rows(named=True):
        out.append({"id": r["task_id"], "cat": (r["stratum"] or "unclassified|").split("|")[0], "cx": r["complexity_class"], "split": r["split"],
                    "en": r["enabled_tools"], "calls": r["ref_calls"], "tools": r["unique_ref_tools"], "srv": r["unique_ref_servers"],
                    "steps": r["sequential_steps"], "vf": r["value_flow_edges"], "u": round(r["utilization"], 4) if r["utilization"] is not None else None,
                    "par": (r["ref_capability_parents"] or "").split("|") if r["ref_capability_parents"] else []})
    return out


def _sources() -> list[dict]:
    m = json.loads((MANIFESTS / "source_manifest.json").read_text())
    m = m.get("sources", m)
    cov = {r["source_id"]: r for r in _csv_any(MANIFESTS / "source_coverage.csv")}
    out = []
    for sid, s in m.items():
        files = s.get("files") or []
        out.append({"id": sid, "name": s.get("name"), "publisher": s.get("publisher"), "tier": s.get("tier"), "role": s.get("role"),
                    "revision": s.get("revision"), "license": s.get("license"), "redistribution": s.get("redistribution"),
                    "collected": s.get("collection_finished_utc") or s.get("collected_utc"), "files": len(files),
                    "mb": round(sum((f.get("bytes") or 0) for f in files) / 1e6, 1),
                    "raw_records": (cov.get(sid) or {}).get("raw_records"), "parsed_records": (cov.get(sid) or {}).get("parsed_records"),
                    "status": s.get("status") or ("collected" if files else "not collected")})
    return out


def _csv_any(p: Path) -> list[dict]:
    return pl.read_csv(p, infer_schema_length=5000).to_dicts() if p.exists() else []


def payload() -> dict:
    e01 = _j("e01_universe/ecosystem_statistics.json")
    e02 = _j("e02_redundancy/redundancy_summary.json")
    e03 = _j("e03_task_anatomy/task_summary.json")
    e04 = _j("e04_utilization/utilization_summary.json")
    e05 = _j("e05_composition/composition_summary.json")
    e06 = _j("e06_alignment/alignment_summary.json")
    e07 = _j("e07_retrieval/statistical_analysis.json")
    e11 = _j("e11_evolution/evolution_summary.json")
    tf = _csv("e04_utilization/tool_frequency.csv")
    return to_jsonable({
        "meta": {"generated_utc": utc_now(), "commit": git_commit(), "seed": SEED},
        "sources": _sources(),
        "e01": {"stats": e01, "streams": _round(_csv("e01_universe/observed_by_stream.csv")), "parents": _round(_csv("e01_universe/capability_distribution_parents.csv")),
                "overlap": _csv("e01_universe/project_overlap_by_stream.csv"), "schema": _round(_csv("e01_universe/schema_completeness_by_stream.csv")),
                "tokens": _token_hist()},
        "galaxy": _galaxy(),
        "e02": {"summary": e02, "bands": _round(_csv("e02_redundancy/similarity_bands.csv")),
                "dup_top": _round(_csv("e02_redundancy/tool_duplication.csv")[:25])} if e02 else None,
        "e03": {"summary": e03, "tasks": _tasks()},
        "e04": {"summary": e04, "curve": _round(_csv("e04_utilization/cumulative_calls_curve.csv")),
                "tools": _round([{k: r[k] for k in ("tool_name", "server_key", "exposure_tasks", "calls", "invocation_tasks", "conditional_utilization", "capability_parents")} for r in tf])},
        "e05": {"summary": e05, "net": _composition(), "transitions": _round(_csv("e05_composition/capability_transitions.csv")),
                "servers": _round(_csv("e05_composition/server_relationships.csv")), "patterns": _csv("e05_composition/workflow_patterns.csv")},
        "e06": {"summary": e06, "rows": _round(_csv("e06_alignment/supply_demand_alignment.csv"))},
        "e07": {"stats": e07, "summary": _round(_csv("e07_retrieval/retrieval_summary.csv")), "tradeoffs": _round(_csv("e07_retrieval/retrieval_token_tradeoffs.csv")),
                "catalog": _j("e07_retrieval/catalog_environment.json"), "frozen": _j("e07_retrieval/frozen_params.json")},
        "e08_e10": {"plan": _j("e08_e10_inference/plan_summary.json"), "summary": _j("e08_e10_inference/inference_summary.json"),
                    "conditions": {ex: _round(_csv(f"e08_e10_inference/{ex}_conditions.csv")) for ex in ("e08", "e09", "e10")},
                    "effects": _round(_csv("e08_e10_inference/e09_effects.csv"))},
        "e11": {"summary": e11, "kinds": _csv("e11_evolution/change_kinds.csv")} if e11 else None,
        "validation": {"report": _j("validation/validation_report.json"), "reconciliation": _j("validation/metric_reconciliation.json"),
                       "ledger": _csv("validation/findings_ledger.csv"), "manifest": _j("validation/experiment_manifest.json")},
    })


TEMPLATE = (Path(__file__).parent / "dashboard_template.html")


def build() -> dict:
    data = json.dumps(payload(), separators=(",", ":"), default=str).replace("</", "<\\/")
    page = TEMPLATE.read_text().replace("/*__DATA__*/null", data).replace("__GENERATED__", html.escape(utc_now()))
    REPORTS.mkdir(parents=True, exist_ok=True)
    out = REPORTS / "dashboard.html"
    out.write_text(page)
    return {"path": str(out), "bytes": out.stat().st_size}


if __name__ == "__main__":
    print(build())
