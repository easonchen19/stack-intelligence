"""Shallow, pinned clones of source code repositories (benchmark harness, collectors).

Git reads go through github.com only. The commit is checked after cloning.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

from common.paths import RAW, ROOT
from common.provenance import update_source_manifest, utc_now


def clone(source_id: str, url: str, commit: str) -> dict:
    if not url.startswith("https://github.com/"):
        raise ValueError(f"refusing non-GitHub repository URL {url}")
    dest = RAW / "repos" / f"{url.rsplit('/', 2)[-2]}_{url.rsplit('/', 1)[-1]}@{commit[:12]}"
    if not (dest / ".git").exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        env = {"GIT_LFS_SKIP_SMUDGE": "1", "PATH": "/usr/bin:/bin", "HOME": "/tmp"}
        subprocess.run(["git", "init", "-q", str(dest)], check=True, env=env)
        subprocess.run(["git", "-C", str(dest), "fetch", "-q", "--depth", "1", url, commit], check=True, env=env)
        subprocess.run(["git", "-C", str(dest), "checkout", "-q", "FETCH_HEAD"], check=True, env=env)
    head = subprocess.run(["git", "-C", str(dest), "rev-parse", "HEAD"], capture_output=True, text=True,
                          check=True).stdout.strip()
    if head != commit:
        raise RuntimeError(f"{url}: expected {commit}, got {head}")
    entry = {"repository": url, "commit": head, "local_path": str(dest.relative_to(ROOT)), "cloned_utc": utc_now()}
    update_source_manifest(source_id, {"code_repository": entry})
    return entry
