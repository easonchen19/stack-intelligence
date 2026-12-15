"""Generate data_dictionary.md from the live parquet schemas plus curated table descriptions."""
from __future__ import annotations

import polars as pl

from common.paths import NORMALIZED, ROOT

TABLES = {
    "servers": "One row per server observation per source (registry version, package snapshot, endpoint probe, or reported listing). Never merged across sources; `observation_type` says what kind of evidence it is.",
    "server_identifiers": "Exact identity keys extracted per server record (registry_name, package, repository, endpoint) used by entity resolution.",
    "server_projects": "Entity-resolved server projects: union of records linked by exact keys (levels 1-4). Ambiguous keys never link.",
    "providers": "Publisher/provider identities, derived in order: registry namespace, repository owner, io.github namespace, npm scope, declared publisher, endpoint domain.",
    "cross_source_matches": "Every server-level and definition-level (L5 fingerprint) match with method, score, evidence, confidence and review status (verified / high_confidence_candidate / ambiguous / unmatched).",
    "ambiguous_identity_keys": "Identity keys that would join records naming different registry names or packages (forks, monorepos, generic packages); excluded from linking.",
    "tools": "One row per observed tool definition per source. `observation_type`: introspected (live tools/list), third_party_reported (Glama-reported via MRA), documentation_extracted (ATE), benchmark_enabled_name (MCP-Atlas names).",
    "tool_versions": "Distinct definition versions per (server project, tool name), with first/last observation and source list.",
    "tool_record_projects": "Tool record to server project link.",
    "capabilities": "Taxonomy nodes (parents and leaves) with version and the lexical rule used.",
    "tool_capabilities": "Multi-label tool-to-capability assignments with matched terms as evidence; `unclassified` when no rule fires.",
    "tool_attributes": "Per-tool capability attributes: action, target entity, read/write class, output type, auth requirement.",
    "tasks": "Demand-side tasks across cohorts. MCP-Atlas = benchmark reference trajectories; ATE = O*NET occupational statements with inferred tool matching (not telemetry).",
    "task_capability_mapping": "Task-to-capability links: from reference tools (Atlas) or prompt lexical rules (Atlas and ATE).",
    "atlas_tasks": "MCP-Atlas task-level counts (enabled tools, reference calls, servers, claims).",
    "atlas_exposure": "Each tool enabled for each Atlas task (the exposure set), with server and harness membership.",
    "reference_invocations": "Each reference tool call in Atlas trajectories, in order, with argument and output sizes (arguments kept as JSON, never executed).",
    "atlas_dependencies": "Inferred value-flow edges: a later call's argument contains a value first seen in an earlier call's output. Chronology plus value reuse, not proven causality.",
    "atlas_claims": "Ground-truth final-answer claims per Atlas task.",
    "atlas_harness_servers": "The 36 servers in the official MCP-Atlas harness template, with pinned package versions or git commits.",
    "atlas_tool_definitions": "Best available definition per Atlas tool, by tier: exact_version, nearest_version, same_package_other, third_party_reported, name_lineage_candidate, name_only.",
    "atlas_tool_capabilities": "Capability labels of the 220 Atlas tools.",
    "ate_tasks": "Cohere ATE O*NET task statements (used only as a separate comparison cohort).",
}


def build() -> str:
    lines = ["# Data dictionary", "", "Generated from the parquet files in `data/normalized/`. Row counts are as built; see `source_manifest.json` for source revisions.", ""]
    for name, desc in TABLES.items():
        p = NORMALIZED / f"{name}.parquet"
        if not p.exists():
            continue
        n = pl.scan_parquet(p).select(pl.len()).collect().item()
        lines += [f"## {name}.parquet ({n:,} rows)", "", desc, "", "| column | type |", "|---|---|"]
        lines += [f"| `{k}` | {v} |" for k, v in pl.read_parquet_schema(p).items()]
        lines.append("")
    out = ROOT / "data" / "manifests" / "data_dictionary.md"
    out.write_text("\n".join(lines))
    return str(out.relative_to(ROOT))
