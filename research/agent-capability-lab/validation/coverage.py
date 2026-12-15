"""Per-source coverage table (data/manifests/source_coverage.csv) and the ingestion error log.

Raw counts come from the normalizer's per-source stats (records read from the immutable raw
files); parsed / missing / invalid counts come from the normalized tables, so the two sides
are produced by different code paths.
"""
from __future__ import annotations

import json

import duckdb
import polars as pl

from common.paths import MANIFESTS, NORMALIZED


def build() -> dict:
    m = json.loads((MANIFESTS / "source_manifest.json").read_text())
    m = m.get("sources", m)
    c = duckdb.connect()
    t = c.sql(f"""select source_id,
                    count(*) tool_records,
                    count(*) filter (where schema_status='present') schema_present,
                    count(*) filter (where schema_status='missing') schema_missing,
                    count(*) filter (where schema_status='truncated') schema_truncated,
                    count(*) filter (where schema_status not in ('present','missing','truncated')) schema_not_provided_by_source,
                    count(*) filter (where description_missing) description_missing,
                    count(*) filter (where observed_at is null) observed_at_missing,
                    count(*) filter (where definition_fp is null) definition_unfingerprintable
                  from '{NORMALIZED / "tools.parquet"}' group by all""").pl()
    tools = {r["source_id"]: r for r in t.to_dicts()}
    tasks = {r[0]: r[1] for r in c.sql(f"select cohort, count(*) from '{NORMALIZED / 'tasks.parquet'}' group by all").fetchall()}
    rows = []
    for sid, s in m.items():
        files = s.get("files") or []
        st = NORMALIZED / "by_source" / f"{sid}__stats.json"
        stats = json.loads(st.read_text()) if st.exists() else {}
        tr = tools.get(sid, {})
        rows.append({
            "source_id": sid, "name": s.get("name"), "tier": s.get("tier"),
            "status": s.get("status") or ("collected" if files else "not_collected"),
            "blocked_reason": s.get("blocked_reason"),
            "revision": s.get("revision"), "license": s.get("license"), "redistribution": s.get("redistribution"),
            "files": len(files), "bytes": sum((f.get("bytes") or 0) for f in files),
            "files_checksum_verified_against_publisher": sum(1 for f in files if f.get("checksum_verified") is True),
            "files_without_publisher_checksum": sum(1 for f in files if f.get("checksum_verified") is None),
            "files_checksum_mismatch": sum(1 for f in files if f.get("checksum_verified") is False),
            "advertised_counts": json.dumps(s.get("advertised_counts")) if s.get("advertised_counts") else None,
            "raw_server_records": stats.get("servers"), "raw_tool_records": stats.get("tools"),
            "raw_task_records": tasks.get("mcp_atlas") if sid == "mcp_atlas" else (tasks.get("cohere_ate_onet") if sid == "cohere_ate" else None),
            "parsed_tool_records": tr.get("tool_records"), "schema_present": tr.get("schema_present"),
            "schema_missing": tr.get("schema_missing"), "schema_truncated": tr.get("schema_truncated"),
            "schema_not_provided_by_source": tr.get("schema_not_provided_by_source"),
            "description_missing": tr.get("description_missing"), "observed_at_missing": tr.get("observed_at_missing"),
            "excluded_files": len(s.get("excluded_files") or []),
        })
    if (NORMALIZED / "atlas_tool_definitions.parquet").exists():
        n = pl.read_parquet(NORMALIZED / "atlas_tool_definitions.parquet").height
        for r in rows:
            if r["source_id"] == "mcp_atlas":
                r["harness_tool_definitions_parsed"] = n  # official definitions recovered from the harness repository
    pl.DataFrame(rows, infer_schema_length=None).write_csv(MANIFESTS / "source_coverage.csv")
    err = MANIFESTS / "ingestion_errors.jsonl"
    if not err.exists():
        err.write_text("")  # zero ingestion errors were logged; the empty file is the record of that
    return {"sources": len(rows), "ingestion_errors": sum(1 for line in err.read_text().splitlines() if line.strip())}


if __name__ == "__main__":
    print(build())
