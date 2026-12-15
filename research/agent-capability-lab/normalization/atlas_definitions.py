"""Best available definition for each of the 220 MCP-Atlas tool names.

The public release ships names only; the harness discovers definitions at runtime. Definitions
are therefore resolved from other sources, in tiers, and every row says which tier was used:

  T1 exact_version        HISTOR observed the package at exactly the harness-pinned version
  T2 nearest_version      HISTOR observation of the same package, closest version to the pin
  T3 same_package_other   AutomateLab / MRA introspection of the same package (version not pinned)
  T4 third_party_reported MRA's copy of Glama's record for the same project
  T5 name_lineage_candidate  same tool name on a catalog server whose name contains the harness
                          server key (UNVERIFIED lineage; used only in a labelled sensitivity run)
  T6 name_only            no definition found
"""
from __future__ import annotations

import polars as pl
from packaging.version import InvalidVersion, Version

from common.paths import NORMALIZED

TIERS = ["exact_version", "nearest_version", "same_package_other", "third_party_reported",
         "name_lineage_candidate", "name_only"]


def _v(s: str | None):
    try:
        return Version(s) if s else None
    except InvalidVersion:
        return None


def _distance(pinned: str | None, versions: str | None) -> float:
    p = _v(pinned)
    vs = [_v(x) for x in (versions or "").split(",")]
    vs = [x for x in vs if x is not None]
    if not p or not vs:
        return 1e9
    def key(v):
        r = v.release + (0,) * (4 - len(v.release))
        return r[0] * 1e9 + r[1] * 1e6 + r[2] * 1e3 + (r[3] if len(r) > 3 else 0)
    return min(abs(key(v) - key(p)) for v in vs)


def build() -> pl.DataFrame:
    exp = pl.read_parquet(NORMALIZED / "atlas_exposure.parquet").select("tool_name", "server_key", "upstream_tool_name",
                                                                        "server_in_harness").unique()
    harness = pl.read_parquet(NORMALIZED / "atlas_harness_servers.parquet").select("server_key", "package_key", "package_version")
    servers = pl.read_parquet(NORMALIZED / "servers.parquet", columns=["server_record_id", "source_id", "server_project_id",
                                                                      "package_version", "name", "registry_name", "package_key"])
    proj = servers.filter(pl.col("source_id") == "mcp_atlas").select(
        pl.col("server_record_id").str.replace("^mcp_atlas:", "").alias("server_key"), "server_project_id")
    tools = pl.read_parquet(NORMALIZED / "tools.parquet", columns=[
        "tool_record_id", "source_id", "server_record_id", "observation_type", "tool_name", "description", "input_schema",
        "schema_status", "definition_fp", "def_tokens", "desc_tokens", "observed_at"]).filter(
        pl.col("source_id").is_in(["histor_api", "automatelab_bd2ded9d", "mcp_research_alliance", "neuronto_ard"]) &
        (pl.col("schema_status") == "present"))
    tools = tools.join(servers.select("server_record_id", "server_project_id", pl.col("package_version").alias("observed_versions"),
                                      pl.col("name").alias("server_name"), "registry_name", "package_key"),
                       on="server_record_id", how="left")
    exp = exp.join(harness, on="server_key", how="left").join(proj, on="server_key", how="left")
    rows = []
    t_by_proj = {k[0]: g for k, g in tools.filter(pl.col("server_project_id").is_not_null()).group_by("server_project_id")}
    observed = tools.filter(pl.col("observation_type") == "introspected")
    for e in exp.iter_rows(named=True):
        cands = t_by_proj.get(e["server_project_id"])
        chosen, tier = None, "name_only"
        if cands is not None:
            c = cands.filter(pl.col("tool_name") == e["upstream_tool_name"])
            if c.height == 0:
                c = cands.filter(pl.col("tool_name").str.to_lowercase().str.replace_all("-", "_") ==
                                 e["upstream_tool_name"].lower().replace("-", "_"))
            h = c.filter(pl.col("source_id") == "histor_api")
            if h.height:
                h = h.with_columns(pl.col("observed_versions").map_elements(
                    lambda v: _distance(e["package_version"], v), return_dtype=pl.Float64).alias("dist")).sort("dist", "observed_at")
                chosen = h.row(0, named=True)
                tier = "exact_version" if chosen["dist"] == 0 else "nearest_version"
            elif c.filter(pl.col("observation_type") == "introspected").height:
                chosen = c.filter(pl.col("observation_type") == "introspected").sort("source_id", "observed_at").row(0, named=True)
                tier = "same_package_other"
            elif c.height:
                chosen = c.sort("observed_at").row(0, named=True)
                tier = "third_party_reported"
        if chosen is None:
            key = e["server_key"].split("-")[0].lower()
            lin = observed.filter((pl.col("tool_name") == e["upstream_tool_name"]) & (
                pl.col("server_name").str.to_lowercase().str.contains(key, literal=True) |
                pl.col("registry_name").str.to_lowercase().str.contains(key, literal=True) |
                pl.col("package_key").str.to_lowercase().str.contains(key, literal=True)))
            if lin.height:
                top = lin.group_by("definition_fp").agg(pl.len().alias("n"), pl.col("tool_record_id").first()).sort("n", descending=True).row(0, named=True)
                chosen = lin.filter(pl.col("tool_record_id") == top["tool_record_id"]).row(0, named=True)
                tier = "name_lineage_candidate"
        rows.append({
            "tool_name": e["tool_name"], "server_key": e["server_key"], "upstream_tool_name": e["upstream_tool_name"],
            "server_in_harness": e["server_in_harness"], "pinned_package": e["package_key"],
            "pinned_version": e["package_version"], "definition_tier": tier, "tier_rank": TIERS.index(tier) + 1,
            "definition_source": chosen["source_id"] if chosen else None,
            "definition_tool_record_id": chosen["tool_record_id"] if chosen else None,
            "observed_versions": chosen.get("observed_versions") if chosen else None,
            "description": chosen["description"] if chosen else None,
            "input_schema": chosen["input_schema"] if chosen else None,
            "definition_fp": chosen["definition_fp"] if chosen else None,
            "def_tokens": chosen["def_tokens"] if chosen else None,
        })
    out = pl.DataFrame(rows).sort("tool_name")
    out.write_parquet(NORMALIZED / "atlas_tool_definitions.parquet")
    return out
