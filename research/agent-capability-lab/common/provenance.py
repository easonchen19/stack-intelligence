"""Provenance helpers: checksums, UTC timestamps, manifests and the ingestion error log.

Raw snapshots are immutable: files are written once, verified, then made read-only.
"""
from __future__ import annotations

import hashlib
import json
import os
import stat
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .paths import MANIFESTS

SOURCE_MANIFEST = MANIFESTS / "source_manifest.json"
CHECKSUMS = MANIFESTS / "dataset_checksums.sha256"
INGESTION_ERRORS = MANIFESTS / "ingestion_errors.jsonl"


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sha256_file(path: Path, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            b = f.read(chunk)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def canonical_json(value: Any) -> str:
    """Deterministic JSON (sorted keys, no whitespace) used for fingerprints."""
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def make_read_only(path: Path) -> None:
    mode = os.stat(path).st_mode
    os.chmod(path, mode & ~(stat.S_IWUSR | stat.S_IWGRP | stat.S_IWOTH))


def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text())


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(value, indent=2, sort_keys=False, ensure_ascii=False, default=str) + "\n")
    tmp.replace(path)


def log_ingestion_error(source_id: str, stage: str, detail: str, **extra: Any) -> None:
    INGESTION_ERRORS.parent.mkdir(parents=True, exist_ok=True)
    row = {"at": utc_now(), "source_id": source_id, "stage": stage, "detail": detail, **extra}
    with open(INGESTION_ERRORS, "a") as f:
        f.write(json.dumps(row, ensure_ascii=False, default=str) + "\n")


def update_source_manifest(source_id: str, entry: dict[str, Any]) -> None:
    manifest = read_json(SOURCE_MANIFEST, {"generated_by": "agent-capability-lab", "sources": {}})
    current = manifest["sources"].get(source_id, {})
    current.update(entry)
    manifest["sources"][source_id] = current
    manifest["updated_at"] = utc_now()
    write_json(SOURCE_MANIFEST, manifest)


def rebuild_checksum_file() -> None:
    """dataset_checksums.sha256 in `sha256sum -c` format, relative to the lab root."""
    manifest = read_json(SOURCE_MANIFEST, {"sources": {}})
    lines = []
    for sid in sorted(manifest["sources"]):
        for f in manifest["sources"][sid].get("files", []):
            if f.get("sha256") and f.get("local_path"):
                lines.append(f"{f['sha256']}  {f['local_path']}")
    CHECKSUMS.write_text("\n".join(lines) + ("\n" if lines else ""))
