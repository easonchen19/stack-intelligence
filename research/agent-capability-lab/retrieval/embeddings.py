"""Local sentence embeddings (BAAI/bge-small-en-v1.5, ONNX int8 via fastembed). CPU only.

Embeds unique `name: description` texts of observed definitions, MCP-Atlas tool definitions and
MCP-Atlas prompts. Outputs float16 matrices plus an index, cached and resumable by chunk.
Model provenance is recorded alongside the vectors.
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from pathlib import Path

import numpy as np
import polars as pl

from common.paths import DATA, NORMALIZED
from common.provenance import sha256_file, utc_now, write_json

MODEL = "BAAI/bge-small-en-v1.5"
CACHE = DATA / "cache" / "models"
OUT = DATA / "cache" / "embeddings"
CHUNK = 20_000
MAX_DESC = 1000


def doc_text(name: str | None, desc: str | None) -> str:
    return f"{(name or '').replace('_', ' ')}: {(desc or '')[:MAX_DESC]}"


def _model():
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
    from fastembed import TextEmbedding
    return TextEmbedding(MODEL, cache_dir=str(CACHE), threads=os.cpu_count())


def _provenance() -> dict:
    onnx = next(CACHE.rglob("model_optimized.onnx"), None)
    return {"model": MODEL, "runtime": "fastembed ONNX (int8 quantized, Qdrant export)", "dim": 384,
            "onnx_path": str(onnx.relative_to(DATA)) if onnx else None, "onnx_sha256": sha256_file(onnx) if onnx else None,
            "text_template": "name (underscores as spaces) + ': ' + description[:1000]", "normalized": True, "created_utc": utc_now()}


def embed_texts(texts: list[str], model=None, batch: int = 128) -> np.ndarray:
    m = model or _model()
    v = np.asarray(list(m.embed(texts, batch_size=batch)), dtype=np.float32)
    v /= np.linalg.norm(v, axis=1, keepdims=True) + 1e-12
    return v


def catalog_index() -> pl.DataFrame:
    t = pl.scan_parquet(NORMALIZED / "tools.parquet").filter(pl.col("observation_type").is_in(["introspected", "third_party_reported"]))
    return (t.group_by("name_desc_fp").agg(pl.col("tool_name").first(), pl.col("description").first())
            .sort("name_desc_fp").collect())


def build_catalog() -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    idx = catalog_index()
    idx.select("name_desc_fp").write_parquet(OUT / "catalog_index.parquet")
    texts = [doc_text(n, d) for n, d in idx.select("tool_name", "description").iter_rows()]
    m = _model()
    t0 = time.time()
    for i in range(0, len(texts), CHUNK):
        p = OUT / f"catalog_{i // CHUNK:03d}.npy"
        if p.exists():
            continue
        np.save(p, embed_texts(texts[i:i + CHUNK], m).astype(np.float16))
        print(f"[embed] {min(i + CHUNK, len(texts))}/{len(texts)} {time.time() - t0:.0f}s", flush=True)
    write_json(OUT / "catalog_provenance.json", {**_provenance(), "n_texts": len(texts), "chunks": (len(texts) + CHUNK - 1) // CHUNK})
    return {"n": len(texts)}


def load_catalog() -> tuple[pl.DataFrame, np.ndarray]:
    idx = pl.read_parquet(OUT / "catalog_index.parquet")
    parts = sorted(OUT.glob("catalog_[0-9][0-9][0-9].npy"))
    return idx, np.concatenate([np.load(p) for p in parts]).astype(np.float32)


if __name__ == "__main__":
    print(build_catalog())
