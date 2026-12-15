"""Retrieval documents for MCP-Atlas tools and the external catalog, plus prompt embeddings.

Each document has three text fields: name (as exposed to the model, underscores/camelCase split),
description, and schema text (parameter names, parameter descriptions, enum values). Serialized
definition tokens (o200k_base) give the context cost of exposing the document.
"""
from __future__ import annotations

import json
import re

import numpy as np
import polars as pl

from common.paths import NORMALIZED
from normalization.common import count_tokens, serialized_definition
from retrieval.embeddings import OUT, _model, doc_text, embed_texts

_CAMEL = re.compile(r"(?<=[a-z0-9])(?=[A-Z])")


def name_text(n: str | None) -> str:
    return re.sub(r"[_\-./:]+", " ", _CAMEL.sub(" ", n or "")).lower()


def schema_text(raw: str | None) -> str:
    try:
        s = json.loads(raw) if raw else None
    except Exception:
        return ""
    parts = []

    def walk(o, depth=0):
        if depth > 3 or not isinstance(o, dict):
            return
        for k, v in (o.get("properties") or {}).items():
            parts.append(name_text(k))
            if isinstance(v, dict):
                parts.append(str(v.get("description") or "")[:300])
                parts.extend(str(e) for e in (v.get("enum") or [])[:20])
                walk(v, depth + 1)
                if isinstance(v.get("items"), dict):
                    walk(v["items"], depth + 1)
    walk(s)
    return " ".join(p for p in parts if p)


def atlas_doc_table() -> pl.DataFrame:
    d = pl.read_parquet(NORMALIZED / "atlas_tool_definitions.parquet").sort("tool_name")
    caps = pl.read_parquet(NORMALIZED / "atlas_tool_capabilities.parquet").group_by("tool_name").agg(pl.col("capability_id").unique().alias("leaves"))
    d = d.join(caps, on="tool_name", how="left")
    missing = d.filter(pl.col("def_tokens").is_null())
    if missing.height:
        toks = count_tokens([serialized_definition(n, None, None) for n in missing["tool_name"].to_list()])
        d = d.join(pl.DataFrame({"tool_name": missing["tool_name"], "tok_fill": toks}), on="tool_name", how="left").with_columns(
            pl.coalesce("def_tokens", "tok_fill").alias("def_tokens")).drop("tok_fill")
    return d.with_columns(
        pl.col("tool_name").map_elements(name_text, return_dtype=pl.Utf8).alias("name_text"),
        pl.col("description").fill_null("").alias("desc_text"),
        pl.col("input_schema").map_elements(schema_text, return_dtype=pl.Utf8).fill_null("").alias("schema_text"))


def catalog_doc_table() -> pl.DataFrame:
    """One document per unique observed name+description fingerprint (aligned with the embedding index)."""
    from retrieval.embeddings import catalog_index
    t = (pl.scan_parquet(NORMALIZED / "tools.parquet").filter(pl.col("observation_type").is_in(["introspected", "third_party_reported"]))
         .sort("tool_record_id")  # the representative record per fingerprint is the lowest record id: deterministic
         .group_by("name_desc_fp", maintain_order=True).agg(pl.col("tool_name").first(), pl.col("description").first(), pl.col("input_schema").first(),
                                       pl.col("def_tokens").first(), pl.col("tool_record_id").first().alias("rep_record"))
         .sort("name_desc_fp").collect())
    caps = (pl.scan_parquet(NORMALIZED / "tool_capabilities.parquet").join(
        pl.scan_parquet(NORMALIZED / "tools.parquet").select("tool_record_id", "name_desc_fp"), on="tool_record_id")
        .group_by("name_desc_fp").agg(pl.col("capability_id").unique().alias("leaves")).collect())
    t = t.join(caps, on="name_desc_fp", how="left")
    return t.with_columns(
        pl.col("tool_name").map_elements(name_text, return_dtype=pl.Utf8).alias("name_text"),
        pl.col("description").fill_null("").alias("desc_text"),
        pl.col("input_schema").map_elements(schema_text, return_dtype=pl.Utf8).fill_null("").alias("schema_text"))


def atlas_docs(with_embeddings: bool = True):
    d = atlas_doc_table()
    pos = {n: i for i, n in enumerate(d["tool_name"].to_list())}
    if not with_embeddings:
        return pos, None
    p = OUT / "atlas_docs.npy"
    if not p.exists():
        OUT.mkdir(parents=True, exist_ok=True)
        np.save(p, embed_texts([doc_text(n, s) for n, s in d.select("tool_name", "description").iter_rows()]).astype(np.float32))
    return pos, np.load(p)


def prompt_embeddings(task_ids: list[str], prompts: list[str]) -> np.ndarray:
    p = OUT / "atlas_prompts.npy"
    ip = OUT / "atlas_prompts_index.json"
    if p.exists() and ip.exists() and json.loads(ip.read_text()) == task_ids:
        return np.load(p)
    m = _model()
    v = np.asarray(list(m.query_embed(prompts)), dtype=np.float32)
    v /= np.linalg.norm(v, axis=1, keepdims=True) + 1e-12
    np.save(p, v)
    ip.write_text(json.dumps(task_ids))
    return v
