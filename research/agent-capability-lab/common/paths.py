"""Filesystem layout. Every path the lab writes is derived from ROOT."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONFIGS = ROOT / "configs"
DATA = ROOT / "data"
RAW = DATA / "raw"
NORMALIZED = DATA / "normalized"
MANIFESTS = DATA / "manifests"
REVIEW = DATA / "review"
RESULTS = ROOT / "results"
REPORTS = ROOT / "reports"
CACHE = DATA / "cache"


def ensure_dirs() -> None:
    for p in (RAW, NORMALIZED, MANIFESTS, REVIEW, RESULTS, REPORTS, CACHE):
        p.mkdir(parents=True, exist_ok=True)
