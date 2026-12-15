"""E06 — Supply-demand alignment: map MCP-Atlas reference tools and task requirements to the
observed external catalog.

Mapping classes (kept separate, never pooled):
  verified_identity      harness server resolved to a catalog project at L1/L2 and the same upstream
                         tool name is observed in that project;
  candidate_identity     same, but the project link is a high-confidence candidate (L3/L4/weak L2);
  server_matched_tool_absent  the project is found but this tool name is not observed there;
  server_unmatched       no catalog project for the harness server.
Functional alternatives are unvalidated hypotheses: same capability leaf AND embedding cosine above a
threshold, from a different provider. They are not substitutes until reviewed or executed.
"""
from __future__ import annotations

import math

import duckdb
import numpy as np
import polars as pl

from common.paths import NORMALIZED
from experiments.common import describe, save_config, save_json, save_table

E = "e06_alignment"
OBSERVED = ("introspected", "third_party_reported")
COS_THRESHOLDS = (0.7, 0.8, 0.9)


def _con():
    c = duckdb.connect()
    for t in ["tools", "tool_record_projects", "server_projects", "servers", "atlas_exposure", "reference_invocations",
              "atlas_tool_capabilities", "tool_capabilities", "atlas_tool_definitions", "task_capability_mapping"]:
        c.sql(f"create view {t} as select * from '{NORMALIZED / (t + '.parquet')}'")
    return c


def identity_mapping(c=None) -> pl.DataFrame:
    """One row per MCP-Atlas tool with its catalog mapping class and the catalog docs (name+description fps)."""
    c = c or _con()
    return c.sql(f"""
        with atl as (select distinct tool_name, server_key, upstream_tool_name, server_in_harness from atlas_exposure
                     union select distinct tool_name, server_key, upstream_tool_name, true from reference_invocations),
        hs as (select name server_key, server_project_id, match_class from servers where source_id='mcp_atlas'),
        cat as (select p.server_project_id, t.tool_name, t.name_desc_fp,
                       case when t.source_id='mcp_research_alliance' and t.observation_type='third_party_reported' then 'mra_glama_reported'
                            when t.source_id='mcp_research_alliance' then 'mra_probe' else t.source_id end stream
                from tools t join tool_record_projects p using(tool_record_id) where t.observation_type in {OBSERVED})
        select *, case when server_project_id is null or harness_match_class in ('unmatched','ambiguous') then 'server_unmatched'
                       when catalog_records=0 then 'server_matched_tool_absent'
                       when harness_match_class='verified' then 'verified_identity' else 'candidate_identity' end mapping_class
        from (select a.tool_name, a.server_key, a.upstream_tool_name, bool_or(a.server_in_harness) server_in_harness,
                     any_value(hs.match_class) harness_match_class, any_value(hs.server_project_id) server_project_id,
                     count(cat.name_desc_fp) catalog_records, list(distinct cat.name_desc_fp) filter (where cat.name_desc_fp is not null) catalog_docs,
                     string_agg(distinct cat.stream, '+') streams
              from atl a left join hs using(server_key)
              left join cat on cat.server_project_id=hs.server_project_id and cat.tool_name=a.upstream_tool_name
              group by a.tool_name, a.server_key, a.upstream_tool_name) order by tool_name""").pl()


def run() -> dict:
    c = _con()
    save_config(E, {"mapping_classes": ["verified_identity", "candidate_identity", "server_matched_tool_absent", "server_unmatched"],
                    "alternatives": "catalog identities sharing >=1 capability leaf with the reference tool, embedding cosine >= threshold, different provider",
                    "cosine_thresholds": list(COS_THRESHOLDS), "embedding_model": "BAAI/bge-small-en-v1.5"})
    M = identity_mapping(c)
    refs = set(c.sql("select distinct tool_name from reference_invocations").pl()["tool_name"].to_list())
    M = M.with_columns(pl.col("tool_name").is_in(list(refs)).alias("referenced"))
    save_table(E, "atlas_catalog_mapping.parquet", M)
    cls = lambda df: dict(df.group_by("mapping_class").len().iter_rows())
    ref_calls = c.sql("select tool_name, count(*) calls, count(distinct task_id) tasks from reference_invocations group by 1").pl()
    Mc = M.join(ref_calls, on="tool_name", how="left").with_columns(pl.col("calls", "tasks").fill_null(0))
    calls_by_class = dict(Mc.group_by("mapping_class").agg(pl.col("calls").sum()).iter_rows())
    # task-level: share of tasks whose every reference tool has a verified (or any) identity mapping
    inv = c.sql("select distinct task_id, tool_name from reference_invocations").pl().join(M.select("tool_name", "mapping_class"), on="tool_name")
    per_task = inv.group_by("task_id").agg((pl.col("mapping_class") == "verified_identity").all().alias("all_verified"),
                                           pl.col("mapping_class").is_in(["verified_identity", "candidate_identity"]).all().alias("all_mapped"))

    # capability-level supply and demand
    leaf_demand = c.sql("""select a.capability_id, a.parent_id, count(distinct r.task_id) demand_tasks, count(*) demand_calls, count(distinct r.tool_name) reference_tools
        from reference_invocations r join atlas_tool_capabilities a using(tool_name) group by all""").pl()
    leaf_supply = c.sql(f"""select tc.capability_id, count(distinct p.server_project_id || '|' || t.tool_name) supply_identities,
            count(distinct p.server_project_id) supply_projects, count(distinct sp.provider_id) supply_providers
        from tools t join tool_capabilities tc using(tool_record_id) join tool_record_projects p using(tool_record_id) join server_projects sp using(server_project_id)
        where t.observation_type in {OBSERVED} group by 1""").pl()
    ver_by_leaf = (M.filter(pl.col("referenced")).join(pl.read_parquet(NORMALIZED / "atlas_tool_capabilities.parquet").select("tool_name", "capability_id"), on="tool_name")
                   .group_by("capability_id").agg((pl.col("mapping_class") == "verified_identity").mean().alias("reference_tools_verified_share")))
    A = (leaf_demand.join(leaf_supply, on="capability_id", how="left").join(ver_by_leaf, on="capability_id", how="left")
         .with_columns(pl.col("supply_identities", "supply_projects", "supply_providers").fill_null(0))
         .with_columns((pl.col("supply_providers") / pl.col("demand_tasks")).alias("providers_per_demand_task")).sort("demand_tasks", descending=True))
    save_table(E, "supply_demand_alignment.csv", A)

    alts = _alternatives(c, M)
    # candidate server combinations per task: product over required leaves of distinct candidate providers
    combos = None
    if alts is not None:
        t_leaf = c.sql("select distinct r.task_id, a.capability_id from reference_invocations r join atlas_tool_capabilities a using(tool_name) where a.capability_id<>'unclassified'").pl()
        prov = A.select("capability_id", "supply_providers")
        tc = t_leaf.join(prov, on="capability_id", how="left").with_columns(pl.col("supply_providers").fill_null(0))
        combos = tc.group_by("task_id").agg(pl.col("supply_providers").min().alias("min_providers_any_leaf"),
                                            pl.col("supply_providers").clip(lower_bound=1).cast(pl.Float64).log10().sum().alias("log10_provider_combinations"),
                                            (pl.col("supply_providers") == 0).any().alias("has_leaf_without_supply"), pl.len().alias("required_leaves"))
        save_table(E, "task_supply_combinations.csv", combos)
    out = {"atlas_tools": M.height, "mapping_all_tools": cls(M), "mapping_referenced_tools": cls(M.filter(pl.col("referenced"))),
           "reference_calls_by_mapping_class": calls_by_class,
           "tasks_all_reference_tools_verified": int(per_task["all_verified"].sum()), "tasks_all_reference_tools_mapped": int(per_task["all_mapped"].sum()),
           "tasks": per_task.height,
           "capability_leaves_demanded": A.height, "leaves_with_zero_observed_supply": A.filter(pl.col("supply_identities") == 0)["capability_id"].to_list(),
           "supply_providers_per_leaf": describe(A["supply_providers"].to_list()),
           "alternatives": alts,
           "task_combinations": ({"tasks": combos.height, "tasks_with_unsupplied_leaf": int(combos["has_leaf_without_supply"].sum()),
                                  "log10_combinations": describe(combos["log10_provider_combinations"].to_list())} if combos is not None else None),
           "guard": "Benchmark-relative alignment. Supply counts are observed catalog listings, not market demand or opportunity."}
    save_json(E, "alignment_summary.json", out)
    return {k: out[k] for k in ["mapping_referenced_tools", "tasks_all_reference_tools_verified", "tasks_all_reference_tools_mapped"]}


def _alternatives(c, M: pl.DataFrame) -> dict | None:
    try:
        from retrieval.embeddings import load_catalog
        from retrieval.atlas_docs import atlas_docs
        idx, V = load_catalog()
        docs, Ad = atlas_docs(with_embeddings=True)
    except Exception as e:  # embeddings not built yet
        return {"status": f"not computed: {e}"}
    pos = {k: i for i, k in enumerate(idx["name_desc_fp"].to_list())}
    meta = c.sql(f"""select t.name_desc_fp, any_value(sp.provider_id) provider_id, list(distinct tc.capability_id) leaves
        from tools t join tool_record_projects p using(tool_record_id) join server_projects sp using(server_project_id)
        join tool_capabilities tc using(tool_record_id) where t.observation_type in {OBSERVED} group by 1""").pl()
    meta = meta.filter(pl.col("name_desc_fp").is_in(list(pos)))
    rows_pos = np.array([pos[k] for k in meta["name_desc_fp"].to_list()])
    leaves = meta["leaves"].to_list()
    provs = meta["provider_id"].to_list()
    hs_prov = dict(c.sql("select s.name, sp.provider_id from servers s join server_projects sp using(server_project_id) where s.source_id='mcp_atlas'").fetchall())
    acaps = {}
    for t, l in c.sql("select tool_name, capability_id from atlas_tool_capabilities").fetchall():
        acaps.setdefault(t, set()).add(l)
    leaf_index: dict[str, list[int]] = {}
    for i, ls in enumerate(leaves):
        for l in ls:
            if l != "unclassified":
                leaf_index.setdefault(l, []).append(i)
    res = []
    refs = M.filter(pl.col("referenced"))
    for name, server_key in refs.select("tool_name", "server_key").iter_rows():
        ls = acaps.get(name, set()) - {"unclassified"}
        cand = sorted({i for l in ls for i in leaf_index.get(l, [])})
        rec = {"tool_name": name, "leaves": "|".join(sorted(ls)), "same_leaf_candidates": len(cand)}
        if cand and name in docs:
            sims = V[rows_pos[cand]] @ Ad[docs[name]]
            own = hs_prov.get(server_key)
            other = np.array([provs[i] != own for i in cand])
            for t in COS_THRESHOLDS:
                sel = (sims >= t) & other
                rec[f"alternatives_cos_ge_{t}"] = int(sel.sum())
                rec[f"alt_providers_cos_ge_{t}"] = len({provs[cand[j]] for j in np.where(sel)[0]})
        res.append(rec)
    R = pl.DataFrame(res, infer_schema_length=None)
    save_table(E, "reference_tool_alternatives.csv", R)
    summ = {"reference_tools": R.height, "with_capability_leaf": int((R["same_leaf_candidates"] > 0).sum())}
    for t in COS_THRESHOLDS:
        col = f"alt_providers_cos_ge_{t}"
        if col in R.columns:
            v = R[col].fill_null(0)
            summ[f"cos_ge_{t}"] = {"tools_with_any_alternative": int((v > 0).sum()), "alternative_providers": describe(v.to_list())}
    summ["status"] = "unvalidated functional hypotheses (Level 2 review pending)"
    return summ
