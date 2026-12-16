"""Redistribution guard for review samples and other files that quote tool text.

Some observed tool descriptions originate from sources whose terms do not allow redistribution:
Glama (collected indirectly through the MCP Research Alliance "third_party_reported" stream) and any
source whose manifest says `redistribution: not_allowed`. Identifiers (record ids, tool names,
parameter names) are kept so a reviewer can look the record up at its source; free text is withheld.

A description is withheld only when EVERY record carrying that exact name+description fingerprint is
restricted. If an openly licensed source published the identical text, the text may be shown.
"""
from __future__ import annotations

from functools import lru_cache

import polars as pl

from common.paths import MANIFESTS, NORMALIZED, REVIEW
from common.provenance import read_json

WITHHELD = ("[withheld: this text comes only from sources that do not allow redistribution "
            "(Glama, via the MCP Research Alliance third-party stream); look it up by record id]")


def _not_allowed_sources() -> set[str]:
    m = read_json(MANIFESTS / "source_manifest.json", {}) or {}
    srcs = m.get("sources", m) if isinstance(m, dict) else {}
    out = {k for k, v in srcs.items() if isinstance(v, dict) and v.get("redistribution") == "not_allowed"}
    return out | {"glama"}


def restricted_expr(not_allowed: set[str] | None = None) -> pl.Expr:
    na = sorted(not_allowed if not_allowed is not None else _not_allowed_sources())
    return pl.col("source_id").is_in(na) | ((pl.col("source_id") == "mcp_research_alliance") & (pl.col("observation_type") == "third_party_reported"))


def withheld_fingerprints(tools: pl.LazyFrame, not_allowed: set[str] | None = None) -> set[str]:
    """name_desc_fp values whose every record is restricted."""
    return set(tools.select("name_desc_fp", restricted_expr(not_allowed).alias("r")).drop_nulls("name_desc_fp")
               .group_by("name_desc_fp").agg(pl.col("r").all().alias("all_r")).filter(pl.col("all_r"))
               .collect()["name_desc_fp"].to_list())


@lru_cache(maxsize=1)
def _lookup() -> tuple[dict[str, str], frozenset[str]]:
    t = pl.scan_parquet(NORMALIZED / "tools.parquet").select("tool_record_id", "source_id", "observation_type", "name_desc_fp")
    fp_of = dict(t.select("tool_record_id", "name_desc_fp").collect().iter_rows())
    return fp_of, frozenset(withheld_fingerprints(t))


def redact_by_record(df: pl.DataFrame, pairs: list[tuple[str, str]]) -> tuple[pl.DataFrame, int]:
    """pairs: (record id column, text column). Returns the redacted frame and the cells withheld."""
    fp_of, withheld = _lookup()
    n = 0
    for id_col, text_col in pairs:
        mask = df[id_col].map_elements(lambda r: fp_of.get(r) in withheld, return_dtype=pl.Boolean).fill_null(False)
        n += int((mask & (df[text_col] != WITHHELD).fill_null(True)).sum())
        df = df.with_columns(pl.when(mask).then(pl.lit(WITHHELD)).otherwise(pl.col(text_col)).alias(text_col))
    return df, n


def redact_by_fingerprint(df: pl.DataFrame, fps: list[str | None], text_col: str) -> tuple[pl.DataFrame, int]:
    _, withheld = _lookup()
    mask = pl.Series([fp in withheld for fp in fps])
    n = int((mask & (df[text_col] != WITHHELD).fill_null(True)).sum())
    return df.with_columns(pl.when(mask).then(pl.lit(WITHHELD)).otherwise(pl.col(text_col)).alias(text_col)), n


def apply_to_review_files() -> dict:
    """Idempotently redact the review samples already on disk. Returns cells withheld per file."""
    out: dict[str, int] = {}
    eq = REVIEW / "equivalence_review_sample.csv"
    if eq.exists():
        df = pl.read_csv(eq, infer_schema_length=0)
        df, n = redact_by_record(df, [("a", "a_description"), ("b", "b_description")])
        df.write_csv(eq)
        out[eq.name] = n
    rr, key = REVIEW / "retrieval_review_sample.csv", REVIEW / "retrieval_review_key.csv"
    if rr.exists() and key.exists():
        k = pl.read_csv(key, infer_schema_length=0)
        if "name_desc_fp" not in k.columns:  # files written before the fingerprint was stored in the key
            from retrieval.atlas_docs import catalog_doc_table
            fps = catalog_doc_table()["name_desc_fp"].to_list()
            k = k.with_columns(pl.col("catalog_doc").cast(pl.Int64).map_elements(lambda d: fps[d] if d < len(fps) else None, return_dtype=pl.Utf8).alias("name_desc_fp"))
            k.write_csv(key)
        fp_by_review = dict(k.select("review_id", "name_desc_fp").iter_rows())
        df = pl.read_csv(rr, infer_schema_length=0)
        df, n = redact_by_fingerprint(df, [fp_by_review.get(r) for r in df["review_id"]], "candidate_description")
        df.write_csv(rr)
        out[rr.name] = n
    cap = REVIEW / "capability_review_sample.csv"
    if cap.exists():
        df = pl.read_csv(cap, infer_schema_length=0)
        df, n = redact_by_record(df, [("tool_record_id", "description")])
        df.write_csv(cap)
        out[cap.name] = n
    return out


def count_unredacted() -> dict:
    """Restricted-only text still present in review files (should be 0 everywhere)."""
    fp_of, withheld = _lookup()
    res = {}
    eq = REVIEW / "equivalence_review_sample.csv"
    if eq.exists():
        df = pl.read_csv(eq, infer_schema_length=0)
        res[eq.name] = sum(1 for c, t in (("a", "a_description"), ("b", "b_description"))
                           for r, txt in zip(df[c], df[t]) if fp_of.get(r) in withheld and txt != WITHHELD)
    rr, key = REVIEW / "retrieval_review_sample.csv", REVIEW / "retrieval_review_key.csv"
    if rr.exists() and key.exists():
        k = pl.read_csv(key, infer_schema_length=0)
        if "name_desc_fp" not in k.columns:
            res[rr.name] = None  # unknown until apply_to_review_files() stores fingerprints
        else:
            fpr = dict(k.select("review_id", "name_desc_fp").iter_rows())
            df = pl.read_csv(rr, infer_schema_length=0)
            res[rr.name] = sum(1 for r, txt in zip(df["review_id"], df["candidate_description"]) if fpr.get(r) in withheld and txt != WITHHELD)
    cap = REVIEW / "capability_review_sample.csv"
    if cap.exists():
        df = pl.read_csv(cap, infer_schema_length=0)
        res[cap.name] = sum(1 for r, txt in zip(df["tool_record_id"], df["description"]) if fp_of.get(r) in withheld and txt != WITHHELD)
    return res
