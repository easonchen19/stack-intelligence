"""E02 — The redundancy problem: how much apparent abundance is duplication or overlap?

Three concepts are kept apart:
  1. duplicate observations of the same tool (same server project + tool name, seen again);
  2. identical definitions belonging to different tools/projects (same definition fingerprint);
  3. functionally similar candidates (same normalized name, similar description/schema, or close
     embeddings). Similarity is a hypothesis, never proof of interchangeability.
Removable-token figures are hypothetical, under explicitly stated rules.
"""
from __future__ import annotations

import hashlib
import re

import duckdb
import numpy as np
import polars as pl

from common.paths import NORMALIZED, REVIEW
from experiments.common import SEED, describe, save_config, save_json, save_table

EXP = "e02_redundancy"
OBSERVED = ("introspected", "third_party_reported")
MAX_BLOCK = 80          # members per name block compared pairwise (deterministic hash sample above this)
THRESHOLDS = (0.8, 0.9, 0.95)
_TOK = re.compile(r"[a-z0-9]+")
STOP = set("the a an of to for and or in on with by from is are be this that it as at your you its can will".split())


def norm_name(n: str) -> str:
    n = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", n or "").lower()
    return re.sub(r"[^a-z0-9]+", "_", n).strip("_")


def toks(s: str | None) -> frozenset:
    return frozenset(t for t in _TOK.findall((s or "").lower()) if t not in STOP)


def jacc(a: frozenset, b: frozenset) -> float | None:
    if not a and not b:
        return None
    return len(a & b) / len(a | b)


def _h(*parts) -> int:
    return int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:12], 16)


def identities(c) -> pl.DataFrame:
    """One definition per unique tool identity: the most recent observation."""
    return c.sql(f"""select * from (select t.tool_record_id, t.tool_name, t.description, t.param_names, t.definition_fp, t.name_desc_fp,
            t.def_tokens, t.schema_status, t.source_id, t.observation_type, p.server_project_id, sp.provider_id,
            row_number() over (partition by p.server_project_id, t.tool_name order by t.observed_at desc nulls last, t.tool_record_id) rn
        from tools t join tool_record_projects p using(tool_record_id) join server_projects sp using(server_project_id)
        where t.observation_type in {OBSERVED}) where rn=1""").pl().drop("rn")


def run() -> dict:
    c = duckdb.connect()
    for t in ["tools", "tool_record_projects", "server_projects"]:
        c.sql(f"create view {t} as select * from '{NORMALIZED / (t + '.parquet')}'")
    save_config(EXP, {"max_block": MAX_BLOCK, "thresholds": list(THRESHOLDS), "similarity": "token Jaccard (stopwords removed) on description; Jaccard on parameter names; cosine on bge-small embeddings when available",
                      "identity": "server_project_id + tool_name; latest observation represents the identity"})

    # Concept 1: repeated observations of the same identity
    obs = c.sql(f"""select p.server_project_id || '|' || t.tool_name ident, count(*) n, count(distinct t.definition_fp) n_fp,
            count(distinct case when t.source_id='mcp_research_alliance' and t.observation_type='third_party_reported' then 'glama' else t.source_id end) n_streams
        from tools t join tool_record_projects p using(tool_record_id) where t.observation_type in {OBSERVED} group by 1""").pl()
    concept1 = {"tool_records": int(obs["n"].sum()), "identities": obs.height,
                "identities_observed_more_than_once": int((obs["n"] > 1).sum()),
                "repeat_observation_records": int((obs["n"] - 1).sum()),
                "identities_with_definition_change_across_observations": int((obs["n_fp"] > 1).sum()),
                "identities_seen_by_2plus_streams": int((obs["n_streams"] > 1).sum())}

    ids = identities(c)
    n_ids, tok_total = ids.height, int(ids["def_tokens"].sum())

    # Concept 2: identical definitions across identities
    # Identities without a fingerprint (no usable schema) are not "identical definitions": they are
    # excluded here and counted separately. Token counts for one fingerprint can differ by a few tokens
    # between records (serialization detail), so the minimum is used: deterministic and conservative.
    n_nofp = int(ids["definition_fp"].null_count())
    fp = (ids.filter(pl.col("definition_fp").is_not_null()).sort("tool_record_id")
          .group_by("definition_fp", maintain_order=True).agg(pl.len().alias("n_identities"), pl.col("server_project_id").n_unique().alias("n_projects"),
                                                             pl.col("provider_id").n_unique().alias("n_providers"), pl.col("tool_name").first(),
                                                             pl.col("def_tokens").min()))
    dup = fp.filter(pl.col("n_identities") > 1).sort(["n_identities", "definition_fp"], descending=[True, False])
    save_table(EXP, "tool_duplication.csv", dup.select("definition_fp", "tool_name", "n_identities", "n_projects", "n_providers", "def_tokens"))
    dup_ids = int(dup["n_identities"].sum())
    removable_h1 = int(((dup["n_identities"] - 1) * dup["def_tokens"]).sum())
    top = dup.head(max(1, dup.height // 100))
    concept2 = {"identities": n_ids, "identities_without_fingerprint": n_nofp, "unique_definition_fps": fp.height,
                "fps_shared_by_2plus_identities": dup.height, "identities_in_shared_fps": dup_ids, "share_identities_in_shared_fps": dup_ids / (n_ids - n_nofp),
                "fps_shared_across_2plus_providers": int((dup["n_providers"] > 1).sum()),
                "identities_in_cross_provider_fps": int(dup.filter(pl.col("n_providers") > 1)["n_identities"].sum()),
                "concentration_top1pct_fps_share_of_duplicate_identities": float(top["n_identities"].sum() / dup_ids) if dup_ids else None,
                "largest_fp_group": dup.head(5).select("tool_name", "n_identities", "n_providers").to_dicts()}

    # Concept 3: same normalized name, different definition fingerprints (lexical + optional embeddings)
    ids = ids.with_columns(pl.col("tool_name").map_elements(norm_name, return_dtype=pl.Utf8).alias("norm_name"))
    blocks = ids.group_by("norm_name").agg(pl.len().alias("n"), pl.col("definition_fp").n_unique().alias("nfp")).filter((pl.col("n") > 1) & (pl.col("nfp") > 1))
    members = ids.join(blocks.select("norm_name"), on="norm_name").select("norm_name", "tool_record_id", "definition_fp", "name_desc_fp", "description",
                                                                         "param_names", "provider_id", "server_project_id", "def_tokens")
    pairs = []
    sampled_blocks = 0
    for (name,), g in members.group_by("norm_name"):
        rows = g.to_dicts()
        if len(rows) > MAX_BLOCK:
            sampled_blocks += 1
            rows = sorted(rows, key=lambda r: _h(SEED, r["tool_record_id"]))[:MAX_BLOCK]
        dt = [toks(r["description"]) for r in rows]
        pt = [frozenset(r["param_names"] or []) for r in rows]
        for i in range(len(rows)):
            for j in range(i + 1, len(rows)):
                a, b = rows[i], rows[j]
                if a["definition_fp"] == b["definition_fp"] or a["server_project_id"] == b["server_project_id"]:
                    continue
                pairs.append((name, a["tool_record_id"], b["tool_record_id"], a["name_desc_fp"], b["name_desc_fp"],
                              jacc(dt[i], dt[j]), jacc(pt[i], pt[j]), a["provider_id"] == b["provider_id"],
                              a["def_tokens"], b["def_tokens"]))
    P = pl.DataFrame(pairs, schema=["norm_name", "a", "b", "a_ndfp", "b_ndfp", "desc_jaccard", "param_jaccard", "same_provider", "a_tokens", "b_tokens"], orient="row")
    P = _add_embedding_cosine(P)
    save_table(EXP, "similarity_candidates.parquet", P)

    bands = (P.with_columns(pl.col("desc_jaccard").cut([0.3, 0.6, 0.8, 0.9], left_closed=True).alias("band"))
             .group_by("band", "same_provider").agg(pl.len().alias("pairs"), pl.col("param_jaccard").median().alias("median_param_jaccard"),
                                                    pl.col("cosine").median().alias("median_cosine")).sort("band", "same_provider"))
    save_table(EXP, "similarity_bands.csv", bands.with_columns(pl.col("band").cast(pl.Utf8)))

    # Hypothetical removable tokens: H1 identical fingerprints; H2 also merge same-name pairs at threshold t
    hyp = {"H1_identical_definitions": {"rule": "Keep one copy of each identical definition (same fingerprint) across identities.",
                                        "tokens_removed": removable_h1, "share_of_identity_tokens": removable_h1 / tok_total}}
    for t in THRESHOLDS:
        e = P.filter((pl.col("desc_jaccard") >= t) & (pl.col("param_jaccard").fill_null(1.0) >= t))
        clusters = _clusters(e)
        tok = dict(zip(ids["tool_record_id"].to_list(), ids["def_tokens"].to_list()))
        prov = dict(zip(ids["tool_record_id"].to_list(), ids["provider_id"].to_list()))
        removed = sum(sum(tok.get(m) or 0 for m in cl) - max(tok.get(m) or 0 for m in cl) for cl in clusters)
        hyp[f"H2_same_name_desc_and_params_ge_{t}"] = {
            "rule": f"After H1, merge same-normalized-name definitions in different projects whose description and parameter-name Jaccard are both >= {t}; keep the longest.",
            "pairs": e.height, "clusters": len(clusters), "clusters_spanning_2plus_providers": sum(1 for cl in clusters if len({prov[m] for m in cl}) > 1),
            "additional_tokens_removed": int(removed), "share_of_identity_tokens": removed / tok_total,
            "validation": "threshold not yet validated by human review (equivalence_review_sample.csv pending)"}
    concept3 = {"name_blocks_with_2plus_fps": blocks.height, "blocks_sampled_to_max": sampled_blocks, "candidate_pairs": P.height,
                "pairs_cross_provider": int((~P["same_provider"]).sum()),
                "desc_jaccard": describe(P["desc_jaccard"].drop_nulls().to_list()), "param_jaccard": describe(P["param_jaccard"].drop_nulls().to_list()),
                "cosine": describe(P["cosine"].drop_nulls().to_list()) if "cosine" in P.columns else None}
    _review_sample(P, ids)
    out = {"concept1_repeat_observations": concept1, "concept2_identical_definitions": concept2,
           "concept3_similar_candidates": concept3, "hypothetical_deduplication": hyp,
           "identity_definition_tokens_total": tok_total,
           "caveat": "Similarity scores are lexical/semantic hypotheses; functional equivalence requires review or execution evidence."}
    save_json(EXP, "redundancy_summary.json", out)
    return {"identities": n_ids, "shared_fp_identities": dup_ids, "pairs": P.height, "H1_share": round(removable_h1 / tok_total, 4)}


def _clusters(e: pl.DataFrame) -> list[set]:
    parent: dict = {}

    def f(x):
        parent.setdefault(x, x)
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    for a, b in e.select("a", "b").iter_rows():
        ra, rb = f(a), f(b)
        if ra != rb:
            parent[ra] = rb
    groups: dict = {}
    for x in parent:
        groups.setdefault(f(x), set()).add(x)
    return [g for g in groups.values() if len(g) > 1]


def _add_embedding_cosine(P: pl.DataFrame) -> pl.DataFrame:
    try:
        from retrieval.embeddings import load_catalog
        idx, V = load_catalog()
    except Exception:
        return P.with_columns(pl.lit(None, pl.Float64).alias("cosine"))
    pos = {k: i for i, k in enumerate(idx["name_desc_fp"].to_list())}
    if len(pos) != V.shape[0]:
        return P.with_columns(pl.lit(None, pl.Float64).alias("cosine"))
    ia = np.array([pos.get(k, -1) for k in P["a_ndfp"].to_list()])
    ib = np.array([pos.get(k, -1) for k in P["b_ndfp"].to_list()])
    ok = (ia >= 0) & (ib >= 0)
    cos = np.full(P.height, np.nan)
    cos[ok] = (V[ia[ok]] * V[ib[ok]]).sum(axis=1)
    return P.with_columns(pl.Series("cosine", cos).fill_nan(None))


def _review_sample(P: pl.DataFrame, ids: pl.DataFrame) -> None:
    """150 pairs stratified by similarity band x provider relation. Reviewers see definitions, not scores."""
    REVIEW.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(SEED)
    P = P.with_columns(pl.col("desc_jaccard").fill_null(0).cut([0.3, 0.6, 0.8, 0.9], left_closed=True).cast(pl.Utf8).alias("band"))
    strata = P.group_by("band", "same_provider").len().sort("band", "same_provider")
    per = max(1, 150 // max(1, strata.height))
    picks = []
    for band, same, n in strata.iter_rows():
        g = P.filter((pl.col("band") == band) & (pl.col("same_provider") == same))
        k = min(per, g.height)
        picks.append(g[rng.choice(g.height, size=k, replace=False).tolist()])
    S = pl.concat(picks)
    if S.height < 150:
        rest = P.join(S.select("a", "b"), on=["a", "b"], how="anti")
        S = pl.concat([S, rest[rng.choice(rest.height, size=min(150 - S.height, rest.height), replace=False).tolist()]])
    S = S.head(150).with_row_index("review_id")
    d = ids.select("tool_record_id", "tool_name", "description", "param_names", "provider_id")
    view = (S.join(d.rename({c: f"a_{c}" for c in d.columns}), left_on="a", right_on="a_tool_record_id")
             .join(d.rename({c: f"b_{c}" for c in d.columns}), left_on="b", right_on="b_tool_record_id"))
    blind = view.select("review_id", "a", "a_tool_name", "a_description", pl.col("a_param_names").list.join(", "), "a_provider_id",
                        "b", "b_tool_name", "b_description", pl.col("b_param_names").list.join(", "), "b_provider_id").with_columns(
        pl.lit("").alias("label_fully_suitable_partial_incorrect_scope_incompatible_unknown"), pl.lit("").alias("reviewer"), pl.lit("").alias("notes"))
    from validation.redistribution import redact_by_record
    blind, _ = redact_by_record(blind.sort("review_id"), [("a", "a_description"), ("b", "b_description")])
    blind.write_csv(REVIEW / "equivalence_review_sample.csv")
    S.select("review_id", "a", "b", "band", "same_provider", "desc_jaccard", "param_jaccard", "cosine").write_csv(REVIEW / "equivalence_review_key.csv")
