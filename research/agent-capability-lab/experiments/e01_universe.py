"""E01 — The capability universe: how large and diverse is the observable MCP tool ecosystem?

Counts are reported at four levels that are never mixed: raw records, unique tool identities
(server project + tool name), unique definition fingerprints, and capability labels.
"Observed" means a tool definition captured by a live tools/list (introspected) or reported by a
third party (Glama via MRA); ATE documentation-extracted names and MCP-Atlas names are excluded.
"""
from __future__ import annotations

import json

import duckdb
import polars as pl

from common.paths import NORMALIZED
from experiments.common import describe, save_config, save_json, save_table

EXP = "e01_universe"
OBSERVED = ("introspected", "third_party_reported")
# Collection streams with distinct methodology (MRA mixes its own probe with Glama-reported rows).
STREAM = """case when source_id='mcp_research_alliance' and observation_type='third_party_reported' then 'mra_glama_reported'
                 when source_id='mcp_research_alliance' then 'mra_probe' else source_id end"""


def _con() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect()
    for t in ["servers", "tools", "tool_versions", "tool_record_projects", "server_projects", "tool_capabilities", "capabilities", "providers"]:
        c.sql(f"create view {t} as select * from '{NORMALIZED / (t + '.parquet')}'")
    c.sql(f"create view obs as select t.*, {STREAM} stream, p.server_project_id from tools t join tool_record_projects p using(tool_record_id) where observation_type in {OBSERVED}")
    return c


def _schema_completeness(c) -> pl.DataFrame:
    rows = c.sql("select stream, input_schema, has_output_schema from obs where schema_status='present'").fetchall()
    agg: dict[str, dict] = {}
    for stream, raw, has_out in rows:
        a = agg.setdefault(stream, {"stream": stream, "definitions": 0, "props": 0, "props_described": 0, "with_props": 0, "with_required": 0, "with_output_schema": 0})
        a["definitions"] += 1
        a["with_output_schema"] += bool(has_out)
        try:
            s = json.loads(raw) if raw else {}
        except Exception:
            continue
        props = s.get("properties") if isinstance(s, dict) else None
        if isinstance(props, dict) and props:
            a["with_props"] += 1
            a["props"] += len(props)
            a["props_described"] += sum(1 for v in props.values() if isinstance(v, dict) and str(v.get("description") or "").strip())
        if isinstance(s, dict) and s.get("required"):
            a["with_required"] += 1
    df = pl.DataFrame(list(agg.values()))
    return df.with_columns(
        (pl.col("props_described") / pl.col("props")).alias("param_description_rate"),
        (pl.col("with_props") / pl.col("definitions")).alias("rate_with_params"),
        (pl.col("with_required") / pl.col("definitions")).alias("rate_with_required"),
        (pl.col("with_output_schema") / pl.col("definitions")).alias("rate_with_output_schema"),
    ).sort("stream")


def run() -> dict:
    c = _con()
    save_config(EXP, {"observed_observation_types": list(OBSERVED), "identity": "server_project_id + tool_name",
                      "tokenizer": "o200k_base over compact JSON {name, description, input_schema}"})

    raw = c.sql(f"""select s.source_id, s.observation_type, count(*) server_records,
        (select count(*) from tools t where t.source_id=s.source_id) tool_records
        from servers s group by all order by 1""").pl()
    save_table(EXP, "raw_records_by_source.csv", raw)

    streams = c.sql("""select stream, count(*) tool_records, count(distinct server_record_id) server_records,
        count(distinct server_project_id) server_projects, count(distinct server_project_id || '|' || tool_name) tool_identities,
        count(distinct definition_fp) definition_fps, avg(description_missing::int) description_missing_rate,
        avg((schema_status<>'present')::int) schema_missing_rate, min(observed_at) first_observed, max(observed_at) last_observed
        from obs group by 1 order by 1""").pl()
    save_table(EXP, "observed_by_stream.csv", streams)

    totals = c.sql("""select count(*) observed_tool_records, count(distinct server_project_id || '|' || tool_name) unique_tool_identities,
        count(distinct definition_fp) unique_definition_fps, count(distinct name_desc_fp) unique_name_description_fps,
        count(distinct tool_name) unique_tool_names, count(distinct server_project_id) server_projects_with_observed_tools
        from obs""").pl().to_dicts()[0]
    servers = c.sql("""select count(*) server_records, count(distinct registry_name) registry_names,
        count(distinct package_key) packages, count(distinct endpoint) deployments_distinct_endpoints,
        count(distinct repository) repositories from servers""").pl().to_dicts()[0]
    projects = c.sql("select count(*) server_projects, count(distinct provider_id) providers from server_projects").pl().to_dicts()[0]
    prov_obs = c.sql("select count(distinct sp.provider_id) from obs join server_projects sp using(server_project_id)").fetchall()[0][0]

    # tools per server: per introspected server record (one live tools/list) and per project (union of identities)
    per_record = c.sql("select stream, server_record_id, count(distinct tool_name) n from obs where observation_type='introspected' group by all").pl()
    per_project = c.sql("select server_project_id, count(distinct tool_name) n from obs group by 1").pl()
    tools_per_server = {
        "per_introspected_server_record_by_stream": {s: describe(g["n"].to_list()) for (s,), g in per_record.group_by("stream")},
        "per_server_project_union": describe(per_project["n"].to_list()),
    }
    # token lengths per unique definition (first record per fingerprint)
    tok = c.sql("select stream, definition_fp, any_value(def_tokens) t from obs where schema_status='present' group by all").pl()
    tokens = {"per_unique_definition_all": describe(tok.unique("definition_fp")["t"].to_list()),
              "by_stream": {s: describe(g["t"].to_list()) for (s,), g in tok.group_by("stream")}}

    # capability distribution over unique tool identities (an identity takes the union of its records' labels)
    cap = c.sql("""with idl as (select distinct o.server_project_id || '|' || o.tool_name ident, tc.capability_id, tc.parent_id
            from obs o join tool_capabilities tc using(tool_record_id))
        select coalesce(cp.label, 'Unclassified') parent_label, i.parent_id, count(distinct ident) identities
        from idl i left join capabilities cp on cp.capability_id=i.parent_id group by all order by 3 desc""").pl()
    n_ident = totals["unique_tool_identities"]
    cap = cap.with_columns((pl.col("identities") / n_ident).alias("share_of_identities"))
    save_table(EXP, "capability_distribution_parents.csv", cap)
    leaves = c.sql("""select tc.capability_id, cp.label, tc.parent_id, count(distinct o.server_project_id || '|' || o.tool_name) identities
        from obs o join tool_capabilities tc using(tool_record_id) left join capabilities cp using(capability_id) group by all order by 4 desc""").pl()
    save_table(EXP, "capability_distribution_leaves.csv", leaves)
    unclassified_only = c.sql("""select count(*) from (select o.server_project_id || '|' || o.tool_name ident,
        bool_and(tc.capability_id='unclassified') u from obs o join tool_capabilities tc using(tool_record_id) group by 1) where u""").fetchall()[0][0]

    # cross-stream overlap at the project and identity level
    proj_sets = c.sql("""select streams, count(*) projects from (select server_project_id, string_agg(distinct stream, '+' order by stream) streams
        from obs group by 1) group by 1 order by 2 desc""").pl()
    save_table(EXP, "project_overlap_by_stream.csv", proj_sets)
    ident_sets = c.sql("""select streams, count(*) identities from (select server_project_id || '|' || tool_name ident, string_agg(distinct stream, '+' order by stream) streams
        from obs group by 1) group by 1 order by 2 desc""").pl()
    save_table(EXP, "identity_overlap_by_stream.csv", ident_sets)
    # coverage of the official registry by projects that have observed tools
    reg_cov = c.sql("""select count(distinct sp.server_project_id) filter (where sp.registry_name is not null) reg_projects,
        count(distinct sp.server_project_id) filter (where sp.registry_name is not null and sp.server_project_id in (select server_project_id from obs)) reg_projects_with_observed_tools
        from server_projects sp""").pl().to_dicts()[0]

    completeness = _schema_completeness(c)
    save_table(EXP, "schema_completeness_by_stream.csv", completeness)

    # galaxy: parents -> leaves -> top providers (aggregated so the page stays small)
    gal_edges = c.sql("""select tc.parent_id, tc.capability_id, sp.provider_id, count(distinct o.server_project_id || '|' || o.tool_name) w
        from obs o join tool_capabilities tc using(tool_record_id) join server_projects sp using(server_project_id)
        where tc.capability_id <> 'unclassified' group by all""").pl()
    top_prov = gal_edges.group_by("provider_id").agg(pl.col("w").sum()).sort("w", descending=True).head(60)["provider_id"].to_list()
    gal = {"parents": cap.filter(pl.col("parent_id") != "unclassified").select("parent_id", "parent_label", "identities").to_dicts(),
           "leaves": leaves.filter(pl.col("capability_id") != "unclassified").select("capability_id", "label", "parent_id", "identities").to_dicts(),
           "provider_edges": gal_edges.filter(pl.col("provider_id").is_in(top_prov)).group_by("provider_id", "capability_id").agg(pl.col("w").sum()).filter(pl.col("w") >= 3).to_dicts(),
           "note": "Top 60 providers by observed tool identities; edges with at least 3 identities."}
    save_json(EXP, "galaxy.json", gal)

    stats = {"raw_records": {"server_records": servers["server_records"], "tool_records_all_sources": c.sql("select count(*) from tools").fetchall()[0][0]},
             "observed": totals, "servers": servers, "entity_resolution": {**projects, "providers_with_observed_tools": prov_obs},
             "registry_coverage": reg_cov, "tools_per_server": tools_per_server, "definition_tokens": tokens,
             "capability": {"identities": n_ident, "identities_unclassified": unclassified_only,
                            "unclassified_rate": unclassified_only / n_ident, "taxonomy_version": c.sql("select any_value(taxonomy_version) from capabilities").fetchall()[0][0]}}
    save_json(EXP, "ecosystem_statistics.json", stats)
    return {"observed": totals, "unclassified_rate": round(unclassified_only / n_ident, 4)}
