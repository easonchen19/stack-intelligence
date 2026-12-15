"""Shared helpers for experiments: result writing, descriptive statistics, bootstrap intervals."""
from __future__ import annotations

import json
import math
import platform
import subprocess
import sys
from pathlib import Path

import numpy as np
import polars as pl

from common.paths import RESULTS, ROOT
from common.provenance import utc_now, write_json

SEED = 20261215
PCTS = (5, 10, 25, 50, 75, 90, 95, 99)


def out_dir(exp: str) -> Path:
    d = RESULTS / exp
    d.mkdir(parents=True, exist_ok=True)
    return d


def git_commit() -> str | None:
    try:
        return subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True, timeout=10).stdout.strip() or None
    except Exception:
        return None


def save_config(exp: str, config: dict) -> None:
    manifest = {"experiment": exp, "run_at_utc": utc_now(), "code_commit": git_commit(),
                "python": sys.version.split()[0], "platform": platform.platform(), "seed": SEED, **config}
    write_json(out_dir(exp) / "config.json", to_jsonable(manifest))


def save_table(exp: str, name: str, df: pl.DataFrame) -> str:
    p = out_dir(exp) / name
    if name.endswith(".csv"):
        df.write_csv(p)
    else:
        df.write_parquet(p)
    return str(p.relative_to(ROOT))


def save_json(exp: str, name: str, obj: dict) -> str:
    p = out_dir(exp) / name
    write_json(p, to_jsonable(obj))
    return str(p.relative_to(ROOT))


def describe(values, name: str = "") -> dict:
    a = np.asarray([v for v in values if v is not None and not (isinstance(v, float) and math.isnan(v))], dtype=float)
    d = {"n": int(a.size)}
    if a.size == 0:
        return d
    d.update({"mean": float(a.mean()), "median": float(np.median(a)), "std": float(a.std(ddof=1)) if a.size > 1 else 0.0,
              "min": float(a.min()), "max": float(a.max())})
    d.update({f"p{p}": float(np.percentile(a, p)) for p in PCTS})
    return d


def wilson(k: int, n: int, z: float = 1.959964) -> tuple[float | None, float | None]:
    if n == 0:
        return (None, None)
    p = k / n
    den = 1 + z * z / n
    c = (p + z * z / (2 * n)) / den
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return (max(0.0, c - h), min(1.0, c + h))


def bootstrap_mean_ci(x, n_boot: int = 10_000, seed: int = SEED) -> tuple[float, float]:
    a = np.asarray(x, dtype=float)
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, a.size, size=(n_boot, a.size))
    m = a[idx].mean(axis=1)
    return float(np.percentile(m, 2.5)), float(np.percentile(m, 97.5))


def paired_bootstrap(a, b, n_boot: int = 10_000, seed: int = SEED) -> dict:
    """Task-level paired bootstrap of mean(a - b); returns diff, 95% CI and two-sided p."""
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    d = a - b
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, d.size, size=(n_boot, d.size))
    m = d[idx].mean(axis=1)
    lo, hi = np.percentile(m, [2.5, 97.5])
    p = min(1.0, 2 * min((m <= 0).mean(), (m >= 0).mean()))
    return {"n_tasks": int(d.size), "mean_a": float(a.mean()), "mean_b": float(b.mean()), "diff": float(d.mean()),
            "ci95": [float(lo), float(hi)], "p_bootstrap": float(p), "n_boot": n_boot,
            "relative_change": (float(d.mean() / b.mean()) if b.mean() else None)}


def mcnemar(a, b) -> dict:
    """Exact McNemar test on paired binary outcomes."""
    from scipy.stats import binomtest
    a, b = np.asarray(a, dtype=bool), np.asarray(b, dtype=bool)
    n10, n01 = int((a & ~b).sum()), int((~a & b).sum())
    p = binomtest(n10, n10 + n01, 0.5).pvalue if n10 + n01 else 1.0
    return {"a_only": n10, "b_only": n01, "p_exact": float(p)}


def holm(pvals: dict[str, float]) -> dict[str, float]:
    items = sorted(pvals.items(), key=lambda kv: kv[1])
    m, out, run = len(items), {}, 0.0
    for i, (k, p) in enumerate(items):
        run = max(run, min(1.0, (m - i) * p))
        out[k] = run
    return out


def gini(x) -> float:
    a = np.sort(np.asarray(x, dtype=float))
    if a.sum() == 0:
        return 0.0
    n = a.size
    return float((2 * np.arange(1, n + 1) - n - 1).dot(a) / (n * a.sum()))


def entropy(x) -> tuple[float, float]:
    a = np.asarray([v for v in x if v > 0], dtype=float)
    p = a / a.sum()
    h = float(-(p * np.log2(p)).sum())
    n = len(list(x))
    return h, (h / math.log2(n) if n > 1 else 0.0)


def to_jsonable(o):
    if isinstance(o, dict):
        return {k: to_jsonable(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [to_jsonable(v) for v in o]
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return float(o)
    return o


def dump(obj) -> str:
    return json.dumps(to_jsonable(obj), indent=1)
