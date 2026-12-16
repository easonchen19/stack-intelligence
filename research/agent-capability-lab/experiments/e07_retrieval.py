"""E07 — Tool discovery at ecosystem scale. Pre-registered in configs/e07_preregistration.yaml.

Queries are task prompts only. Relevance is known-reference relevance (incomplete judgments).
Parameters are tuned on the 100 dev tasks (environment B, recall@10) and frozen for eval.
"""
from __future__ import annotations

import json
import zlib
import time
from collections import Counter

import numpy as np
import polars as pl

from common.paths import NORMALIZED, RESULTS
from experiments.common import SEED, holm, mcnemar, paired_bootstrap, save_config, save_json, save_table
from retrieval.methods import BM25, Keyword, minmax

E = "e07_retrieval"
KS = (1, 3, 5, 10, 20, 50, 100)
METHODS = ["random", "popularity_dev", "keyword", "bm25_name", "bm25_desc", "bm25_name_desc", "bm25_name_desc_schema",
           "semantic", "hybrid", "capability_aware"]
BM25_FIELDS = {"bm25_name": ("name",), "bm25_desc": ("desc",), "bm25_name_desc": ("name", "desc"), "bm25_name_desc_schema": ("name", "desc", "schema")}
GRID_K1, GRID_B = (0.9, 1.2, 1.5, 2.0), (0.3, 0.5, 0.75, 0.9)
GRID_ALPHA, GRID_BETA = (0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8), (0.05, 0.1, 0.2, 0.3)
N_RANDOM = 10


class Corpus:
    def __init__(self, name, desc, schema, tokens, leaves, emb):
        self.n = len(name)
        self.fields = {"name": name, "desc": desc, "schema": schema}
        self.tokens = np.asarray(tokens, dtype=np.float64)
        self.leaves = [set(l or []) - {"unclassified"} for l in leaves]
        self.emb = emb
        self.bm25 = {m: BM25([" ".join(t) for t in zip(*(self.fields[f] for f in fs))]) for m, fs in BM25_FIELDS.items()}
        self.kw = Keyword([f"{a} {b}" for a, b in zip(name, desc)])
        self.leaf_docs: dict[str, np.ndarray] = {}
        for i, ls in enumerate(self.leaves):
            for l in ls:
                self.leaf_docs.setdefault(l, []).append(i)
        self.leaf_docs = {k: np.array(v) for k, v in self.leaf_docs.items()}


def tasks_frame() -> pl.DataFrame:
    t = pl.read_parquet(NORMALIZED / "atlas_tasks.parquet").select("task_id", "prompt")
    s = pl.read_csv(RESULTS / "splits" / "task_splits.csv").select("task_id", "split")
    inv = pl.read_parquet(NORMALIZED / "reference_invocations.parquet").sort("task_id", "call_order")
    refs = inv.group_by("task_id", maintain_order=True).agg(pl.col("tool_name").unique(maintain_order=True).alias("refs"), pl.col("tool_name").first().alias("first_tool"))
    en = pl.read_parquet(NORMALIZED / "atlas_exposure.parquet").group_by("task_id").agg(pl.col("tool_name").unique().alias("enabled"))
    lex = (pl.read_parquet(NORMALIZED / "task_capability_mapping.parquet").filter((pl.col("cohort") == "mcp_atlas") & (pl.col("method") == "prompt_lexical"))
           .group_by("task_id").agg(pl.col("capability_id").unique().alias("prompt_leaves")))
    return t.join(s, on="task_id").join(refs, on="task_id").join(en, on="task_id").join(lex, on="task_id", how="left").sort("task_id")


def score_all(C: Corpus, q: str, qe: np.ndarray | None, mask: np.ndarray, params: dict, pop: np.ndarray | None, pleaves: set, rng_seed: int):
    """Return {method: scores} over the corpus (masked docs get -inf) and per-method latency."""
    out, lat = {}, {}

    def fin(m, s, t0):
        s = s.astype(np.float64)
        s[~mask] = -np.inf
        out[m] = s
        lat[m] = time.perf_counter() - t0
    for m, (k1, b) in params["bm25"].items():
        t0 = time.perf_counter(); fin(m, C.bm25[m].scores(q, k1, b), t0)
    t0 = time.perf_counter(); fin("keyword", C.kw.scores(q), t0)
    if pop is not None:
        t0 = time.perf_counter(); fin("popularity_dev", pop.copy(), t0)
    if C.emb is not None and qe is not None:
        t0 = time.perf_counter(); sem = C.emb @ qe; fin("semantic", sem, t0)
        t0 = time.perf_counter()
        a = params["alpha"]
        h = a * minmax(out["bm25_name_desc_schema"].copy(), mask) + (1 - a) * minmax(sem.astype(np.float64), mask)
        fin("hybrid", h, t0)
        t0 = time.perf_counter()
        boost = np.zeros(C.n)
        for l in pleaves:
            if l in C.leaf_docs:
                boost[C.leaf_docs[l]] = 1.0
        fin("capability_aware", out["hybrid"] + params["beta"] * boost, t0)
    return out, lat


def rank_of(s: np.ndarray, d: int) -> int:
    v = s[d]
    return int(1 + (s > v).sum() + ((s == v) & (np.arange(s.size) < d)).sum())


def topk(s: np.ndarray, k: int) -> np.ndarray:
    k = min(k, int(np.isfinite(s).sum()))
    if k <= 0:
        return np.array([], dtype=np.int64)
    part = np.argpartition(-s, k - 1)[:k]
    return part[np.lexsort((part, -s[part]))]


def metrics(s: np.ndarray, groups: list[set], first_group: int | None, tokens: np.ndarray, n_cand: int) -> list[dict]:
    member = {}
    for gi, g in enumerate(groups):
        for d in g:
            member.setdefault(d, gi)
    granks = [min(rank_of(s, d) for d in g) for g in groups]
    top = topk(s, max(KS))
    rows = []
    for k in KS:
        if k > n_cand and k != KS[0] and (KS[KS.index(k) - 1] >= n_cand):
            continue  # truncated: identical to the previous K once K exceeds the candidate set
        kk = min(k, n_cand)
        tk = top[:kk]
        hitg = {member[d] for d in tk if d in member}
        seen, dcg = set(), 0.0
        for i, d in enumerate(tk):
            g = member.get(d)
            if g is not None and g not in seen:
                seen.add(g); dcg += 1 / np.log2(i + 2)
        idcg = sum(1 / np.log2(i + 2) for i in range(min(kk, len(groups))))
        rel_docs = sum(1 for d in tk if d in member)
        rows.append({"k": k, "k_effective": kk, "hit": float(bool(hitg)), "recall": len(hitg) / len(groups), "precision": rel_docs / kk,
                     "ndcg": dcg / idcg if idcg else 0.0, "complete_coverage": float(len(hitg) == len(groups)),
                     "first_step_hit": float(first_group in hitg) if first_group is not None else None,
                     "tokens": float(tokens[tk].sum()), "unjudged_share": 1 - rel_docs / kk if kk else None,
                     "mrr": 1 / min(granks), "mean_reference_rank": float(np.mean(granks))})
    return rows


def evaluate_env(env, C, T, task_groups, task_masks, params, pop, prompt_emb, split=None):
    obs = []
    for i, r in enumerate(T.iter_rows(named=True)):
        if split and r["split"] != split:
            continue
        g = task_groups(r)
        if g is None:
            continue
        groups, first = g
        mask = task_masks(r)
        n_cand = int(mask.sum())
        sc, lat = score_all(C, r["prompt"], prompt_emb[i] if prompt_emb is not None else None, mask, params, pop, set(r["prompt_leaves"] or []), SEED)
        for m, s in sc.items():
            for row in metrics(s, groups, first, C.tokens, n_cand):
                obs.append({"environment": env, "method": m, "task_id": r["task_id"], "split": r["split"], "candidates": n_cand,
                            "n_reference_groups": len(groups), "latency_ms": lat[m] * 1000, **row})
        rng = np.random.default_rng(SEED + i)
        rr = []
        for _ in range(N_RANDOM):
            s = rng.random(C.n); s[~mask] = -np.inf
            rr.append(metrics(s, groups, first, C.tokens, n_cand))
        for j, row in enumerate(rr[0]):
            avg = {key: (float(np.mean([x[j][key] for x in rr])) if isinstance(row[key], float) else row[key]) for key in row}
            obs.append({"environment": env, "method": "random", "task_id": r["task_id"], "split": r["split"], "candidates": n_cand,
                        "n_reference_groups": len(groups), "latency_ms": None, **avg})
    return obs


def atlas_setup():
    from retrieval.atlas_docs import atlas_doc_table, atlas_docs, prompt_embeddings
    D = atlas_doc_table()
    pos, A = atlas_docs(with_embeddings=True)
    C = Corpus(D["name_text"].to_list(), D["desc_text"].to_list(), D["schema_text"].to_list(), D["def_tokens"].to_list(), D["leaves"].to_list(), A)
    T = tasks_frame()
    Q = prompt_embeddings(T["task_id"].to_list(), T["prompt"].to_list())
    dev = T.filter(pl.col("split") == "dev")
    cnt = Counter(x for rs in dev["refs"].to_list() for x in rs)
    ex = Counter(x for es in dev["enabled"].to_list() for x in es)
    pop = np.array([cnt.get(n, 0) + ex.get(n, 0) / 1000 for n in D["tool_name"].to_list()], dtype=np.float64)
    return D, pos, C, T, Q, pop


def tune(C, T, pos, Q, pop) -> dict:
    dev_i = [i for i, s in enumerate(T["split"].to_list()) if s == "dev"]
    groups = lambda r: ([{pos[x]} for x in r["refs"] if x in pos], pos.get(r["first_tool"]))
    full = np.ones(C.n, dtype=bool)
    rows, best = [], {}

    def r10(method, params):
        vals = []
        for i in dev_i:
            r = T.row(i, named=True)
            sc, _ = score_all(C, r["prompt"], Q[i], full, params, pop, set(r["prompt_leaves"] or []), SEED)
            g, f = groups(r)
            vals.append(next(x["recall"] for x in metrics(sc[method], g, f, C.tokens, C.n) if x["k"] == 10))
        return float(np.mean(vals))
    base = {"bm25": {m: (1.2, 0.75) for m in BM25_FIELDS}, "alpha": 0.5, "beta": 0.1}
    for m in BM25_FIELDS:
        cand = []
        for k1 in GRID_K1:
            for b in GRID_B:
                p = {**base, "bm25": {**base["bm25"], m: (k1, b)}}
                v = r10(m, p)
                rows.append({"method": m, "k1": k1, "b": b, "dev_recall@10": v}); cand.append((v, -abs(k1 - 1.2) - abs(b - 0.75), k1, b))
        _, _, k1, b = max(cand)
        best[m] = (k1, b)
    params = {**base, "bm25": best}
    cand = []
    for a in GRID_ALPHA:
        v = r10("hybrid", {**params, "alpha": a}); rows.append({"method": "hybrid", "alpha": a, "dev_recall@10": v}); cand.append((v, -abs(a - 0.5), a))
    params["alpha"] = max(cand)[2]
    cand = []
    for bt in GRID_BETA:
        v = r10("capability_aware", {**params, "beta": bt}); rows.append({"method": "capability_aware", "beta": bt, "dev_recall@10": v}); cand.append((v, -bt, bt))
    params["beta"] = max(cand)[2]
    save_table(E, "tuning_dev.csv", pl.DataFrame(rows, infer_schema_length=None))
    return params


def run_atlas_envs() -> dict:
    D, pos, C, T, Q, pop = atlas_setup()
    params = tune(C, T, pos, Q, pop)
    save_json(E, "frozen_params.json", {"bm25": {k: list(v) for k, v in params["bm25"].items()}, "alpha": params["alpha"], "beta": params["beta"],
                                        "tuned_on": "dev split, environment B, recall@10", "frozen_before_eval": True})
    names = D["tool_name"].to_list()
    obs = []
    # environment A: per-task enabled tools; relevant = referenced tools that were enabled
    groups_A = lambda r: (lambda g: (g, pos[r["first_tool"]] if r["first_tool"] in r["enabled"] else None) if g else None)(
        [{pos[x]} for x in r["refs"] if x in r["enabled"] and x in pos])
    mask_A = lambda r: np.isin(np.arange(C.n), [pos[x] for x in r["enabled"] if x in pos])
    obs += evaluate_env("A_task_enabled", C, T, groups_A, mask_A, params, pop, Q)
    groups_B = lambda r: ([{pos[x]} for x in r["refs"] if x in pos], pos.get(r["first_tool"]))
    obs += evaluate_env("B_atlas_inventory", C, T, groups_B, lambda r: np.ones(C.n, dtype=bool), params, pop, Q)
    O = pl.DataFrame(obs, infer_schema_length=None)
    O.write_parquet(RESULTS / E / "observations_atlas.parquet")
    # full-exposure reference row for environment A
    tokmap = dict(zip(names, D["def_tokens"].to_list()))
    fe = T.select("task_id", "split", pl.col("enabled").map_elements(lambda es: float(sum(tokmap.get(x, 0) for x in es)), return_dtype=pl.Float64).alias("tokens"),
                  pl.col("enabled").list.len().alias("k_effective"))
    save_table(E, "full_exposure_A.csv", fe)
    return {"observations": O.height, "params": params}


HYP = {"H1": ("bm25_name_desc_schema", "bm25_name", "recall", 10), "H2": ("semantic", "bm25_name_desc_schema", "recall", 10),
       "H3": ("hybrid", "BEST_OF_LEX_SEM", "recall", 10), "H4": ("capability_aware", "hybrid", "recall", 10),
       "H5": ("hybrid", "bm25_name_desc_schema", "complete_coverage", 20)}


def analyze() -> dict:
    parts = [pl.read_parquet(p) for p in sorted((RESULTS / E).glob("observations_*.parquet"))]
    O = pl.concat(parts, how="diagonal_relaxed")
    save_table(E, "retrieval_observations.parquet", O)
    ev = O.filter(pl.col("split") == "eval")
    rows = []
    for (env, m, k), g in sorted(ev.group_by("environment", "method", "k"), key=lambda x: (x[0][0], x[0][1], x[0][2])):
        g = g.sort("task_id")  # deterministic resampling: fixed row order and a per-cell seed
        rec = {"environment": env, "method": m, "k": k, "tasks": g.height, "candidates_median": float(g["candidates"].median())}
        for col in ["hit", "recall", "precision", "ndcg", "complete_coverage", "first_step_hit", "mrr", "tokens", "unjudged_share", "latency_ms"]:
            v = g[col].drop_nulls().to_numpy().astype(float)
            if v.size == 0:
                continue
            rec[col] = float(v.mean())
            if col in ("recall", "complete_coverage", "ndcg", "hit"):
                rng = np.random.default_rng([SEED, zlib.crc32(f"{env}|{m}|{k}|{col}".encode())])
                idx = rng.integers(0, v.size, size=(10_000, v.size))
                lo, hi = np.percentile(v[idx].mean(axis=1), [2.5, 97.5])
                rec[f"{col}_ci95_lo"], rec[f"{col}_ci95_hi"] = float(lo), float(hi)
        rec["mean_reference_rank"] = float(g["mean_reference_rank"].mean())
        rows.append(rec)
    S = pl.DataFrame(rows, infer_schema_length=None).sort("environment", "method", "k")
    S = S.with_columns((pl.col("recall") / pl.col("tokens")).alias("definition_efficiency_recall_per_token"))
    save_table(E, "retrieval_summary.csv", S)
    # Pareto frontier of (tokens, recall) per environment across methods x K
    fr = []
    for (env,), g in S.filter(pl.col("method") != "random").group_by("environment"):
        pts = g.select("method", "k", "tokens", "recall").sort("tokens", "recall", descending=[False, True]).to_dicts()
        best = -1.0
        for p in pts:
            p["pareto_optimal"] = p["recall"] > best + 1e-12
            best = max(best, p["recall"])
            fr.append({"environment": env, **p, "efficiency": p["recall"] / p["tokens"] if p["tokens"] else None})
    save_table(E, "retrieval_token_tradeoffs.csv", pl.DataFrame(fr).sort("environment", "tokens"))
    # pre-registered hypotheses, environment B, eval split, paired by task
    B = ev.filter(pl.col("environment") == "B_atlas_inventory")

    def vec(m, metric, k):
        return B.filter((pl.col("method") == m) & (pl.col("k") == k)).sort("task_id")[metric].to_numpy().astype(float)
    res, pv = {}, {}
    for h, (a, b, metric, k) in HYP.items():
        if b == "BEST_OF_LEX_SEM":
            b = max(["bm25_name_desc_schema", "semantic"], key=lambda m: vec(m, metric, k).mean())
        va, vb = vec(a, metric, k), vec(b, metric, k)
        if va.size == 0 or va.size != vb.size:
            res[h] = {"status": "not computable"}; continue
        r = {"a": a, "b": b, "metric": f"{metric}@{k}", **paired_bootstrap(va, vb)}
        if metric == "complete_coverage":
            r["mcnemar"] = mcnemar(va > 0.5, vb > 0.5)
        from scipy.stats import wilcoxon
        try:
            r["wilcoxon_p"] = float(wilcoxon(va, vb, zero_method="zsplit").pvalue)
        except ValueError:
            r["wilcoxon_p"] = 1.0
        d = va - vb
        r["effect_size_dz"] = float(d.mean() / d.std(ddof=1)) if d.std(ddof=1) > 0 else 0.0
        r["tasks_a_better"], r["tasks_b_better"], r["ties"] = int((d > 0).sum()), int((d < 0).sum()), int((d == 0).sum())
        res[h] = r
        pv[h] = r.get("mcnemar", {}).get("p_exact", r["p_bootstrap"]) if metric == "complete_coverage" else r["p_bootstrap"]
    adj = holm(pv)
    for h in res:
        if h in adj:
            res[h]["p_holm"] = adj[h]
            res[h]["supported_at_0.05"] = bool(adj[h] < 0.05 and res[h]["diff"] > 0)
    stat = {"split": "eval (400 tasks)", "environment": "B_atlas_inventory", "hypotheses": res,
            "relevance": "known-reference (incomplete); unjudged retrieved tools are not counted as wrong in claims",
            "multiple_comparisons": "Holm across H1-H5"}
    save_json(E, "statistical_analysis.json", stat)
    return {h: (round(r.get("diff", 0), 4), r.get("ci95"), round(r.get("p_holm", 1), 4)) for h, r in res.items()}


def run_catalog_envs(split: str = "eval") -> dict:
    """Environment C over the observed external catalog (+ inserted official definitions for the
    controlled variant). Natural coverage is reported separately from retrieval quality."""
    from retrieval.atlas_docs import atlas_doc_table, catalog_doc_table, prompt_embeddings
    from retrieval.embeddings import load_catalog
    from experiments.e06_alignment import identity_mapping
    fp = json.loads((RESULTS / E / "frozen_params.json").read_text())
    params = {"bm25": {k: tuple(v) for k, v in fp["bm25"].items()}, "alpha": fp["alpha"], "beta": fp["beta"]}
    idx, V = load_catalog()
    K = catalog_doc_table()
    assert K["name_desc_fp"].to_list() == idx["name_desc_fp"].to_list(), "catalog docs must align with the embedding index"
    from retrieval.atlas_docs import atlas_docs
    pos_a, A = atlas_docs(with_embeddings=True)
    D = atlas_doc_table()
    ncat = K.height
    C = Corpus(K["name_text"].to_list() + D["name_text"].to_list(), K["desc_text"].to_list() + D["desc_text"].to_list(),
               K["schema_text"].to_list() + D["schema_text"].to_list(),
               K["def_tokens"].fill_null(0).to_list() + D["def_tokens"].to_list(), K["leaves"].to_list() + D["leaves"].to_list(),
               np.vstack([V, A]).astype(np.float32))
    cpos = {k: i for i, k in enumerate(K["name_desc_fp"].to_list())}
    M = identity_mapping()
    mapped = {r["tool_name"]: {cpos[d] for d in (r["catalog_docs"] or []) if d in cpos}
              for r in M.iter_rows(named=True) if r["mapping_class"] in ("verified_identity", "candidate_identity")}
    mclass = dict(zip(M["tool_name"].to_list(), M["mapping_class"].to_list()))
    T = tasks_frame()
    Q = prompt_embeddings(T["task_id"].to_list(), T["prompt"].to_list())
    nat_mask = np.zeros(C.n, dtype=bool); nat_mask[:ncat] = True
    all_mask = np.ones(C.n, dtype=bool)

    def g_nat(r):
        gs = [mapped[x] for x in r["refs"] if mapped.get(x)]
        if not gs:
            return None
        f = mapped.get(r["first_tool"])
        return gs, (next(iter(f)) if f else None)

    def g_ctl(r):
        gs = [({ncat + pos_a[x]} | mapped.get(x, set())) for x in r["refs"] if x in pos_a]
        return gs, ncat + pos_a[r["first_tool"]] if r["first_tool"] in pos_a else None

    _retrieval_review_sample(C, K, ncat, T, Q, params, g_nat, nat_mask, split)
    t0 = time.perf_counter()
    obs = evaluate_env("C_natural_mapped", C, T, g_nat, lambda r: nat_mask, params, None, Q, split=split)
    obs += evaluate_env("C_controlled_inserted", C, T, g_ctl, lambda r: all_mask, params, None, Q, split=split)
    secs = time.perf_counter() - t0
    # first_step_hit in C_natural uses one representative doc; recompute group-based first-step not needed for claims
    O = pl.DataFrame(obs, infer_schema_length=None)
    O.write_parquet(RESULTS / E / "observations_catalog.parquet")
    cov = T.filter(pl.col("split") == split).select("task_id", pl.col("refs").map_elements(
        lambda rs: sum(1 for x in rs if mapped.get(x)) / len(rs), return_dtype=pl.Float64).alias("share_refs_mapped"),
        pl.col("refs").map_elements(lambda rs: all(mapped.get(x) for x in rs), return_dtype=pl.Boolean).alias("all_refs_mapped"))
    save_table(E, "natural_coverage_C.csv", cov)
    idx_info = {m: {"build_seconds": C.bm25[m].build_seconds, "index_bytes": C.bm25[m].nbytes(*params["bm25"][m])} for m in BM25_FIELDS}
    save_json(E, "catalog_environment.json", {"catalog_docs": ncat, "inserted_official_docs": D.height, "split": split,
                                              "tasks_with_any_mapped_reference": int((cov["share_refs_mapped"] > 0).sum()),
                                              "tasks_all_references_mapped": int(cov["all_refs_mapped"].sum()),
                                              "mean_share_refs_mapped": float(cov["share_refs_mapped"].mean()),
                                              "mapping_classes_used": ["verified_identity", "candidate_identity"],
                                              "embedding_matrix_bytes": int(C.emb.nbytes), "bm25_indexes": idx_info, "eval_seconds": secs,
                                              "note": "C_natural_mapped recall is over mapped reference tools only; tasks with no mapped reference tool are excluded and counted in natural coverage."})
    return {"observations": O.height, "seconds": round(secs)}


def _retrieval_review_sample(C, K, ncat, T, Q, params, g_nat, mask, split, n_tasks: int = 20, per_task: int = 5) -> None:
    """100 blinded relevance judgments from environment C (natural), 5 per task for 20 seeded eval
    tasks: the hybrid top-4 plus the task's best-ranked known reference tool (or the 5th retrieved
    candidate if a reference is already in the top 4). Known references are pre-labelled; every other
    candidate is 'unjudged' and must not be counted as irrelevant. Method identity, rank and score
    live in a separate key file so reviewers stay blind to them."""
    from common.paths import REVIEW
    rng = np.random.default_rng(SEED)
    rows_t = [(i, r) for i, r in enumerate(T.iter_rows(named=True)) if r["split"] == split and g_nat(r) is not None]
    pick = [rows_t[j] for j in sorted(rng.choice(len(rows_t), size=min(n_tasks, len(rows_t)), replace=False))]
    names, descs, fps = K["tool_name"].to_list(), K["desc_text"].to_list(), K["name_desc_fp"].to_list()
    review, key = [], []
    for i, r in pick:
        groups, _ = g_nat(r)
        ref_docs = set().union(*groups)
        sc, _ = score_all(C, r["prompt"], Q[i], mask, params, None, set(r["prompt_leaves"] or []), SEED)
        h = sc["hybrid"]
        retrieved = [int(x) for x in topk(h, per_task)]
        ranked_refs = sorted(ref_docs, key=lambda d: rank_of(h, d))
        best_ref = ranked_refs[0] if ranked_refs else None
        docs = retrieved[:per_task - 1] + ([best_ref] if best_ref is not None and best_ref not in retrieved[:per_task - 1] else retrieved[per_task - 1:per_task])
        order = rng.permutation(len(docs))
        for j in order:
            d = docs[j]
            rid = f"rr_{len(review) + 1:03d}"
            review.append({"review_id": rid, "task_id": r["task_id"], "task_prompt": r["prompt"],
                           "candidate_tool_name": names[d] if d < ncat else None,
                           "candidate_description": (descs[d] or "")[:800] if d < ncat else None,
                           "proposed_label": "known_reference" if d in ref_docs else "unjudged",
                           "suitability": "", "reviewer": "", "notes": ""})
            key.append({"review_id": rid, "environment": "C_natural_mapped", "method": "hybrid", "rank": rank_of(h, d),
                        "in_retrieved_top": d in retrieved, "added_as_known_reference": d == best_ref and d not in retrieved[:per_task - 1],
                        "score": float(h[d]), "catalog_doc": d, "name_desc_fp": fps[d] if d < ncat else None})
    REVIEW.mkdir(parents=True, exist_ok=True)
    from validation.redistribution import redact_by_fingerprint
    rv, _ = redact_by_fingerprint(pl.DataFrame(review), [k["name_desc_fp"] for k in key], "candidate_description")
    rv.write_csv(REVIEW / "retrieval_review_sample.csv")
    pl.DataFrame(key).write_csv(REVIEW / "retrieval_review_key.csv")
    (REVIEW / "retrieval_review_README.txt").write_text(
        "suitability: fully_suitable | partially_suitable | incorrect_scope | incompatible_inputs_outputs | missing_permissions_or_auth | unknown\n"
        "Candidates are shown in random order without method or score. 'unjudged' means no reference judgment exists; it is not a negative label.\n"
        "retrieval_review_key.csv maps review_id to method, rank and score; keep it hidden from reviewers.\n")
