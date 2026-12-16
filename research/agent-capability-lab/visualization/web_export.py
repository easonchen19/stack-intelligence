"""Compact, aggregate-only export of the results for publication on a website: one JSON document and the same numbers
as a long-format CSV. Every value is read from a committed result file; nothing here is computed from raw or
restricted rows, and no tool description or task text is included."""
from __future__ import annotations

import csv
import json
from pathlib import Path

import polars as pl

from common.paths import MANIFESTS, RESULTS
from common.provenance import utc_now
from experiments.common import git_commit

ID = "agent-capability-intelligence-2026-12"
METHOD_LABEL = {
    "random": "Random", "popularity_dev": "Popularity prior (fitted on dev tasks)", "keyword": "Keyword match",
    "bm25_name": "BM25, names", "bm25_desc": "BM25, descriptions", "bm25_name_desc": "BM25, names + descriptions",
    "bm25_name_desc_schema": "BM25, names + descriptions + schema", "semantic": "Embeddings (bge-small)",
    "hybrid": "Hybrid (BM25 + embeddings)", "capability_aware": "Capability-aware hybrid",
}


def _j(rel: str):
    return json.loads((RESULTS / rel).read_text())


def _f(x, nd=4):
    return None if x is None else round(float(x), nd)


def build(out_dir: Path, repository: str | None = None) -> dict:
    e01, e03, e04 = _j("e01_universe/ecosystem_statistics.json"), _j("e03_task_anatomy/task_summary.json"), _j("e04_utilization/utilization_summary.json")
    e05, e06, e07 = _j("e05_composition/composition_summary.json"), _j("e06_alignment/alignment_summary.json"), _j("e07_retrieval/statistical_analysis.json")
    e02, e11, cat = _j("e02_redundancy/redundancy_summary.json"), _j("e11_evolution/evolution_summary.json"), _j("e07_retrieval/catalog_environment.json")
    inf_p = RESULTS / "e08_e10_inference" / "inference_summary.json"
    inf = json.loads(inf_p.read_text()) if inf_p.exists() else None
    cov = pl.read_csv(MANIFESTS / "source_coverage.csv", infer_schema_length=0).to_dicts()
    streams = pl.read_csv(RESULTS / "e01_universe/observed_by_stream.csv").to_dicts()
    S = pl.read_csv(RESULTS / "e07_retrieval/retrieval_summary.csv")
    ledger = pl.read_csv(RESULTS / "validation/findings_ledger.csv", infer_schema_length=0).to_dicts()

    def ret(env: str, k: int) -> list[dict]:
        rows = S.filter((pl.col("environment") == env) & (pl.col("k") == k)).sort("recall", descending=True).to_dicts()
        return [{"method": r["method"], "label": METHOD_LABEL.get(r["method"], r["method"]), "k": k, "tasks": r["tasks"],
                 "recall": _f(r["recall"]), "recallLow": _f(r["recall_ci95_lo"]), "recallHigh": _f(r["recall_ci95_hi"]),
                 "hit": _f(r["hit"]), "completeCoverage": _f(r["complete_coverage"]), "meanTokens": _f(r["tokens"], 1),
                 "unjudgedShare": _f(r["unjudged_share"])} for r in rows]

    hyp = [{"id": hid, "a": h["a"], "b": h["b"], "aLabel": METHOD_LABEL.get(h["a"], h["a"]), "bLabel": METHOD_LABEL.get(h["b"], h["b"]),
            "metric": h["metric"], "tasks": h["n_tasks"], "meanA": _f(h["mean_a"]), "meanB": _f(h["mean_b"]), "diff": _f(h["diff"]),
            "ciLow": _f(h["ci95"][0]), "ciHigh": _f(h["ci95"][1]), "pHolm": _f(h["p_holm"]), "supported": bool(h["supported_at_0.05"])}
           for hid, h in e07["hypotheses"].items()]
    src_keep = ("id", "name", "status", "revision", "license", "redistribution")
    sources = [{"id": c["source_id"], "name": c["name"], "status": c["status"], "revision": (c.get("revision") or "")[:12] or None,
                "license": c["license"], "redistribution": c["redistribution"],
                "toolRecords": int(c["raw_tool_records"]) if (c.get("raw_tool_records") or "").isdigit() else None,
                "taskRecords": int(c["raw_task_records"]) if (c.get("raw_task_records") or "").isdigit() else None} for c in cov]
    o = e01["observed"]
    c2 = e02["concept2_identical_definitions"]
    doc = {
        "id": ID, "generatedAt": utc_now(), "codeCommit": git_commit(), "repository": repository,
        "sources": sources,
        "supply": {"observedToolRecords": o["observed_tool_records"], "toolIdentities": o["unique_tool_identities"],
                   "uniqueDefinitions": o["unique_definition_fps"], "serverProjectsWithTools": o["server_projects_with_observed_tools"],
                   "providersWithObservedTools": e01["entity_resolution"]["providers_with_observed_tools"], "unclassifiedShare": _f(e01["capability"]["unclassified_rate"]),
                   "identitiesSharingDefinition": c2["identities_in_shared_fps"], "identitiesFingerprinted": c2["identities"] - c2["identities_without_fingerprint"],
                   "medianDefinitionTokens": e01["definition_tokens"]["per_unique_definition_all"]["median"],
                   "serversChanged": e11["ecosystem"]["servers_with_any_change_among_2plus"], "serversObservedTwice": e11["ecosystem"]["servers_with_2plus_observations"],
                   "changedShare": _f(e11["ecosystem"]["share_with_any_change"]),
                   "changesWithoutVersionChange": _f(e11["ecosystem"]["share_changes_without_server_version_change"]),
                   "streams": [{"stream": s["stream"], "toolRecords": s["tool_records"], "toolIdentities": s["tool_identities"],
                                "serverProjects": s["server_projects"]} for s in streams]},
        "demand": {"tasks": e03["tasks"], "medianEnabledTools": e03["enabled_tools"]["median"], "medianEnabledServers": e03["enabled_servers"]["median"],
                   "medianUniqueReferenceTools": e03["unique_ref_tools"]["median"], "medianReferenceCalls": e03["ref_calls"]["median"],
                   "crossServerTasks": e03["cross_server_tasks"]["k"], "crossServerLow": _f(e03["cross_server_tasks"]["ci95_wilson"][0]),
                   "crossServerHigh": _f(e03["cross_server_tasks"]["ci95_wilson"][1]), "valueFlowTasks": e03["tasks_with_value_flow_dependency"],
                   "medianUtilization": _f(e04["utilization"]["median"]), "meanUtilization": _f(e04["utilization"]["mean"]),
                   "utilizationLow": _f(e04["utilization"]["mean_ci95_bootstrap"][0]), "utilizationHigh": _f(e04["utilization"]["mean_ci95_bootstrap"][1]),
                   "enabledToolUniverse": e04["eligible_universe_tools"], "toolsNeverCalled": e04["tools_never_invoked"],
                   "totalCalls": e04["total_calls"], "top10pctShareOfCalls": _f(e04["concentration_calls"]["top_10pct_tools_share_of_calls"]),
                   "giniCalls": _f(e04["concentration_calls"]["gini"]), "distinctCapabilityStacks": e05["distinct_capability_stacks"],
                   "intentions": [{"parent": k, "tasks": v} for k, v in e03["intention_parents_task_counts"].items()]},
        "alignment": {"referencedTools": sum(e06["mapping_referenced_tools"].values()), "verified": e06["mapping_referenced_tools"]["verified_identity"],
                      "candidate": e06["mapping_referenced_tools"]["candidate_identity"],
                      "serverOnly": e06["mapping_referenced_tools"]["server_matched_tool_absent"],
                      "unmatched": e06["mapping_referenced_tools"]["server_unmatched"],
                      "leavesDemanded": e06["capability_leaves_demanded"], "leavesWithoutSupply": len(e06["leaves_with_zero_observed_supply"]),
                      "medianProvidersPerLeaf": e06["supply_providers_per_leaf"]["median"]},
        "retrieval": {"evalTasks": e07["hypotheses"]["H1"]["n_tasks"], "inventoryTools": e06["atlas_tools"],
                      "k10": ret("B_atlas_inventory", 10), "k20": ret("B_atlas_inventory", 20), "hypotheses": hyp,
                      "catalog": {"definitions": cat["catalog_docs"], "tasksWithMappedReference": cat["tasks_with_any_mapped_reference"],
                                  "k10": ret("C_natural_mapped", 10)}},
        "inference": ({"status": "measured", "model": inf["model"], "successful": inf["successful"], "planned": inf["planned"],
                       "spentUsd": inf["spent_usd"]} if inf and inf.get("record_type") == "actual_inference" else {"status": "not_run"}),
        "findings": [{"id": r["finding_id"], "statement": r["statement"], "value": r["value"], "numerator": r["numerator"],
                      "denominator": r["denominator"], "validation": r["validation_status"], "note": r["limitations"]} for r in ledger],
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    jp, cp = out_dir / f"{ID}.json", out_dir / f"{ID}.csv"
    jp.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    with open(cp, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["section", "key", "value", "low", "high", "note"])
        for k, v in doc["supply"].items():
            if not isinstance(v, list):
                w.writerow(["supply", k, v, "", "", ""])
        for s in doc["supply"]["streams"]:
            w.writerow(["supply_stream", s["stream"], s["toolRecords"], "", "", f"identities {s['toolIdentities']}; server projects {s['serverProjects']}"])
        for k, v in doc["demand"].items():
            if not isinstance(v, list):
                w.writerow(["demand", k, v, "", "", ""])
        for x in doc["demand"]["intentions"]:
            w.writerow(["demand_intention", x["parent"], x["tasks"], "", "", "tasks"])
        for k, v in doc["alignment"].items():
            w.writerow(["alignment", k, v, "", "", ""])
        for env, key in (("B", "k10"), ("B", "k20")):
            for r in doc["retrieval"][key]:
                w.writerow([f"retrieval_{env}_{key}", r["method"], r["recall"], r["recallLow"], r["recallHigh"], f"mean tokens {r['meanTokens']}; hit {r['hit']}"])
        for r in doc["retrieval"]["catalog"]["k10"]:
            w.writerow(["retrieval_C_k10", r["method"], r["recall"], r["recallLow"], r["recallHigh"], f"unjudged share {r['unjudgedShare']}"])
        for h in doc["retrieval"]["hypotheses"]:
            w.writerow(["hypothesis", h["id"], h["diff"], h["ciLow"], h["ciHigh"], f"{h['a']} vs {h['b']} {h['metric']}; Holm p {h['pHolm']}; supported {h['supported']}"])
        for x in doc["findings"]:
            w.writerow(["finding", x["id"], x["value"], "", "", x["statement"]])
    return {"json": str(jp), "csv": str(cp)}
