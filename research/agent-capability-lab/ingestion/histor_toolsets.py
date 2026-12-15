"""Bounded fetch of HISTOR tool sets by content digest for the MCP-Atlas harness packages.

GET https://histor.modelmarket.dev/api/v1/toolsets/<sri> returns an immutable, content-addressed
tool list. Each body is verified against its SRI digest (SHA-256 over the RFC 8785 canonical
form; reproduced here with sorted keys and compact separators) and stored read-only under
data/raw/histor_api/toolsets/.
"""
from __future__ import annotations

import base64
import glob
import hashlib
import json
from urllib.parse import quote

import duckdb

from common.net import Net
from common.paths import NORMALIZED, RAW, ROOT
from common.provenance import (log_ingestion_error, make_read_only, sha256_file, update_source_manifest,
                               utc_now)

API = "https://histor.modelmarket.dev/api/v1/toolsets/"
OUT = RAW / "histor_api" / "toolsets"


def jcs(value) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sri_of(value) -> str:
    return "sha256-" + base64.b64encode(hashlib.sha256(jcs(value)).digest()).decode()


def wanted_digests() -> list[dict]:
    po = glob.glob(str(RAW / "histor" / "*" / "package_observations.jsonl.gz"))[0]
    c = duckdb.connect()
    c.sql(f"""create view po as select * from read_json('{po}', format='newline_delimited',
      columns={{'id':'BIGINT','serverId':'VARCHAR','observedAt':'TIMESTAMPTZ','status':'VARCHAR','packageVersion':'VARCHAR',
      'toolSetDigest':'VARCHAR','toolCount':'BIGINT','serverName':'VARCHAR','serverVersion':'VARCHAR','registryVersion':'VARCHAR'}})""")
    rows = c.sql(f"""
      select h.server_key, h.package_key, h.package_version pinned_version, hs.native_key histor_server_id,
             po.packageVersion observed_version, po.toolSetDigest digest, min(po.observedAt)::varchar first_observed,
             max(po.observedAt)::varchar last_observed, any_value(po.toolCount) tool_count
      from '{NORMALIZED}/atlas_harness_servers.parquet' h
      join '{NORMALIZED}/by_source/histor__servers.parquet' hs on hs.package_key = h.package_key
      join po on po.serverId = hs.native_key
      where po.toolSetDigest is not null
      group by all order by 1, first_observed""").pl().to_dicts()
    return rows


def collect(net: Net) -> dict:
    rows = wanted_digests()
    digests = sorted({r["digest"] for r in rows})
    OUT.mkdir(parents=True, exist_ok=True)
    files, verified = [], 0
    for d in digests:
        dest = OUT / (d.replace("/", "_").replace("+", "-") + ".json")
        if not dest.exists():
            try:
                body, _ = net.get_json(API + quote(d, safe=""), rps=1.0)
            except Exception as e:
                log_ingestion_error("histor_api", "toolset", repr(e), digest=d)
                continue
            dest.write_text(json.dumps(body, ensure_ascii=False))
            make_read_only(dest)
        body = json.loads(dest.read_text())
        ok = sri_of(body) == d
        verified += ok
        if not ok:
            log_ingestion_error("histor_api", "digest", "SRI digest did not reproduce with sorted-key JSON (RFC 8785 approximation)", digest=d)
        files.append({"path": dest.name, "local_path": str(dest.relative_to(ROOT)), "sri": d,
                      "download_url": API + quote(d, safe=""), "bytes": dest.stat().st_size,
                      "sha256": sha256_file(dest), "checksum_verified": ok,
                      "publisher_checksum_source": "histor_sri_rfc8785"})
    (RAW / "histor_api" / "atlas_package_observations.json").write_text(json.dumps(rows, indent=1, default=str))
    update_source_manifest("histor_api", {
        "name": "HISTOR API - tool sets for MCP-Atlas harness packages (bounded fetch)",
        "publisher": "alexar76 / histor.modelmarket.dev", "tier": 3, "role": "definitions_for_benchmark_tools",
        "original_urls": ["https://histor.modelmarket.dev", "https://github.com/alexar76/histor"],
        "revision": f"content-addressed; fetched {utc_now()}", "license": "CC-BY-4.0",
        "attribution": "HISTOR, histor.modelmarket.dev, CC BY 4.0", "redistribution": "allowed_with_attribution",
        "files": files, "digests_requested": len(digests), "digests_verified": verified,
        "methodology": "All tool-set digests HISTOR observed for the npm/PyPI packages pinned by the MCP-Atlas harness, fetched once each at 1 request/second.",
        "sampling_bias": "HISTOR observes package versions from 2026-09-24 onward; older pinned versions are often not observed, so nearest-version definitions are used and labelled."})
    return {"requested": len(digests), "stored": len(files), "verified": verified}
