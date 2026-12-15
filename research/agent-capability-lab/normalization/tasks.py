"""tasks.parquet: one row per task across demand cohorts, with cohort kept explicit.

- mcp_atlas: 500 benchmark tasks with reference trajectories (known solutions, not the only ones).
- cohere_ate_onet: O*NET occupational task statements; ATE's tool matches are inferred, not
  execution telemetry, so they are never pooled with Atlas reference behaviour.
"""
from __future__ import annotations

import polars as pl

from common.paths import NORMALIZED

ATLAS_EVIDENCE = "benchmark_reference_trajectory"
ATE_EVIDENCE = "occupational_task_statement_inferred_matching"


def build() -> dict:
    a = pl.read_parquet(NORMALIZED / "atlas_tasks.parquet")
    e = pl.read_parquet(NORMALIZED / "ate_tasks.parquet")
    atlas = a.select(
        "task_id", "cohort", "prompt", "prompt_sha256",
        pl.lit(ATLAS_EVIDENCE).alias("evidence_type"),
        pl.lit(None, pl.Utf8).alias("soc_code"), pl.lit(None, pl.Utf8).alias("occupation_title"),
        pl.lit(None, pl.Boolean).alias("software_performable"),
        "n_enabled_tools", "n_reference_calls", "n_unique_reference_tools", "n_reference_servers",
    )
    ate = e.select(
        pl.col("task_id").cast(pl.Utf8), "cohort", "prompt",
        pl.col("prompt").map_elements(lambda t: __import__("hashlib").sha256((t or "").encode()).hexdigest(), return_dtype=pl.Utf8).alias("prompt_sha256"),
        pl.lit(ATE_EVIDENCE).alias("evidence_type"),
        "soc_code", "occupation_title", pl.col("software_performable").cast(pl.Boolean, strict=False),
        pl.lit(None, pl.Int64).alias("n_enabled_tools"), pl.lit(None, pl.Int64).alias("n_reference_calls"),
        pl.lit(None, pl.Int64).alias("n_unique_reference_tools"), pl.lit(None, pl.Int64).alias("n_reference_servers"),
    )
    out = pl.concat([atlas.with_columns(pl.col(c).cast(pl.Int64) for c in ["n_enabled_tools", "n_reference_calls", "n_unique_reference_tools", "n_reference_servers"]), ate], how="vertical_relaxed")
    assert out.select(pl.struct("cohort", "task_id").n_unique()).item() == out.height, "task ids must be unique within cohort"
    out.write_parquet(NORMALIZED / "tasks.parquet")
    return {"tasks": out.height, **{c: n for c, n in out.group_by("cohort").len().iter_rows()}}
