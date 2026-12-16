"""Data integrity checks and reproducible review samples (Phase 2).

Every check records pass/fail with the measured numbers; failures and inconsistencies are kept and
reported, never silently fixed. Review files hold original evidence plus empty, editable label
columns; nothing here counts as human validation until someone fills them in.
"""
from __future__ import annotations

import json
from datetime import datetime

import duckdb
import numpy as np
import polars as pl

from common.paths import MANIFESTS, NORMALIZED, RESULTS, REVIEW
from common.provenance import utc_now, write_json
from experiments.common import SEED, to_jsonable

V = RESULTS / "validation"


def _con():
    c = duckdb.connect()
    for p in NORMALIZED.glob("*.parquet"):
        c.sql(f"create view {p.stem} as select * from '{p}'")
    return c


def _one(c, q):
    return c.sql(q).fetchall()[0][0]


def checks() -> list[dict]:
    c = _con()
    out = []

    SOURCE_LEVEL = {"reference_tools_in_enabled_list", "enabled_tools_belong_to_harness_servers", "claims_parsed_structurally"}

    def chk(name, ok, **m):
        out.append({"check": name, "passed": bool(ok),
                    "failure_kind": None if ok else ("source_inconsistency_preserved" if name in SOURCE_LEVEL else "pipeline_defect"), **m})

    n, nu = _one(c, "select count(*) from atlas_tasks"), _one(c, "select count(distinct task_id) from atlas_tasks")
    chk("atlas_task_ids_unique", n == nu == 500, rows=n, distinct=nu)
    for t, k in [("servers", "server_record_id"), ("tools", "tool_record_id"), ("server_projects", "server_project_id"), ("providers", "provider_id")]:
        a, b = _one(c, f"select count(*) from {t}"), _one(c, f"select count(distinct {k}) from {t}")
        chk(f"{t}_primary_key_unique", a == b, rows=a, distinct=b)
    chk("tools_reference_existing_servers", _one(c, "select count(*) from tools t left join servers s using(server_record_id) where s.server_record_id is null and t.source_id<>'mcp_atlas'") == 0,
        orphans=_one(c, "select count(*) from tools t left join servers s using(server_record_id) where s.server_record_id is null and t.source_id<>'mcp_atlas'"))
    chk("tool_record_projects_complete", _one(c, "select count(*) from tools") == _one(c, "select count(*) from tool_record_projects"),
        tools=_one(c, "select count(*) from tools"), mapped=_one(c, "select count(*) from tool_record_projects"))
    chk("projects_exist_for_servers", _one(c, "select count(*) from servers s left join server_projects p using(server_project_id) where p.server_project_id is null") == 0)
    for t in ["reference_invocations", "atlas_exposure", "atlas_claims", "atlas_dependencies"]:
        o = _one(c, f"select count(*) from {t} x left join atlas_tasks a using(task_id) where a.task_id is null")
        chk(f"{t}_task_ids_exist", o == 0, orphans=o)
    bad = _one(c, """select count(*) from atlas_dependencies d where not exists (select 1 from reference_invocations r where r.task_id=d.task_id and r.call_order=d.from_call)
                     or not exists (select 1 from reference_invocations r where r.task_id=d.task_id and r.call_order=d.to_call) or d.from_call>=d.to_call""")
    chk("dependency_edges_reference_real_calls_in_order", bad == 0, invalid_edges=bad)
    srcs = {r[0] for r in c.sql("select distinct source_id from servers union select distinct source_id from tools").fetchall()}
    man = json.loads((MANIFESTS / "source_manifest.json").read_text())
    man_ids = set(man.get("sources", man).keys()) if isinstance(man, dict) else set()
    chk("every_record_source_in_manifest", srcs <= man_ids | {"mcp_atlas"}, sources=sorted(srcs), missing=sorted(srcs - man_ids - {"mcp_atlas"}))
    nul = _one(c, "select count(*) from tools where source_revision is null and source_id not in ('mcp_atlas')") + _one(c, "select count(*) from servers where source_revision is null")
    chk("every_record_has_source_revision", nul == 0, missing=nul)
    vstat = c.sql("select schema_status, count(*) from tools group by 1").fetchall()
    chk("schema_status_recorded", _one(c, "select count(*) from tools where schema_status is null") == 0, status_counts=dict(vstat))
    parse_fail = 0
    for (raw,) in c.sql("select input_schema from tools where schema_status='present' using sample 20000 rows (reservoir, 7)").fetchall():
        try:
            json.loads(raw)
        except Exception:
            parse_fail += 1
    chk("present_schemas_parse_as_json_sample", parse_fail == 0, sample=20000, failures=parse_fail)
    ts_bad = 0
    for (v,) in c.sql("select distinct observed_at from tools where observed_at is not null using sample 5000 rows (reservoir, 7)").fetchall():
        try:
            datetime.fromisoformat(str(v).replace("Z", "+00:00").replace(" ", "T", 1))
        except Exception:
            ts_bad += 1
    chk("timestamps_parse", ts_bad == 0, sample_distinct=5000, failures=ts_bad)
    ne = c.sql("select task_id, tool_name from reference_invocations where not in_enabled").fetchall()
    chk("reference_tools_in_enabled_list", len(ne) == 0, inconsistent_calls=len(ne), cases=[list(r) for r in ne],
        note="Kept as observed; utilization excludes them from the numerator, a variant includes them.")
    nh = c.sql("select server_key, count(distinct tool_name) from atlas_exposure where not server_in_harness group by 1").fetchall()
    chk("enabled_tools_belong_to_harness_servers", len(nh) == 0, non_harness_servers=dict(nh),
        note="Enabled in tasks but absent from the public harness template; never referenced.")
    nh_ref = _one(c, "select count(*) from reference_invocations r join atlas_exposure e using(task_id, tool_name) where not e.server_in_harness")
    chk("non_harness_tools_never_referenced", nh_ref == 0, calls=nh_ref)
    cf = c.sql("select task_id from atlas_tasks where claims_parse_method not in ('python_literal','json')").fetchall()
    chk("claims_parsed_structurally", len(cf) == 0, fallback_tasks=[r[0] for r in cf])
    ae = _one(c, "select count(*) from reference_invocations where arguments_status not in ('json','empty')")
    chk("reference_arguments_parse", ae == 0, failures=ae, statuses=dict(c.sql("select arguments_status, count(*) from reference_invocations group by 1").fetchall()))
    dup_rc = _one(c, "select count(*) from (select task_id, call_order, count(*) n from reference_invocations group by all having n>1)")
    chk("reference_call_order_unique_per_task", dup_rc == 0, duplicates=dup_rc)
    cap_cov = _one(c, "select count(*) from atlas_exposure e left join atlas_tool_capabilities a using(tool_name) where a.tool_name is null")
    chk("every_atlas_tool_has_capability_row", cap_cov == 0, missing=cap_cov)
    split = RESULTS / "splits" / "task_splits.csv"
    if split.exists():
        s = pl.read_csv(split)
        fam_cross = s.group_by("family_id").agg(pl.col("split").n_unique()).filter(pl.col("split") > 1).height
        chk("no_task_family_spans_dev_and_eval", fam_cross == 0, families_crossing=fam_cross,
            dev=int((s["split"] == "dev").sum()), eval=int((s["split"] == "eval").sum()))
    return out


def review_samples() -> dict:
    REVIEW.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(SEED)
    c = _con()
    # 50 Atlas parsing cases stratified by complexity class (includes every edge case found by checks)
    ta = pl.read_csv(RESULTS / "e03_task_anatomy" / "task_analysis.csv")
    edge = set(c.sql("select distinct task_id from reference_invocations where not in_enabled union select task_id from atlas_tasks where claims_parse_method not in ('python_literal','json')").pl()["task_id"].to_list())
    pick = list(edge)
    for cls, g in ta.filter(~pl.col("task_id").is_in(pick)).group_by("complexity_class"):
        k = {"simple": 2, "moderate": 26, "complex": 22}.get(cls[0], 0)
        pick += g["task_id"].sample(n=min(k, g.height), seed=SEED).to_list()
    pick = pick[:50]
    tasks = c.sql("select task_id, prompt from atlas_tasks").pl()
    claims = c.sql("select task_id, string_agg(claim, ' || ' order by claim_index) claims from atlas_claims group by 1").pl()
    seq = c.sql("""select task_id, string_agg(tool_name || '(' || coalesce(substr(arguments_json,1,160),'') || ')', ' > ' order by call_order) trajectory
                   from reference_invocations group by 1""").pl()
    ps = (pl.DataFrame({"task_id": pick}).join(tasks, on="task_id").join(ta.select("task_id", "enabled_tools", "ref_calls", "unique_ref_servers", "complexity_class"), on="task_id")
          .join(seq, on="task_id").join(claims, on="task_id", how="left")
          .with_columns(pl.col("task_id").is_in(list(edge)).alias("edge_case"), pl.lit("").alias("parse_correct_yes_no"), pl.lit("").alias("issues"), pl.lit("").alias("reviewer")))
    ps.write_csv(REVIEW / "parsing_review_sample.csv")
    # 100 entity-resolution decisions stratified by class x level x source
    m = c.sql("select * from cross_source_matches where entity_level='server'").pl()
    strata = m.group_by("match_class", "source_id").len()
    per = max(1, 100 // strata.height)
    parts = [m.filter((pl.col("match_class") == a) & (pl.col("source_id") == b)).sample(n=min(per, k), seed=SEED) for a, b, k in strata.iter_rows()]
    ms = pl.concat(parts)
    if ms.height < 100:
        ms = pl.concat([ms, m.join(ms.select("server_record_id", "matched_source_id"), on=["server_record_id", "matched_source_id"], how="anti").sample(n=100 - ms.height, seed=SEED)])
    sv = c.sql("select server_record_id, name, registry_name, package_key, repository, endpoint from servers").pl()
    ms = (ms.head(100).join(sv, on="server_record_id", how="left")
          .select("server_record_id", "source_id", "name", "registry_name", "package_key", "repository", "endpoint", "server_project_id",
                  "matched_source_id", "match_key_type", "match_key_value", "evidence", "match_class")
          .with_columns(pl.lit("").alias("same_server_yes_no_unsure"), pl.lit("").alias("reviewer"), pl.lit("").alias("notes")))
    ms.write_csv(REVIEW / "matching_review_sample.csv")
    # 100 taxonomy assignments stratified by parent (unclassified included), observed definitions only
    tc = c.sql("""select tc.tool_record_id, tc.capability_id, coalesce(tc.parent_id,'unclassified') parent_id, tc.evidence, t.tool_name, substr(t.description,1,400) description
                  from tool_capabilities tc join tools t using(tool_record_id) where t.observation_type='introspected'
                  using sample 60000 rows (reservoir, 11)""").pl()
    par = tc["parent_id"].unique().sort().to_list()
    per = max(1, 100 // len(par))
    cs = pl.concat([tc.filter(pl.col("parent_id") == p).sample(n=min(per, tc.filter(pl.col("parent_id") == p).height), seed=SEED) for p in par])
    if cs.height < 100:
        cs = pl.concat([cs, tc.join(cs.select("tool_record_id", "capability_id"), on=["tool_record_id", "capability_id"], how="anti").sample(n=100 - cs.height, seed=SEED)])
    cs = cs.head(100).with_columns(pl.lit("").alias("label_correct_yes_no"), pl.lit("").alias("better_capability"), pl.lit("").alias("reviewer"))
    from validation.redistribution import redact_by_record
    cs, _ = redact_by_record(cs, [("tool_record_id", "description")])
    cs.write_csv(REVIEW / "capability_review_sample.csv")
    return {"parsing": ps.height, "matching": ms.height, "capability": cs.height}


def run() -> dict:
    V.mkdir(parents=True, exist_ok=True)
    res = checks()
    samples = review_samples()
    rep = {"generated_utc": utc_now(), "checks": res, "passed": sum(r["passed"] for r in res), "failed": sum(not r["passed"] for r in res),
           "pipeline_defects": [r["check"] for r in res if r["failure_kind"] == "pipeline_defect"],
           "source_inconsistencies_preserved": [r["check"] for r in res if r["failure_kind"] == "source_inconsistency_preserved"],
           "review_samples": {**samples, "status": "pending human review; no labels have been entered",
                              "files": sorted(p.name for p in REVIEW.glob("*_review_sample.csv"))},
           "note": "Automated checks only. Claude-assisted review, if any, is preliminary and not independent human validation."}
    write_json(V / "validation_report.json", to_jsonable(rep))
    return {"passed": rep["passed"], "failed": rep["failed"], "failed_checks": [r["check"] for r in res if not r["passed"]], **samples}
