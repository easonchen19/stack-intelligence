"""Official MCP Registry collector (documented v0 API, cursor pagination).

Raw pages are appended to data/raw/official_registry/<collected_at>/pages.jsonl with
a checkpoint after every page, so an interrupted run resumes from its last cursor.
"""
from __future__ import annotations

import gzip
import json
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from common.net import Net
from common.paths import RAW, ROOT
from common.provenance import (log_ingestion_error, make_read_only, read_json, sha256_file,
                               update_source_manifest, utc_now, write_json)


def _drop_partial_tail(path: Path) -> None:
    """After an interruption the last line may be cut off mid-write: truncate it. A page appended
    but not yet checkpointed is fetched again and de-duplicated (by name@version) in normalization."""
    if not path.exists() or path.stat().st_size == 0:
        return
    with open(path, "rb+") as f:
        data = f.read()
        if data.endswith(b"\n"):
            last = data[:-1].rsplit(b"\n", 1)[-1]
            try:
                json.loads(last)
                return
            except Exception:
                cut = len(data) - len(last) - 1
        else:
            cut = data.rfind(b"\n") + 1
        f.seek(cut)
        f.truncate()
        log_ingestion_error("official_registry", "resume", f"truncated partial tail at byte {cut}")


def collect(net: Net, src: dict[str, Any], resume: bool = True) -> dict[str, Any]:
    base = RAW / src["id"]
    state_file = base / "in_progress.json"
    state = read_json(state_file) if resume else None
    if not state:
        stamp = utc_now().replace(":", "").replace("-", "")
        state = {"run_dir": str((base / stamp).relative_to(ROOT)), "cursor": None, "pages": 0,
                 "records": 0, "started": utc_now()}
        write_json(state_file, state)
    run_dir = ROOT / state["run_dir"]
    run_dir.mkdir(parents=True, exist_ok=True)
    pages_path = run_dir / "pages.jsonl"
    _drop_partial_tail(pages_path)
    while True:
        params = {"limit": src["page_size"]}
        if state["cursor"]:
            params["cursor"] = state["cursor"]
        url = f"{src['api']}?{urlencode(params)}"
        try:
            data, resp = net.get_json(url, rps=src["requests_per_second"])
        except Exception as e:
            log_ingestion_error(src["id"], "page", repr(e), cursor=state["cursor"])
            raise
        servers = data.get("servers", [])
        with open(pages_path, "a") as f:
            f.write(json.dumps({"cursor": state["cursor"], "fetched_at": utc_now(),
                                "count": len(servers), "body": data}, ensure_ascii=False) + "\n")
        state["pages"] += 1
        state["records"] += len(servers)
        nxt = (data.get("metadata") or {}).get("nextCursor")
        state["cursor"] = nxt
        write_json(state_file, state)
        if state["pages"] % 100 == 0:
            print(f"  registry: {state['pages']} pages, {state['records']} records")
        if not nxt or not servers:
            break
    # finalize: gzip the page log, make it immutable
    gz = run_dir / "pages.jsonl.gz"
    with open(pages_path, "rb") as fin, gzip.open(gz, "wb", compresslevel=6) as fout:
        fout.write(fin.read())
    pages_path.unlink()
    make_read_only(gz)
    finished = utc_now()
    entry = {
        "name": src["name"], "publisher": src["publisher"], "tier": src["tier"], "role": src["role"],
        "original_urls": src["urls"], "api": src["api"], "revision": f"api-snapshot-{state['started']}",
        "collection_started_utc": state["started"], "collection_finished_utc": finished,
        "pages": state["pages"], "raw_records": state["records"], "page_size": src["page_size"],
        "rate_limit_rps": src["requests_per_second"],
        "files": [{"path": "pages.jsonl.gz", "local_path": str(gz.relative_to(ROOT)),
                   "download_url": src["api"], "bytes": gz.stat().st_size, "sha256": sha256_file(gz),
                   "publisher_checksum": None, "checksum_verified": None, "status": "downloaded"}],
        "license": src["license"], "attribution": src["attribution"],
        "redistribution": src["redistribution"], "sampling_bias": src["sampling_bias"],
        "methodology": "GET /v0/servers?limit=100 with cursor pagination until nextCursor is absent; every page stored verbatim.",
    }
    update_source_manifest(src["id"], entry)
    state_file.unlink()
    return entry
