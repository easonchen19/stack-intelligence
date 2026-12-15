"""Apply taxonomy v1 to tool records, tasks and ATE occupational tasks (vectorized in polars)."""
from __future__ import annotations

import json

import polars as pl

from common.paths import NORMALIZED
from .taxonomy import (EVOLVED, LEAVES, PARENTS, TAXONOMY_VERSION, action_of, normalize_text, rw_class)


def capabilities_table() -> pl.DataFrame:
    rows = [{"capability_id": p, "parent_id": None, "level": 1, "label": l, "evolved_from_evidence": p in EVOLVED,
             "pattern": None, "taxonomy_version": TAXONOMY_VERSION} for p, l in PARENTS.items()]
    rows += [{"capability_id": k, "parent_id": v[0], "level": 2, "label": v[1], "evolved_from_evidence": v[0] in EVOLVED,
              "pattern": v[2], "taxonomy_version": TAXONOMY_VERSION} for k, v in LEAVES.items()]
    rows.append({"capability_id": "unclassified", "parent_id": None, "level": 1, "label": "Unclassified",
                 "evolved_from_evidence": False, "pattern": None, "taxonomy_version": TAXONOMY_VERSION})
    return pl.DataFrame(rows)


def classify_frame(df: pl.DataFrame, id_col: str, text_col: str) -> pl.DataFrame:
    """Long table: one row per (id, leaf capability) with the matched term as evidence."""
    out = []
    for leaf, (parent, _label, pat) in LEAVES.items():
        hit = df.select(id_col, pl.col(text_col).str.extract(pat, 0).alias("evidence")).filter(pl.col("evidence").is_not_null())
        if hit.height:
            out.append(hit.with_columns(pl.lit(leaf).alias("capability_id"), pl.lit(parent).alias("parent_id")))
    long = pl.concat(out) if out else pl.DataFrame(schema={id_col: pl.Utf8, "evidence": pl.Utf8, "capability_id": pl.Utf8, "parent_id": pl.Utf8})
    missing = df.select(id_col).join(long.select(id_col).unique(), on=id_col, how="anti").with_columns(
        pl.lit(None, pl.Utf8).alias("evidence"), pl.lit("unclassified").alias("capability_id"), pl.lit(None, pl.Utf8).alias("parent_id"))
    return pl.concat([long, missing.select(long.columns)]).with_columns(
        pl.lit("lexical_rules").alias("method"), pl.lit(TAXONOMY_VERSION).alias("taxonomy_version"))


def run() -> dict[str, int]:
    caps = capabilities_table()
    caps.write_parquet(NORMALIZED / "capabilities.parquet")
    tools = pl.read_parquet(NORMALIZED / "tools.parquet", columns=["tool_record_id", "tool_name", "description",
                                                                   "observation_type", "n_required", "param_names",
                                                                   "has_output_schema", "server_record_id"])
    tools = tools.with_columns(pl.struct("tool_name", "description").map_elements(
        lambda s: normalize_text(s["tool_name"], s["description"]), return_dtype=pl.Utf8).alias("text"))
    tc = classify_frame(tools, "tool_record_id", "text")
    tc.write_parquet(NORMALIZED / "tool_capabilities.parquet")
    # Attributes (action, target, read/write, inputs, output type, auth requirement).
    names = tools["tool_name"].to_list()
    acts = [action_of(n) for n in names]
    servers = pl.read_parquet(NORMALIZED / "servers.parquet", columns=["server_record_id", "requires_auth"])
    attrs = tools.select("tool_record_id", "n_required", "param_names", "has_output_schema", "server_record_id").with_columns(
        pl.Series("action", [a[0] for a in acts]), pl.Series("action_verb", [a[1] for a in acts]),
        pl.Series("target_entity", [a[2] for a in acts]),
        pl.Series("read_write", [rw_class(a[0]) for a in acts]),
        pl.when(pl.col("has_output_schema")).then(pl.lit("structured_schema")).otherwise(pl.lit("unknown")).alias("output_type"),
    ).join(servers, on="server_record_id", how="left").rename({"requires_auth": "server_requires_auth"}).with_columns(
        pl.lit(TAXONOMY_VERSION).alias("taxonomy_version"))
    attrs.drop("server_record_id").write_parquet(NORMALIZED / "tool_attributes.parquet")
    # Tasks: MCP-Atlas prompts and ATE O*NET task statements (same rules; prompt-level evidence).
    at = pl.read_parquet(NORMALIZED / "atlas_tasks.parquet", columns=["task_id", "prompt"]).with_columns(
        pl.col("prompt").map_elements(lambda p: normalize_text("", p, 2000), return_dtype=pl.Utf8).alias("text"),
        pl.lit("mcp_atlas").alias("cohort"))
    import glob
    from common.paths import RAW
    ate_path = glob.glob(str(RAW / "cohere_ate" / "*" / "data" / "tasks" / "*.parquet"))[0]
    ate = pl.read_parquet(ate_path).select(pl.col("task_id").cast(pl.Utf8), pl.col("task_text").alias("prompt"),
                                           "soc_code", "occupation_title", "software_performable")
    ate.with_columns(pl.lit("cohere_ate_onet").alias("cohort")).write_parquet(NORMALIZED / "ate_tasks.parquet")
    ate_t = ate.select("task_id", pl.col("prompt").map_elements(lambda p: normalize_text("", p, 2000), return_dtype=pl.Utf8).alias("text"),
                       pl.lit("cohere_ate_onet").alias("cohort"))
    prompt_caps = classify_frame(pl.concat([at.select("task_id", "text", "cohort"), ate_t]), "task_id", "text").with_columns(
        pl.lit("prompt_lexical").alias("method"))
    # Reference-tool capabilities for MCP-Atlas: capabilities of the definitions matched to each called tool.
    ref = pl.read_parquet(NORMALIZED / "reference_invocations.parquet", columns=["task_id", "tool_name", "server_key", "upstream_tool_name"])
    atlas_defs = NORMALIZED / "atlas_tool_definitions.parquet"
    if atlas_defs.exists():
        d = pl.read_parquet(atlas_defs, columns=["tool_name", "description"])
    else:
        d = ref.select("tool_name").unique().with_columns(pl.lit(None, pl.Utf8).alias("description"))
    d = d.with_columns(pl.struct("tool_name", "description").map_elements(
        lambda s: normalize_text(s["tool_name"], s["description"]), return_dtype=pl.Utf8).alias("text"))
    tool_caps = classify_frame(d, "tool_name", "text")
    ref_caps = ref.select("task_id", "tool_name").unique().join(tool_caps, on="tool_name").group_by("task_id", "capability_id", "parent_id").agg(
        pl.col("tool_name").unique().sort().alias("evidence_tools")).with_columns(
        pl.lit("reference_tool_capability").alias("method"), pl.lit(TAXONOMY_VERSION).alias("taxonomy_version"),
        pl.col("evidence_tools").list.join("|").alias("evidence")).drop("evidence_tools")
    mapping = pl.concat([ref_caps.with_columns(pl.lit("mcp_atlas").alias("cohort")),
                         prompt_caps.join(pl.concat([at.select("task_id", "cohort"), ate_t.select("task_id", "cohort")]), on="task_id")],
                        how="diagonal_relaxed")
    mapping.write_parquet(NORMALIZED / "task_capability_mapping.parquet")
    tool_caps.write_parquet(NORMALIZED / "atlas_tool_capabilities.parquet")
    return {"capabilities": caps.height, "tool_capability_rows": tc.height, "task_capability_rows": mapping.height}
