"""E11 — Capability evolution from HISTOR (observation window 2026-09-24 to 2026-12-07).

Ecosystem level: how often observed tool sets change, what changes (additions, removals,
description edits, schema edits) and whether the server version moved with it. A metadata change
is not evidence of a functional change or a security incident.
Atlas level: for MCP-Atlas servers with several historical tool sets, swap in each version's
definitions and measure how BM25 (frozen E07 parameters) rankings move on the fixed eval prompts.
"""
from __future__ import annotations

import gzip
import json
from collections import Counter
from pathlib import Path

import duckdb
import numpy as np
import polars as pl

from common.paths import NORMALIZED, RAW, RESULTS
from experiments.common import describe, save_config, save_json, save_table

E = "e11_evolution"
H = RAW / "histor" / "00da0b27a8e753cec70f116a28d40c135e470179"


def _desc_change_share(seg) -> float | None:
    if not isinstance(seg, list):
        return None
    eq = sum(len(x[1]) for x in seg if isinstance(x, list) and len(x) == 2 and x[0] == "=")
    rm = sum(len(x[1]) for x in seg if isinstance(x, list) and len(x) == 2 and x[0] == "-")
    ad = sum(len(x[1]) for x in seg if isinstance(x, list) and len(x) == 2 and x[0] == "+")
    base = eq + rm
    return (rm + ad) / base if base else None


def ecosystem() -> dict:
    rows, fields, desc_share = [], Counter(), []
    with gzip.open(H / "changes.jsonl.gz", "rt") as f:
        for line in f:
            r = json.loads(line)
            try:
                s = json.loads(r.get("summaryJson") or "{}")
            except Exception:
                s = {}
            mod = s.get("modified") or []
            kinds = set()
            for m in mod:
                for k, v in (m.get("fields") or {}).items():
                    fields[k] += 1
                    kinds.add(k)
                    if k == "description":
                        x = _desc_change_share(v)
                        if x is not None:
                            desc_share.append(x)
            rows.append({"server_id": r["serverId"], "observed_at": r["observedAt"], "added": len(s.get("added") or []),
                         "removed": len(s.get("removed") or []), "modified": len(mod), "names_only": s.get("detail") == "names-only",
                         "desc_changed": "description" in kinds, "schema_changed": "inputSchema" in kinds,
                         "version_changed": (r.get("fromServerVersion") or "") != (r.get("toServerVersion") or "")})
    C = pl.DataFrame(rows)
    c = duckdb.connect()
    S = c.sql(f"""select id server_id, observations, changes, firstPinned, lastObserved, delisted, toolCount
                  from read_json('{H}/servers.jsonl.gz', columns={{'id':'VARCHAR','observations':'BIGINT','changes':'BIGINT','firstPinned':'TIMESTAMPTZ',
                  'lastObserved':'TIMESTAMPTZ','delisted':'BOOLEAN','toolCount':'BIGINT'}})""").pl()
    obs2 = S.filter((pl.col("observations") >= 2) & pl.col("firstPinned").is_not_null() & pl.col("lastObserved").is_not_null())
    obs2 = obs2.with_columns(((pl.col("lastObserved") - pl.col("firstPinned")).dt.total_seconds() / 86400).alias("days_observed"))
    win = obs2.filter(pl.col("days_observed") >= 30)
    win = win.with_columns((pl.col("changes") / pl.col("days_observed") * 30).alias("changes_per_30d"))
    per = C.group_by("server_id").agg(pl.len().alias("n"))
    kinds = C.with_columns(
        pl.when(pl.col("names_only")).then(pl.lit("names_only_observation"))
        .when((pl.col("added") > 0) & (pl.col("removed") == 0) & (pl.col("modified") == 0)).then(pl.lit("additions_only"))
        .when((pl.col("removed") > 0) & (pl.col("added") == 0) & (pl.col("modified") == 0)).then(pl.lit("removals_only"))
        .when(pl.col("desc_changed") & ~pl.col("schema_changed") & (pl.col("added") + pl.col("removed") == 0)).then(pl.lit("description_only"))
        .when(pl.col("schema_changed") & ~pl.col("desc_changed") & (pl.col("added") + pl.col("removed") == 0)).then(pl.lit("schema_only"))
        .otherwise(pl.lit("mixed")).alias("change_kind"))
    kc = kinds.group_by("change_kind").agg(pl.len().alias("changes"), pl.col("version_changed").mean().alias("share_with_version_change")).sort("changes", descending=True)
    save_table(E, "change_kinds.csv", kc)
    out = {"window": [str(C["observed_at"].min()), str(C["observed_at"].max())], "change_events": C.height,
           "servers_listed": S.height, "servers_delisted": int(S["delisted"].sum()),
           "servers_with_2plus_observations": obs2.height,
           "servers_with_any_change_among_2plus": int((obs2["changes"] > 0).sum()),
           "share_with_any_change": float((obs2["changes"] > 0).mean()),
           "servers_observed_30plus_days": win.height, "changes_per_30d_among_30plus_days": describe(win["changes_per_30d"].to_list()),
           "changes_per_changing_server": describe(per["n"].to_list()),
           "share_changes_without_server_version_change": float((~C["version_changed"]).mean()),
           "modified_field_counts": dict(fields.most_common(12)), "tools_added": int(C["added"].sum()), "tools_removed": int(C["removed"].sum()),
           "description_edit_size_share_of_original": describe(desc_share),
           "guard": "Metadata changes only; not evidence of functional change or security incidents."}
    return out


def atlas_rank_drift() -> dict:
    from experiments.e07_retrieval import BM25_FIELDS, Corpus, metrics, score_all, tasks_frame
    from retrieval.atlas_docs import atlas_doc_table, name_text, schema_text
    fp = json.loads((RESULTS / "e07_retrieval" / "frozen_params.json").read_text())
    params = {"bm25": {k: tuple(v) for k, v in fp["bm25"].items()}, "alpha": fp["alpha"], "beta": fp["beta"]}
    D = atlas_doc_table()
    names = D["tool_name"].to_list()
    pos = {n: i for i, n in enumerate(names)}
    obs = json.loads((RAW / "histor_api" / "atlas_package_observations.json").read_text())
    by_server: dict[str, list] = {}
    for o in sorted(obs, key=lambda x: x["first_observed"] or ""):
        if o["digest"] and o["digest"] not in [x["digest"] for x in by_server.get(o["server_key"], [])]:
            by_server.setdefault(o["server_key"], []).append(o)
    T = tasks_frame().filter(pl.col("split") == "eval")
    rows, diffs = [], []
    up = dict(zip(names, D["upstream_tool_name"].to_list()))
    for sk, versions in by_server.items():
        if len(versions) < 2:
            continue
        stools = [n for n in names if D.row(pos[n], named=True)["server_key"] == sk]
        tasks = T.filter(pl.col("refs").list.eval(pl.element().is_in(stools)).list.any())
        if tasks.height == 0:
            continue
        prev = None
        for v in versions:
            p = RAW / "histor_api" / "toolsets" / (v["digest"].replace("/", "_").replace("+", "-") + ".json")
            if not p.exists():
                continue
            ts = {t["name"]: t for t in json.loads(p.read_text())}
            nt, dt, st = D["name_text"].to_list(), D["desc_text"].to_list(), D["schema_text"].to_list()
            present = 0
            for n in stools:
                t = ts.get(up[n])
                if t:
                    present += 1
                    dt[pos[n]] = t.get("description") or ""
                    st[pos[n]] = schema_text(json.dumps(t.get("inputSchema") or {}))
            C = Corpus(nt, dt, st, D["def_tokens"].to_list(), D["leaves"].to_list(), None)
            full = np.ones(C.n, dtype=bool)
            ranks = {}
            for r in tasks.iter_rows(named=True):
                sc, _ = score_all(C, r["prompt"], None, full, params, None, set(), 0)
                s = sc["bm25_name_desc_schema"]
                for x in r["refs"]:
                    if x in stools:
                        ranks[(r["task_id"], x)] = int(1 + (s > s[pos[x]]).sum() + ((s == s[pos[x]]) & (np.arange(C.n) < pos[x])).sum())
            r10 = float(np.mean([v_ <= 10 for v_ in ranks.values()]))
            rows.append({"server_key": sk, "digest": v["digest"], "observed_version": v.get("observed_version"), "first_observed": v["first_observed"],
                         "tools_present_of_atlas": f"{present}/{len(stools)}", "reference_pairs": len(ranks), "recall_at_10_server_tools": r10,
                         "median_rank": float(np.median(list(ranks.values())))})
            if prev is not None:
                common = set(prev) & set(ranks)
                diffs += [abs(ranks[k] - prev[k]) for k in common]
            prev = ranks
    R = pl.DataFrame(rows)
    save_table(E, "atlas_version_rank_drift.csv", R)
    swing = (R.group_by("server_key").agg((pl.col("recall_at_10_server_tools").max() - pl.col("recall_at_10_server_tools").min()).alias("recall10_swing"),
                                         pl.len().alias("versions")).sort("recall10_swing", descending=True))
    save_table(E, "atlas_server_recall_swing.csv", swing)
    return {"servers_with_2plus_versions_and_eval_tasks": swing.height, "versions_evaluated": R.height,
            "abs_rank_change_between_consecutive_versions": describe(diffs),
            "share_pairs_rank_changed": float(np.mean([d > 0 for d in diffs])) if diffs else None,
            "max_recall10_swing": float(swing["recall10_swing"].max()) if swing.height else None,
            "method": "BM25 name+description+schema with frozen E07 parameters; only the server's own definitions are swapped"}


def run() -> dict:
    save_config(E, {"source": "HISTOR snapshot revision 00da0b27 (changes, servers) + HISTOR API tool sets for MCP-Atlas packages",
                    "comparable_window": "servers observed >=30 days; changes normalized per 30 days"})
    eco = ecosystem()
    atl = atlas_rank_drift()
    out = {"ecosystem": eco, "atlas_retrieval_drift": atl}
    save_json(E, "evolution_summary.json", out)
    return {"change_events": eco["change_events"], "share_with_any_change": round(eco["share_with_any_change"], 3), **{k: atl[k] for k in ["versions_evaluated", "max_recall10_swing"]}}
