"""Independent metric reconciliation: key results recomputed through a second path.

Primary analyses for MCP-Atlas (E03-E05, E07) run in Python/Polars/NumPy; here they are recomputed
in DuckDB SQL. E01 ran in DuckDB; it is recomputed in Polars. BM25 recall@10 for one method is
re-implemented end to end in SQL (tokenization, IDF, scoring, ranking). A mismatch marks the
affected finding as unvalidated.
"""
from __future__ import annotations

import json

import duckdb
import numpy as np
import polars as pl
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

from common.paths import NORMALIZED, RESULTS
from common.provenance import utc_now, write_json
from experiments.common import to_jsonable

TOL = 1e-9


def _c():
    c = duckdb.connect()
    for p in NORMALIZED.glob("*.parquet"):
        c.sql(f"create view {p.stem} as select * from '{p}'")
    return c


def run() -> dict:
    c = _c()
    R = RESULTS
    out = []

    def rec(name, primary, independent, finding, tol=TOL):
        if isinstance(primary, (int, float)) and isinstance(independent, (int, float)):
            ok = abs(float(primary) - float(independent)) <= tol
        else:
            ok = primary == independent
        out.append({"check": name, "primary": primary, "independent": independent, "match": bool(ok), "finding": finding})

    ta = pl.read_csv(R / "e03_task_anatomy" / "task_analysis.csv")
    rec("atlas_task_count", ta.height, c.sql("select count(distinct task_id) from reference_invocations").fetchall()[0][0], "E03")
    rec("atlas_reference_calls", int(ta["ref_calls"].sum()), c.sql("select count(*) from reference_invocations").fetchall()[0][0], "E03/E04")
    sq = c.sql("select count(*) from (select task_id from reference_invocations group by 1 having count(distinct server_key)>1)").fetchall()[0][0]
    rec("cross_server_tasks", int(ta["cross_server"].sum()), sq, "E03")
    tf = pl.read_csv(R / "e04_utilization" / "tool_frequency.csv")
    sql_tf = c.sql("select tool_name, count(*) calls from reference_invocations group by 1").pl()
    j = tf.select("tool_name", "calls").join(sql_tf, on="tool_name", how="full", suffix="_sql").with_columns(pl.col("calls", "calls_sql").fill_null(0))
    rec("per_tool_call_counts_max_abs_diff", 0, int((j["calls"] - j["calls_sql"]).abs().max()), "E04")
    rec("tools_never_invoked", int((tf["calls"] == 0).sum()),
        c.sql("select count(*) from (select distinct tool_name from atlas_exposure union select distinct tool_name from reference_invocations) u where tool_name not in (select tool_name from reference_invocations)").fetchall()[0][0], "E04")
    ua = pl.read_csv(R / "e04_utilization" / "utilization_analysis.csv")
    su = c.sql("""with e as (select task_id, count(distinct tool_name) n_en from atlas_exposure group by 1),
                  r as (select distinct r.task_id, r.tool_name from reference_invocations r join atlas_exposure x using(task_id, tool_name))
                  select e.task_id, count(r.tool_name)::double / e.n_en u from e left join r using(task_id) group by e.task_id, e.n_en""").pl()
    jj = ua.select("task_id", "utilization").join(su, on="task_id")
    rec("utilization_per_task_max_abs_diff", 0.0, float((jj["utilization"] - jj["u"]).abs().max()), "E04", tol=1e-12)
    rec("median_utilization", float(ua["utilization"].median()), float(su["u"].median()), "E04", tol=1e-12)
    co = pl.read_csv(R / "e05_composition" / "tool_cooccurrence.csv")
    sco = c.sql("""with s as (select distinct task_id, tool_name from reference_invocations)
                   select a.tool_name a, b.tool_name b, count(*) k from s a join s b on a.task_id=b.task_id and a.tool_name<b.tool_name group by all having count(*)>=5""").pl()
    jc = co.select("a", "b", "tasks_both").join(sco, on=["a", "b"], how="full").with_columns(pl.col("tasks_both", "k").fill_null(-1))
    rec("tool_cooccurrence_edges_identical", True, bool((jc["tasks_both"] == jc["k"]).all()), "E05")
    rec("tool_cooccurrence_edge_count", co.height, sco.height, "E05")
    # E01 recomputed in Polars (primary was DuckDB)
    e01 = json.loads((R / "e01_universe" / "ecosystem_statistics.json").read_text())["observed"]
    t = (pl.scan_parquet(NORMALIZED / "tools.parquet").filter(pl.col("observation_type").is_in(["introspected", "third_party_reported"]))
         .join(pl.scan_parquet(NORMALIZED / "tool_record_projects.parquet"), on="tool_record_id").collect())
    rec("e01_observed_tool_records", e01["observed_tool_records"], t.height, "E01")
    rec("e01_unique_tool_identities", e01["unique_tool_identities"], t.select(pl.struct("server_project_id", "tool_name").n_unique()).item(), "E01")
    rec("e01_unique_definition_fps", e01["unique_definition_fps"], t["definition_fp"].drop_nulls().n_unique(), "E01")  # SQL count(distinct) ignores nulls (1,389 records without a definition)
    # E02 recomputed in Polars (primary was DuckDB window functions)
    e02p = R / "e02_redundancy" / "redundancy_summary.json"
    if e02p.exists():
        e02 = json.loads(e02p.read_text())
        rec("e02_identities_observed_more_than_once", e02["concept1_repeat_observations"]["identities_observed_more_than_once"],
            int((t.group_by("server_project_id", "tool_name").len()["len"] > 1).sum()), "E02")
        ids = (t.with_columns(pl.col("observed_at").is_null().alias("_null"))
               .sort(["server_project_id", "tool_name", "_null", "observed_at", "tool_record_id"], descending=[False, False, False, True, False])
               .unique(subset=["server_project_id", "tool_name"], keep="first", maintain_order=True))
        g = ids.filter(pl.col("definition_fp").is_not_null()).group_by("definition_fp").agg(pl.len().alias("n"), pl.col("def_tokens").min())
        dup = g.filter(pl.col("n") > 1)
        rec("e02_fps_shared_by_2plus_identities", e02["concept2_identical_definitions"]["fps_shared_by_2plus_identities"], dup.height, "E02")
        rec("e02_identities_in_shared_fps", e02["concept2_identical_definitions"]["identities_in_shared_fps"], int(dup["n"].sum()), "E02")
        rec("e02_h1_tokens_removed", e02["hypothetical_deduplication"]["H1_identical_definitions"]["tokens_removed"],
            int(((dup["n"] - 1) * dup["def_tokens"]).sum()), "E02")
    # E07: aggregate means from observations (DuckDB) vs retrieval_summary (Polars)
    S = pl.read_csv(R / "e07_retrieval" / "retrieval_summary.csv")
    obs = str(R / "e07_retrieval" / "retrieval_observations.parquet")
    agg = c.sql(f"select environment, method, k, avg(recall) r, avg(complete_coverage) cc from '{obs}' where split='eval' group by all").pl()
    js = S.select("environment", "method", "k", "recall", "complete_coverage").join(agg, on=["environment", "method", "k"])
    rec("e07_summary_recall_max_abs_diff", 0.0, float((js["recall"] - js["r"]).abs().max()), "E07", tol=1e-9)
    rec("e07_summary_coverage_max_abs_diff", 0.0, float((js["complete_coverage"] - js["cc"]).abs().max()), "E07", tol=1e-9)
    rec("e07_bm25_name_desc_recall@10_B_sql_reimplementation", _primary_bm25(S), _sql_bm25(c), "E07 H1/H3", tol=1e-9)
    rep = {"generated_utc": utc_now(), "checks": out, "all_match": all(o["match"] for o in out),
           "unvalidated_findings": sorted({o["finding"] for o in out if not o["match"]})}
    write_json(R / "validation" / "metric_reconciliation.json", to_jsonable(rep))
    return {"checks": len(out), "all_match": rep["all_match"], "mismatches": [o["check"] for o in out if not o["match"]]}


def _primary_bm25(S: pl.DataFrame) -> float:
    return float(S.filter((pl.col("environment") == "B_atlas_inventory") & (pl.col("method") == "bm25_name_desc") & (pl.col("k") == 10))["recall"].item())


def _sql_bm25(c) -> float:
    from retrieval.atlas_docs import atlas_doc_table
    from experiments.e07_retrieval import tasks_frame
    fp = json.loads((RESULTS / "e07_retrieval" / "frozen_params.json").read_text())
    k1, b = fp["bm25"]["bm25_name_desc"]
    D = atlas_doc_table().select("tool_name", (pl.col("name_text") + " " + pl.col("desc_text")).alias("txt")).with_row_index("doc")
    T = tasks_frame().filter(pl.col("split") == "eval").select("task_id", "prompt", "refs")
    c.register("docs", D.to_arrow()); c.register("qs", T.select("task_id", "prompt").to_arrow())
    c.register("refs", T.explode("refs").rename({"refs": "tool_name"}).select("task_id", "tool_name").to_arrow())
    c.register("stop", pl.DataFrame({"w": sorted(ENGLISH_STOP_WORDS)}).to_arrow())
    r = c.sql(f"""
      with dt as (select doc, unnest(regexp_extract_all(lower(txt), '[a-z0-9]+')) w from docs),
      dtf as (select doc, w, count(*) tf from dt where length(w)>1 and w not in (select w from stop) group by all),
      dl as (select doc, sum(tf) dl from dtf group by 1), n as (select count(*) n, (select avg(coalesce(dl,0)) from docs left join dl using(doc)) avgdl from docs),
      df as (select w, count(*) df from dtf group by 1),
      idf as (select w, ln(1 + ((select n from n) - df + 0.5) / (df + 0.5)) idf from df),
      qt as (select distinct task_id, w from (select task_id, unnest(regexp_extract_all(lower(prompt), '[a-z0-9]+')) w from qs) where length(w)>1 and w not in (select w from stop)),
      sc as (select q.task_id, d.doc, sum(i.idf * d.tf * ({k1} + 1) / (d.tf + {k1} * (1 - {b} + {b} * l.dl / (select avgdl from n)))) s
             from qt q join dtf d using(w) join idf i using(w) join dl l on l.doc=d.doc group by all),
      full_sc as (select q.task_id, docs.doc, docs.tool_name, coalesce(sc.s, 0) s from qs q cross join docs left join sc on sc.task_id=q.task_id and sc.doc=docs.doc),
      rk as (select *, row_number() over (partition by task_id order by s desc, doc asc) rnk from full_sc)
      select avg(rec) from (select r.task_id, avg(case when rk.rnk<=10 then 1.0 else 0.0 end) rec
                            from refs r join rk on rk.task_id=r.task_id and rk.tool_name=r.tool_name group by 1)""").fetchall()[0][0]
    return float(r)
