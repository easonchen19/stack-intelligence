"""Pinned, checksum-verified downloads of Hugging Face dataset files.

Files land in data/raw/<source_id>/<revision>/<path> and are made read-only.
A file that already exists with the expected SHA-256 is not downloaded again,
so the command is idempotent and resumable.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from common.net import Net
from common.paths import RAW, ROOT
from common.provenance import (log_ingestion_error, make_read_only, sha256_file,
                               update_source_manifest, utc_now)

HF = "https://huggingface.co"


def git_blob_sha1(path: Path) -> str:
    data = path.read_bytes()
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def tree(net: Net, repo: str, revision: str) -> dict[str, dict[str, Any]]:
    data, _ = net.get_json(f"{HF}/api/datasets/{repo}/tree/{revision}?recursive=true", rps=2)
    return {e["path"]: e for e in data if e.get("type") == "file"}


def info(net: Net, repo: str, revision: str) -> dict[str, Any]:
    data, _ = net.get_json(f"{HF}/api/datasets/{repo}/revision/{revision}", rps=2)
    return data


def collect(net: Net, src: dict[str, Any]) -> dict[str, Any]:
    repo, rev, sid = src["repo"], src["revision"], src["id"]
    started = utc_now()
    meta = info(net, repo, rev)
    if meta.get("sha") != rev:
        raise RuntimeError(f"{repo}: revision {rev} resolved to {meta.get('sha')}")
    files_meta = tree(net, repo, rev)
    out_dir = RAW / sid / rev
    files = []
    excluded = sorted(set(files_meta) - set(src["include"]))
    for path in src["include"]:
        fm = files_meta.get(path)
        if fm is None:
            log_ingestion_error(sid, "download", f"{path} not present at revision {rev}")
            continue
        expected = (fm.get("lfs") or {}).get("oid")  # LFS oid is the SHA-256 of the content
        dest = out_dir / path
        status = "downloaded"
        if dest.exists() and (expected is None or sha256_file(dest) == expected):
            status = "cached"
        else:
            if dest.exists():
                dest.chmod(0o644)
                dest.unlink()
            url = f"{HF}/datasets/{repo}/resolve/{rev}/{path}"
            try:
                net.download(url, dest, expected_size=fm.get("size"))
            except Exception as e:  # recorded, never silently skipped
                log_ingestion_error(sid, "download", repr(e), path=path)
                continue
        digest = sha256_file(dest)
        verified, check_source = None, None
        if expected:
            verified, check_source = digest == expected, "huggingface_lfs_oid_sha256"
        elif fm.get("oid"):  # small non-LFS file: the tree oid is its git blob SHA-1
            expected, check_source = fm["oid"], "git_blob_sha1"
            verified = git_blob_sha1(dest) == expected
        if verified is False:
            log_ingestion_error(sid, "checksum", f"mismatch against {check_source}",
                                path=path, expected=expected, actual=digest)
        make_read_only(dest)
        files.append({
            "path": path,
            "local_path": str(dest.relative_to(ROOT)),
            "download_url": f"{HF}/datasets/{repo}/resolve/{rev}/{path}",
            "bytes": dest.stat().st_size,
            "sha256": digest,
            "publisher_checksum": expected,
            "publisher_checksum_source": check_source,
            "checksum_verified": verified,
            "status": status,
        })
    entry = {
        "name": src["name"], "publisher": src["publisher"], "tier": src["tier"], "role": src["role"],
        "original_urls": src["urls"], "repo": repo, "revision": rev,
        "revision_last_modified": meta.get("lastModified"),
        "card_license": (meta.get("cardData") or {}).get("license"),
        "license": src["license"], "attribution": src.get("attribution"),
        "redistribution": src.get("redistribution"),
        "collection_started_utc": started, "collection_finished_utc": utc_now(),
        "files": files, "excluded_files": excluded, "exclusion_note": src.get("exclude_note"),
        "advertised_counts": src.get("advertised"), "sampling_bias": src.get("sampling_bias"),
        "methodology": "Hugging Face resolve URLs pinned to the revision SHA; SHA-256 checked against the LFS object id where the file is LFS-tracked.",
    }
    update_source_manifest(sid, entry)
    return entry


def verify_publisher_manifest_histor(entry: dict[str, Any]) -> dict[str, Any]:
    """HISTOR ships manifest.json with its own per-file SHA-256 and row counts."""
    by_path = {f["path"]: f for f in entry["files"]}
    m = by_path.get("manifest.json")
    if not m:
        return {}
    manifest = json.loads((ROOT / m["local_path"]).read_text())
    checks = {}
    for name, spec in manifest.get("files", {}).items():
        f = by_path.get(name)
        checks[name] = {
            "publisher_sha256": spec.get("sha256"), "publisher_rows": spec.get("rows"),
            "downloaded": f is not None,
            "sha256_match": (f["sha256"] == spec.get("sha256")) if f else None,
        }
    return {"histor_manifest_checks": checks, "histor_tree_head": manifest.get("treeHead"),
            "histor_counts": manifest.get("counts"),
            "histor_window": [manifest.get("changesFrom"), manifest.get("changesUntil")]}
