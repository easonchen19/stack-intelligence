"""Raw -> normalized. Per-source outputs are cached in data/normalized/by_source/, so the build
is resumable; `combine()` writes the unified tables.
"""
from __future__ import annotations

import json
import time
from typing import Any

import polars as pl

from common.paths import NORMALIZED
from common.provenance import utc_now, write_json
from . import atlas as atlas_mod
from .common import (canonical_definition, count_tokens, param_names, schema_fingerprint,
                     serialized_definition, sha)
from .sources import LOADERS

BY_SOURCE = NORMALIZED / "by_source"


def unique_tool_ids(df: pl.DataFrame) -> pl.DataFrame:
    """Sources can list the same tool twice under one server (ATE does). Keep every row, but make
    the record id unique and deterministic by appending the occurrence number (first stays bare)."""
    k = pl.int_range(pl.len()).over("tool_record_id")
    return df.with_columns(pl.when(k == 0).then(pl.col("tool_record_id"))
                           .otherwise(pl.col("tool_record_id") + pl.lit("#dup") + k.cast(pl.Utf8)).alias("tool_record_id"))


def _enrich_tools(tools: list[dict[str, Any]]) -> pl.DataFrame:
    defs, descs = [], []
    for t in tools:
        schema = json.loads(t["input_schema"]) if t["input_schema"] else None
        name, desc = t["tool_name"] or "", t["description"] or ""
        has_def = t["schema_status"] in ("present",)
        t["definition_fp"] = sha(canonical_definition(name, desc, schema)) if has_def else None
        t["name_desc_fp"] = sha(json.dumps([name, desc], ensure_ascii=False))
        t["schema_fp"] = schema_fingerprint(schema)
        pn = param_names(schema)
        t["param_names"] = pn
        t["n_params"] = len(pn) if schema is not None else None
        t["n_required"] = len(schema.get("required") or []) if isinstance(schema, dict) else None
        t["desc_chars"] = len(desc)
        t["description_missing"] = not desc.strip()
        defs.append(serialized_definition(name, desc, schema) if has_def else "")
        descs.append(desc)
    def_tokens = count_tokens(defs)
    desc_tokens = count_tokens(descs)
    for t, d, k, s in zip(tools, def_tokens, desc_tokens, defs):
        t["def_tokens"] = d if s else None
        t["desc_tokens"] = k
    return pl.DataFrame(tools, infer_schema_length=None)


def build_source(source_id: str) -> dict[str, int]:
    t0 = time.time()
    servers, idents, tools = LOADERS[source_id]()
    BY_SOURCE.mkdir(parents=True, exist_ok=True)
    pl.DataFrame(servers, infer_schema_length=None).write_parquet(BY_SOURCE / f"{source_id}__servers.parquet")
    pl.DataFrame(idents, infer_schema_length=None).write_parquet(BY_SOURCE / f"{source_id}__identifiers.parquet")
    if tools:
        unique_tool_ids(_enrich_tools(tools)).write_parquet(BY_SOURCE / f"{source_id}__tools.parquet")
    stats = {"servers": len(servers), "identifiers": len(idents), "tools": len(tools), "seconds": round(time.time() - t0, 1)}
    write_json(BY_SOURCE / f"{source_id}__stats.json", {**stats, "built_at": utc_now()})
    return stats


def build_atlas() -> dict[str, int]:
    out = atlas_mod.build()
    for name, df in out.items():
        df.write_parquet(NORMALIZED / f"{name}.parquet")
    return {k: v.height for k, v in out.items()}


SERVER_COLS = ["server_record_id", "source_id", "source_revision", "native_key", "observation_type", "name",
               "registry_name", "version", "package_key", "package_version", "repository", "endpoint",
               "endpoint_host", "transport", "status", "requires_auth", "tool_count", "observed_at",
               "description", "delisted", "is_latest", "provider_id", "provider_method"]
TOOL_COLS = ["tool_record_id", "source_id", "source_revision", "server_record_id", "observation_type", "tool_name",
             "description", "input_schema", "schema_status", "schema_parse_method", "observed_at", "tdqs_grade",
             "has_output_schema", "definition_fp", "name_desc_fp", "schema_fp", "param_names", "n_params",
             "n_required", "desc_chars", "description_missing", "def_tokens", "desc_tokens"]


def combine() -> dict[str, int]:
    def cat(kind: str, cols: list[str] | None) -> pl.DataFrame:
        frames = []
        for p in sorted(BY_SOURCE.glob(f"*__{kind}.parquet")):
            df = pl.read_parquet(p)
            if cols:
                for c in cols:
                    if c not in df.columns:
                        df = df.with_columns(pl.lit(None).alias(c))
                df = df.select(cols)
            frames.append(df)
        return pl.concat(frames, how="diagonal_relaxed") if frames else pl.DataFrame()

    servers = cat("servers", SERVER_COLS)
    harness = pl.read_parquet(NORMALIZED / "atlas_harness_servers.parquet")
    hrows = []
    for h in harness.iter_rows(named=True):
        hrows.append({"server_record_id": f"mcp_atlas:{h['server_key']}", "source_id": "mcp_atlas",
                      "source_revision": h["harness_commit"], "native_key": h["server_key"],
                      "observation_type": "benchmark_harness", "name": h["server_key"],
                      "package_key": h["package_key"], "package_version": h["package_version"],
                      "repository": h["repository"], "transport": "stdio"})
    servers = pl.concat([servers, pl.DataFrame(hrows)], how="diagonal_relaxed")
    servers.write_parquet(NORMALIZED / "servers.parquet")
    idents = cat("identifiers", None)
    hid = []
    for h in harness.iter_rows(named=True):
        sid = f"mcp_atlas:{h['server_key']}"
        if h["package_key"]:
            hid.append({"server_record_id": sid, "key_type": "package", "key_value": h["package_key"], "key_version": h["package_version"]})
        if h["repository"]:
            hid.append({"server_record_id": sid, "key_type": "repository", "key_value": h["repository"], "key_version": h["git_commit"]})
    idents = pl.concat([idents, pl.DataFrame(hid)], how="diagonal_relaxed").unique()
    idents.write_parquet(NORMALIZED / "server_identifiers.parquet")
    tools = cat("tools", TOOL_COLS)
    # MCP-Atlas exposed tool names are part of the tool universe as names without definitions.
    exp = pl.read_parquet(NORMALIZED / "atlas_exposure.parquet").select("tool_name", "server_key", "upstream_tool_name").unique()
    atlas_tools = exp.select(
        (pl.lit("mcp_atlas:") + pl.col("tool_name")).alias("tool_record_id"), pl.lit("mcp_atlas").alias("source_id"),
        pl.lit(None, pl.Utf8).alias("source_revision"), (pl.lit("mcp_atlas:") + pl.col("server_key")).alias("server_record_id"),
        pl.lit("benchmark_enabled_name").alias("observation_type"), pl.col("tool_name"),
        pl.lit("not_in_public_release").alias("schema_status"))
    tools = pl.concat([tools, atlas_tools], how="diagonal_relaxed")
    tools.write_parquet(NORMALIZED / "tools.parquet")
    return {"servers": servers.height, "identifiers": idents.height, "tools": tools.height}
