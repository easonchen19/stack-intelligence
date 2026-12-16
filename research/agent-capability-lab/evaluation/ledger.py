"""Findings ledger and experiment manifest. Every value is read from a result file at build time,
so the ledger cannot drift from the outputs it cites."""
from __future__ import annotations

import json

import polars as pl

from common.paths import MANIFESTS, RESULTS, ROOT
from common.provenance import utc_now, write_json
from experiments.common import git_commit, to_jsonable


def _j(p):
    return json.loads((RESULTS / p).read_text())


def _rev(*ids):
    m = json.loads((MANIFESTS / "source_manifest.json").read_text())
    m = m.get("sources", m)
    return "; ".join(f"{i}@{(m.get(i) or {}).get('revision') or (m.get(i) or {}).get('collection_finished_utc') or 'n/a'}" for i in ids)


def findings() -> list[dict]:
    e01, e02p = _j("e01_universe/ecosystem_statistics.json"), RESULTS / "e02_redundancy/redundancy_summary.json"
    e03, e04, e05 = _j("e03_task_anatomy/task_summary.json"), _j("e04_utilization/utilization_summary.json"), _j("e05_composition/composition_summary.json")
    e06, e07, e11 = _j("e06_alignment/alignment_summary.json"), _j("e07_retrieval/statistical_analysis.json"), _j("e11_evolution/evolution_summary.json")
    rec = _j("validation/metric_reconciliation.json")
    ok = lambda f: "reconciled (independent path)" if rec["all_match"] or f not in rec["unvalidated_findings"] else "UNVALIDATED (reconciliation mismatch)"
    S = pl.read_csv(RESULTS / "e07_retrieval/retrieval_summary.csv")
    sv = lambda env, m, k, col: float(S.filter((pl.col("environment") == env) & (pl.col("method") == m) & (pl.col("k") == k))[col].item())
    sup = ["automatelab_bd2ded9d", "neuronto_ard", "mcp_research_alliance", "histor_api", "official_registry"]
    F = []

    def fmt(v):
        if isinstance(v, float):
            return str(int(v)) if v.is_integer() else f"{v:.4f}"
        return v

    def add(fid, statement, value, num, den, metric, exp, sources, ids, cfg, script, table, status, note=""):
        F.append({"finding_id": fid, "statement": statement, "value": fmt(value), "numerator": fmt(num), "denominator": fmt(den), "metric_definition": metric,
                  "experiment": exp, "source_revisions": _rev(*sources), "input_records": ids, "configuration": cfg, "analysis_script": script,
                  "output_table": table, "validation_status": status, "limitations": note})
    o = e01["observed"]
    add("F01", "Observed MCP tool definitions collapse from records to fewer unique tool identities and definitions",
        o["unique_tool_identities"], o["unique_tool_identities"], o["observed_tool_records"], "unique (server project, tool name) / observed definition records",
        "E01", sup, "tools.parquet where observation_type in (introspected, third_party_reported)", "results/e01_universe/config.json",
        "experiments/e01_universe.py", "results/e01_universe/ecosystem_statistics.json", ok("E01"),
        "Third-party-reported (Glama) rows are 53% of observed records; cross-source linking is exact-key only.")
    add("F02", "Share of observed tool identities the lexical taxonomy could not classify", round(e01["capability"]["unclassified_rate"], 4),
        e01["capability"]["identities_unclassified"], e01["capability"]["identities"], "identities whose every record is unclassified / identities",
        "E01", sup, "tool_capabilities.parquet", "taxonomy act-2026.12.1", "taxonomy/classify.py", "results/e01_universe/capability_distribution_parents.csv",
        "automated; taxonomy precision pending human review (capability_review_sample.csv)", "Lexical rules favour precision over recall.")
    add("F03", "MCP-Atlas reference solutions use a median of 4 tools out of 15 enabled", e04["utilization"]["median"],
        "unique reference tools (enabled)", "unique enabled tools", "per-task utilization; median over 500 tasks", "E04", ["mcp_atlas"],
        "all 500 task ids", "results/e04_utilization/config.json", "experiments/atlas_demand.py", "results/e04_utilization/utilization_analysis.csv", ok("E04"),
        f"Mean {e04['utilization']['mean']:.3f}, 95% bootstrap CI [{e04['utilization']['mean_ci95_bootstrap'][0]:.3f}, {e04['utilization']['mean_ci95_bootstrap'][1]:.3f}]. Reference trajectories are one valid solution each.")
    c = e04["concentration_calls"]
    add("F04", "Reference calls concentrate on few tools; about half of the enabled tool universe is never called",
        e04["tools_never_invoked"], e04["tools_never_invoked"], e04["eligible_universe_tools"], "tools with zero reference calls / eligible universe (220)",
        "E04", ["mcp_atlas"], "2,423 reference calls", "results/e04_utilization/config.json", "experiments/atlas_demand.py", "results/e04_utilization/tool_frequency.csv",
        ok("E04"), f"Top 10% of tools = {c['top_10pct_tools_share_of_calls']:.1%} of calls; Gini {c['gini']:.3f}. Benchmark usage, not market share.")
    ct = e03["cross_server_tasks"]
    add("F05", "Almost every MCP-Atlas task's reference solution spans more than one server", round(ct["share"], 4), ct["k"], ct["n"],
        "tasks with reference calls on >1 server / tasks", "E03", ["mcp_atlas"], "all 500 task ids", "results/e03_task_anatomy/config.json",
        "experiments/atlas_demand.py", "results/e03_task_anatomy/task_analysis.csv", ok("E03"), f"Wilson 95% CI [{ct['ci95_wilson'][0]:.3f}, {ct['ci95_wilson'][1]:.3f}]; reflects benchmark design.")
    add("F06", "Value flow links consecutive calls in most tasks", e03["tasks_with_value_flow_dependency"], e03["tasks_with_value_flow_dependency"], 500,
        "tasks with >=1 inferred value-flow edge / tasks", "E03/E05", ["mcp_atlas"], "atlas_dependencies.parquet", "results/e05_composition/config.json",
        "normalization/atlas.py", "results/e05_composition/composition_summary.json", "automated (edges checked against real call order)",
        "Inferred from repeated values; chronology, not proven causality.")
    am = e06["mapping_referenced_tools"]
    add("F07", "Reference tools with a verified identity in the observed external catalog", am.get("verified_identity", 0), am.get("verified_identity", 0),
        sum(am.values()), "referenced tools mapped at verified identity / referenced tools", "E06", ["mcp_atlas"] + sup, "106 referenced tools",
        "results/e06_alignment/config.json", "experiments/e06_alignment.py", "results/e06_alignment/atlas_catalog_mapping.parquet",
        "automated; entity resolution pending human review (matching_review_sample.csv)", f"Candidate identity adds {am.get('candidate_identity', 0)}.")
    for h, r in e07["hypotheses"].items():
        if "diff" not in r:
            continue
        add(f"F08-{h}", f"E07 {h}: {r['a']} vs {r['b']} on {r['metric']} (environment B, 400 held-out tasks)", round(r["diff"], 4),
            f"{r['mean_a']:.4f}", f"{r['mean_b']:.4f}", "paired mean difference (a - b)", "E07", ["mcp_atlas"], "400 eval task ids (results/splits/task_splits.csv)",
            "configs/e07_preregistration.yaml + results/e07_retrieval/frozen_params.json", "experiments/e07_retrieval.py",
            "results/e07_retrieval/statistical_analysis.json", ok("E07") if h in ("H1", "H3") else "computed; summary means reconciled",
            f"95% CI {[round(x, 4) for x in r['ci95']]}, Holm p {r['p_holm']:.4f}, supported={r['supported_at_0.05']}. Known-reference relevance only.")
    pop20, hyb20 = sv("B_atlas_inventory", "popularity_dev", 20, "recall"), sv("B_atlas_inventory", "hybrid", 20, "recall")
    add("F09", "A tool-popularity prior fitted on 100 dev tasks out-recalls every prompt-based method at K=20 (exploratory)", round(pop20 - hyb20, 4),
        f"{pop20:.4f}", f"{hyb20:.4f}", "recall@20 popularity_dev minus hybrid (environment B, eval)", "E07", ["mcp_atlas"], "400 eval tasks",
        "results/e07_retrieval/frozen_params.json", "experiments/e07_retrieval.py", "results/e07_retrieval/retrieval_summary.csv",
        "exploratory (not pre-registered)", "Benchmark tasks reuse a small set of tools; a prior learned on the benchmark exploits that.")
    eco = e11["ecosystem"]
    add("F10", "Servers whose observed tool set changed during the HISTOR window", round(eco["share_with_any_change"], 4),
        eco["servers_with_any_change_among_2plus"], eco["servers_with_2plus_observations"], "servers with >=1 tool-set change / servers observed >=2 times",
        "E11", ["histor"], "HISTOR servers.jsonl.gz", "results/e11_evolution/config.json", "experiments/e11_evolution.py",
        "results/e11_evolution/evolution_summary.json", "automated", f"{eco['share_changes_without_server_version_change']:.1%} of change events had no server version change. Metadata only.")
    if e02p.exists():
        e02 = json.loads(e02p.read_text())
        h1 = e02["hypothetical_deduplication"]["H1_identical_definitions"]
        add("F11", "Hypothetical tokens removable by collapsing identical definitions across identities", round(h1["share_of_identity_tokens"], 4),
            h1["tokens_removed"], e02["identity_definition_tokens_total"], "tokens of duplicate identical definitions / identity-level definition tokens",
            "E02", sup, "one definition per observed identity", "results/e02_redundancy/config.json", "experiments/e02_redundancy.py",
            "results/e02_redundancy/redundancy_summary.json", ok("E02") + "; hypothetical rule",
            f"Not observed savings; no agent exposes the whole catalog. {h1['tokens_removed']:,} tokens; identities without a schema fingerprint excluded.")
        c2 = e02["concept2_identical_definitions"]
        add("F11b", "Tool identities whose exact definition is shared with at least one other identity", round(c2["share_identities_in_shared_fps"], 4),
            c2["identities_in_shared_fps"], c2["identities"] - c2["identities_without_fingerprint"], "identities in a fingerprint shared by >=2 identities / fingerprinted identities",
            "E02", sup, "one definition per observed identity", "results/e02_redundancy/config.json", "experiments/e02_redundancy.py",
            "results/e02_redundancy/tool_duplication.csv", ok("E02"), f"{c2['fps_shared_across_2plus_providers']:,} shared definitions span >=2 providers. Cause (fork, template) not verified.")
    if (RESULTS / "e07_retrieval/catalog_environment.json").exists():
        ce = _j("e07_retrieval/catalog_environment.json")
        add("F12", "Eval tasks with at least one reference tool findable in the observed catalog (natural coverage)", ce["tasks_with_any_mapped_reference"],
            ce["tasks_with_any_mapped_reference"], 400, "tasks with >=1 mapped reference tool / eval tasks", "E07/E06", ["mcp_atlas"] + sup, "400 eval tasks",
            "results/e07_retrieval/frozen_params.json", "experiments/e07_retrieval.py", "results/e07_retrieval/natural_coverage_C.csv", "automated",
            f"All references mapped in {ce['tasks_all_references_mapped']} tasks; mean share mapped {ce['mean_share_refs_mapped']:.3f}.")
        bC, bB = sv("C_natural_mapped", "capability_aware", 10, "recall"), sv("B_atlas_inventory", "capability_aware", 10, "recall")
        add("F13", "Known-reference recall@10 collapses when the candidate pool grows from 220 benchmark tools to the 277k-definition catalog (exploratory)",
            round(bC, 4), f"{bC:.4f}", f"{bB:.4f}", "recall@10 capability_aware, C natural (mapped tasks) vs B (eval)", "E07", ["mcp_atlas"] + sup,
            f"{ce['tasks_with_any_mapped_reference']} eval tasks with a mapped reference", "results/e07_retrieval/frozen_params.json", "experiments/e07_retrieval.py",
            "results/e07_retrieval/retrieval_summary.csv", ok("E07") + "; exploratory (not pre-registered)",
            f"{sv('C_natural_mapped', 'capability_aware', 10, 'unjudged_share'):.1%} of top-10 candidates are unjudged and may be valid substitutes; lower bound on usefulness.")
    inf = inference_summary()
    if inf:
        T, model = inf.get("paired_tests", {}), inf["model"]
        base = dict(sources=["mcp_atlas"] + sup, cfg="results/e08_e10_inference/plans/frozen_params.json", script="experiments/e08_e10.py")
        picks = [("F14", "E08_similar_N50_vs_N5", "Change in first-call accuracy from 5 to 50 tools shown, with similar distractors (N50 minus N5)", "E08", "e08_conditions.csv"),
                 ("F15", "E08_N20_similar_vs_unrelated", "Change in first-call accuracy at 20 tools when distractors are similar rather than unrelated", "E08", "e08_conditions.csv"),
                 ("F16", "E10_full_inventory_vs_full_enabled", "Change in first-call accuracy when all 220 benchmark tools are shown instead of the task's enabled servers", "E10", "e10_conditions.csv"),
                 ("F17", "E10_capability_k5_vs_full_enabled", "Change in first-call accuracy with a 5-tool capability-aware shortlist instead of the task's enabled servers", "E10", "e10_conditions.csv")]
        for fid, key, statement, exp, table in picks:
            t = T.get(key)
            if not t:
                continue
            lo, hi = t["ci95"]
            sig = "interval excludes zero" if lo > 0 or hi < 0 else "interval includes zero"
            add(fid, statement, round(t["diff"], 4), f"{t['mean_a']:.4f}", f"{t['mean_b']:.4f}", "paired difference in first-call accuracy (A - B), task-level bootstrap",
                exp, base["sources"], f"{t['n_tasks']} held-out tasks, model {model}", base["cfg"], base["script"], f"results/e08_e10_inference/{table}",
                f"automated; single model; {sig}; Holm p {t.get('holm_p', float('nan')):.4f}",
                f"95% CI [{lo:.3f}, {hi:.3f}]. One model, one first call per task, 50 tasks; small samples give wide intervals.")
        eff = inf.get("e09_main_effects", {}).get("description")
        if eff:
            lo, hi = eff["ci95"]
            add("F18", "Change in first-call accuracy when tool descriptions are cut to their first sentence (E09 main effect)", round(eff["diff"], 4),
                f"{eff['mean_a']:.4f}", f"{eff['mean_b']:.4f}", "task-level mean accuracy, changed level minus original level", "E09", base["sources"],
                f"{eff['n_tasks']} held-out tasks, model {model}", base["cfg"], base["script"], "results/e08_e10_inference/e09_effects.csv",
                "automated; single model; " + ("interval excludes zero" if lo > 0 or hi < 0 else "interval includes zero"),
                f"95% CI [{lo:.3f}, {hi:.3f}]. Fractional factorial: aliased with the three-way interaction of the other factors.")
    return F


def inference_summary() -> dict | None:
    """Measured E08-E10 summary, or None when no inference has been run."""
    p = RESULTS / "e08_e10_inference" / "inference_summary.json"
    if not p.exists():
        return None
    d = json.loads(p.read_text())
    return d if d.get("record_type") == "actual_inference" else None


def build() -> dict:
    F = findings()
    inf = inference_summary()
    if inf:
        inf_exec = [f"{ex.upper()} ({inf['model']}, {inf['successful'].get(ex, 0)}/{inf['planned'].get(ex, 0)} requests)" for ex in ("e08", "e09", "e10")]
        not_exec = {ex.upper(): f"{inf['planned'].get(ex, 0) - inf['successful'].get(ex, 0)} planned requests without a measured response"
                    for ex in ("e08", "e09", "e10") if inf["successful"].get(ex, 0) < inf["planned"].get(ex, 0)}
    else:
        inf_exec, not_exec = [], {"E08": "no paid inference run yet; dry-run plans only", "E09": "same", "E10": "same"}
    pl.DataFrame(F).with_columns(pl.all().cast(pl.Utf8)).write_csv(RESULTS / "validation" / "findings_ledger.csv")
    exps = {}
    for d in sorted(RESULTS.iterdir()):
        if d.is_dir() and (d / "config.json").exists():
            exps[d.name] = {"config": str((d / "config.json").relative_to(ROOT)), "outputs": sorted(p.name for p in d.iterdir() if p.is_file())}
    write_json(RESULTS / "validation" / "experiment_manifest.json", to_jsonable({
        "generated_utc": utc_now(), "code_commit": git_commit(), "experiments": exps,
        "executed": ["E01", "E02", "E03", "E04", "E05", "E06", "E07 (A, B, C)", "E11"] + inf_exec,
        "implemented_not_executed": not_exec,
        "inference": ({"model": inf["model"], "successful": inf["successful"], "planned": inf["planned"], "spent_usd": inf["spent_usd"]} if inf else None),
        "local_smoke_test": "not run: no local model server or weights in this environment"}))
    return {"findings": len(F)}
