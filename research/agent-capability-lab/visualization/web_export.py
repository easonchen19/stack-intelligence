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


COST_ID = "tool-exposure-cost-2026-12"
TIER_KEYS = {"exact_version": "exact", "nearest_version": "nearest", "name_lineage_candidate": "lineage", "name_only": "nameOnly"}


def build_cost(out_dir: Path, repository: str | None = None) -> dict:
    """Aggregate export for the exposure-cost and overlap note (E12). Reads only committed E12/E05/E06 results."""
    s = _j("e12_cost_overlap/summary.json")
    ex, ov = s["exposure"], s["overlap"]
    caps = pl.read_csv(RESULTS / "e12_cost_overlap/overlap_by_capability.csv").head(10).to_dicts()
    co = pl.read_csv(RESULTS / "e12_cost_overlap/cooccurrence_top.csv").head(8).to_dicts()
    from experiments.e12_exposure_cost import _parent_label

    models = [{"id": m, "label": s["model_labels"][m], "inputUsdPerMTok": p} for m, p in s["input_price_usd_per_mtok"].items()]
    strategies = [{
        "id": r["strategy"], "label": r["label"], "tasks": r["tasks"], "toolsShown": r["tools_shown_median"],
        "perRequestMedian": _f(r["per_request_median"], 1), "perRequestMean": _f(r["per_request_mean"], 1),
        "perTaskMedian": _f(r["per_task_median"], 1), "perTaskMean": _f(r["per_task_mean"], 1),
        "perTaskMeanLow": _f(r["per_task_mean_lo"], 1), "perTaskMeanHigh": _f(r["per_task_mean_hi"], 1),
        "perTaskP90": _f(r["per_task_p90"], 1), "ratioToTaskEnabled": _f(r["ratio_to_task_enabled"], 6),
        "recall": _f(r["recall"], 6), "recallLow": _f(r["recall_lo"], 6), "recallHigh": _f(r["recall_hi"], 6),
        "complete": _f(r["complete"], 6), "completeLow": _f(r["complete_lo"], 6), "completeHigh": _f(r["complete_hi"], 6),
        "costs": [{"model": m["id"], "usdPer1000Tasks": _f(r[f"usd_per_1000_tasks_{m['id']}"], 2)} for m in models],
    } for r in ex["strategies"]]
    doc = {
        "id": COST_ID, "generatedAt": utc_now(), "codeCommit": git_commit(), "repository": repository,
        "status": "modelled", "pricesAsOf": s["prices_as_of"], "models": models,
        "exposure": {"tasks": ex["tasks"], "inventoryTools": ex["inventory_tools"], "inventoryTokens": ex["inventory_tokens"],
                     "definitionTiers": {TIER_KEYS[k]: v for k, v in ex["inventory_definition_tiers"].items()},
                     "turns": {k: ex["turns"][k] for k in ("median", "mean", "p90", "min", "max")},
                     "resentShare": _f(ex["resent_share_task_enabled"], 6), "retrievalMethod": METHOD_LABEL["capability_aware"],
                     "strategies": strategies},
        "overlap": {"tasks": ov["tasks"], "capabilitiesDemanded": ov["capabilities_demanded"],
                    "medianProviders": ov["median_providers_per_demanded_capability"], "minProviders": ov["min_providers_per_demanded_capability"],
                    "identities": ov["identical_definitions"]["identities"],
                    "identityShareInSharedDefinitions": _f(ov["identical_definitions"]["share_identities_in_shared_fps"], 6),
                    "definitionsSharedAcrossProviders": ov["identical_definitions"]["fps_shared_across_2plus_providers"],
                    "identitiesInCrossProviderDefinitions": ov["identical_definitions"]["identities_in_cross_provider_fps"],
                    "alternatives": {"referenceTools": ov["reference_tool_alternatives"]["reference_tools"],
                                     "cos07": ov["reference_tool_alternatives"]["0.7"], "cos08": ov["reference_tool_alternatives"]["0.8"],
                                     "cos09": ov["reference_tool_alternatives"]["0.9"]},
                    "distinctCapabilityStacks": ov["distinct_capability_stacks"],
                    "capabilities": [{"id": c["capability_id"], "label": c["label"], "parentLabel": c["parent_label"], "tasks": c["demand_tasks"],
                                      "referenceTools": c["reference_tools"], "providers": c["supply_providers"],
                                      "toolsChecked": c["reference_tools_with_candidates_checked"] or 0,
                                      "withAlternative": c["reference_tools_with_alternative"] or 0,
                                      "medianAlternativeProviders": c["median_alternative_providers"]} for c in caps],
                    "cooccurrence": [{"a": c["a"], "aLabel": c["a_label"], "b": c["b"], "bLabel": c["b_label"], "tasksBoth": c["tasks_both"],
                                      "tasksA": c["tasks_a"], "tasksB": c["tasks_b"], "lift": _f(c["lift"], 6)} for c in co],
                    "topStacks": [{"parents": [_parent_label(p) for p in st.split("+")], "tasks": n} for st, n in ov["top_capability_stacks"]]},
    }
    out_dir.mkdir(parents=True, exist_ok=True)
    jp, cp = out_dir / f"{COST_ID}.json", out_dir / f"{COST_ID}.csv"
    jp.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    with open(cp, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["section", "key", "value", "low", "high", "note"])
        e = doc["exposure"]
        for k in ("tasks", "inventoryTools", "inventoryTokens", "resentShare"):
            w.writerow(["exposure", k, e[k], "", "", ""])
        w.writerow(["exposure", "turnsMedian", e["turns"]["median"], e["turns"]["min"], e["turns"]["max"], "model turns per task (min, max)"])
        for t, n in e["definitionTiers"].items():
            w.writerow(["definition_tier", t, n, "", "", "of the inventory tools"])
        for r in e["strategies"]:
            w.writerow(["tokens_per_task_mean", r["id"], r["perTaskMean"], r["perTaskMeanLow"], r["perTaskMeanHigh"], r["label"]])
            w.writerow(["tokens_per_request_median", r["id"], r["perRequestMedian"], "", "", f"{r['toolsShown']:g} tools shown (median)"])
            w.writerow(["recall", r["id"], r["recall"], r["recallLow"], r["recallHigh"], "share of reference tools included"])
            w.writerow(["complete_coverage", r["id"], r["complete"], r["completeLow"], r["completeHigh"], "tasks with every reference tool included"])
            for c in r["costs"]:
                w.writerow(["usd_per_1000_tasks", f"{r['id']}:{c['model']}", c["usdPer1000Tasks"], "", "", f"modelled, list input prices as of {doc['pricesAsOf']}"])
        o = doc["overlap"]
        for k in ("tasks", "capabilitiesDemanded", "medianProviders", "minProviders", "identityShareInSharedDefinitions",
                  "definitionsSharedAcrossProviders", "identitiesInCrossProviderDefinitions", "distinctCapabilityStacks"):
            w.writerow(["overlap", k, o[k], "", "", ""])
        for k, v in o["alternatives"].items():
            w.writerow(["reference_tool_alternatives", k, v, "", "", "reference tools with a candidate alternative from another provider"])
        for c in o["capabilities"]:
            w.writerow(["capability", c["id"], c["providers"], "", "", f"tasks {c['tasks']}; reference tools {c['referenceTools']}; with alternative {c['withAlternative']}"])
        for c in o["cooccurrence"]:
            w.writerow(["cooccurrence", f"{c['a']}+{c['b']}", c["tasksBoth"], "", "", f"lift {c['lift']}"])
    return {"json": str(jp), "csv": str(cp)}
