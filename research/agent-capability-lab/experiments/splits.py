"""Reproducible 100 dev / 400 held-out task split for MCP-Atlas.

Related tasks are grouped into families before splitting (TF-IDF cosine of prompts >= 0.6, or an
identical reference tool sequence), so near-duplicates never straddle dev and eval. Families are
allocated to dev by stratum (primary reference capability x complexity class) with a fixed seed.
"""
from __future__ import annotations

from collections import Counter, defaultdict

import numpy as np
import polars as pl
from sklearn.feature_extraction.text import TfidfVectorizer

from common.paths import NORMALIZED, RESULTS
from experiments.common import SEED, save_config, save_json, save_table

E = "splits"
DEV_N = 100
SIM = 0.6


def run() -> dict:
    tasks = pl.read_parquet(NORMALIZED / "atlas_tasks.parquet").select("task_id", "prompt").sort("task_id")
    ta = pl.read_csv(RESULTS / "e03_task_anatomy" / "task_analysis.csv").select("task_id", "complexity_class", "ref_capability_parents", "reference_tool_sequence")
    t = tasks.join(ta, on="task_id")
    ids, prompts = t["task_id"].to_list(), t["prompt"].to_list()
    X = TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True, stop_words="english").fit_transform(prompts)
    S = (X @ X.T).toarray()
    np.fill_diagonal(S, 0)
    parent = list(range(len(ids)))

    def f(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    pairs_sim = list(zip(*np.where(np.triu(S) >= SIM)))
    seq_groups = defaultdict(list)
    for i, s in enumerate(t["reference_tool_sequence"].to_list()):
        seq_groups[s].append(i)
    for a, b in pairs_sim:
        parent[f(a)] = f(b)
    for g in seq_groups.values():
        for x in g[1:]:
            parent[f(x)] = f(g[0])
    fam = [f(i) for i in range(len(ids))]
    fam_id = {r: f"fam{k:03d}" for k, r in enumerate(sorted(set(fam), key=lambda r: ids[r]))}
    primary = [Counter(p.split("|")).most_common(1)[0][0] if p else "none" for p in t["ref_capability_parents"].to_list()]
    t = t.with_columns(pl.Series("family_id", [fam_id[r] for r in fam]), pl.Series("primary_parent", primary))
    t = t.with_columns((pl.col("primary_parent") + "/" + pl.col("complexity_class")).alias("stratum"))
    fams = t.group_by("family_id").agg(pl.len().alias("size"), pl.col("stratum").first()).sort("family_id")
    rng = np.random.default_rng(SEED)
    order = rng.permutation(fams.height)
    strat_n = Counter(t["stratum"].to_list())
    quota = {s: DEV_N * n / t.height for s, n in strat_n.items()}
    q_int = {s: int(np.floor(v)) for s, v in quota.items()}
    for s in sorted(quota, key=lambda s: quota[s] - q_int[s], reverse=True)[:DEV_N - sum(q_int.values())]:
        q_int[s] += 1
    dev, got = set(), Counter()
    rows = fams.to_dicts()
    for i in order:  # first pass: fill strata quotas with whole families
        r = rows[i]
        if got[r["stratum"]] + r["size"] <= q_int[r["stratum"]]:
            dev.add(r["family_id"]); got[r["stratum"]] += r["size"]
    total = sum(got.values())
    for i in order:  # top up to exactly DEV_N with singleton families
        if total >= DEV_N:
            break
        r = rows[i]
        if r["family_id"] not in dev and r["size"] == 1:
            dev.add(r["family_id"]); total += 1
    t = t.with_columns(pl.when(pl.col("family_id").is_in(list(dev))).then(pl.lit("dev")).otherwise(pl.lit("eval")).alias("split"))
    save_config(E, {"dev_n": DEV_N, "family_rule": f"TF-IDF(1-2gram) cosine >= {SIM} or identical reference tool sequence",
                    "strata": "primary reference capability parent x complexity class", "frozen_before_eval": True})
    out = t.select("task_id", "family_id", "stratum", "split")
    save_table(E, "task_splits.csv", out)
    fs = Counter(fam_id[r] for r in fam)
    summ = {"tasks": t.height, "dev": int((out["split"] == "dev").sum()), "eval": int((out["split"] == "eval").sum()),
            "families": len(fs), "multi_task_families": sum(1 for v in fs.values() if v > 1), "tasks_in_multi_task_families": sum(v for v in fs.values() if v > 1),
            "near_duplicate_pairs_cosine_ge_0.6": len(pairs_sim), "max_prompt_cosine": float(S.max()),
            "strata": len(strat_n)}
    save_json(E, "split_summary.json", summ)
    return summ
