"""Build the two deliverable archives with a file manifest and SHA-256 checksums.

agent-capability-research-kit.zip      code, configs, manifests, tests, download scripts, docs
agent-capability-research-results.zip  measured observations, aggregates, validation, reports, figures

Excluded on purpose: raw and normalized source data (download scripts recreate them), anything
derived row-by-row from sources whose licence does not allow redistribution (Cohere ATE, Glama),
virtual environments, caches,
embedding matrices and model weights, and any file that looks like a credential.
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
import zipfile
from pathlib import Path

from common.paths import ROOT
from common.provenance import utc_now
from experiments.common import git_commit

DIST = ROOT / "dist"
NEVER = ["*.env", ".env*", "*secret*", "*credential*", "*.pem", "*.key", "**/.venv/**", "**/__pycache__/**", "**/.pytest_cache/**",
         "data/raw/**", "data/normalized/**", "data/cache/**", "dist/**", "*.npy", "*.onnx", "*.safetensors"]
KIT = ["README.md", "pyproject.toml", "requirements.in", "requirements.lock", ".env.example", "run.py", ".gitignore",
       "common/*.py", "configs/*", "ingestion/*.py", "normalization/*.py", "matching/*.py", "taxonomy/*.py", "retrieval/*.py",
       "evaluation/*.py", "providers/*.py", "experiments/*.py", "validation/*.py", "visualization/*.py", "visualization/*.html", "tests/*.py",
       "data/manifests/source_manifest.json", "data/manifests/dataset_checksums.sha256", "data/manifests/data_dictionary.md",
       "data/manifests/source_coverage.csv", "data/manifests/ingestion_errors.jsonl", "data/manifests/download_budget.json",
       "reports/reproducibility.md", "reports/methodology.md", "reports/limitations.md", "reports/references.bib"]
RESULTS = ["results/**/*", "data/review/*.csv", "data/manifests/source_manifest.json", "data/manifests/source_coverage.csv",
           "data/manifests/dataset_checksums.sha256", "data/manifests/data_dictionary.md", "data/manifests/ingestion_errors.jsonl",
           "reports/*.md", "reports/*.bib", "reports/dashboard.html", "reports/figures/*"]
RESULTS_EXCLUDE: list[str] = []


ALLOW = {".env.example"}


def _match(rel: str, pats: list[str]) -> bool:
    """True if a path must be excluded. Patterns are tested against the full relative path and the
    file name, so a secret file is caught in any folder; only names in ALLOW are exempt."""
    name = rel.rsplit("/", 1)[-1]
    if name in ALLOW:
        return False
    return any(fnmatch.fnmatch(rel, p) or fnmatch.fnmatch(rel, p.replace("**/", "")) or fnmatch.fnmatch(name, p) for p in pats)


def _collect(includes: list[str], excludes: list[str]) -> list[Path]:
    out = set()
    for pat in includes:
        for p in ROOT.glob(pat):
            if p.is_file():
                rel = p.relative_to(ROOT).as_posix()
                if not _match(rel, NEVER + excludes):
                    out.add(p)
    return sorted(out)


def _sha(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _zip(name: str, files: list[Path], note: str) -> dict:
    DIST.mkdir(exist_ok=True)
    manifest = {"archive": name, "created_utc": utc_now(), "code_commit": git_commit(), "note": note,
                "files": [{"path": p.relative_to(ROOT).as_posix(), "bytes": p.stat().st_size, "sha256": _sha(p)} for p in files]}
    out = DIST / name
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in files:
            z.write(p, f"agent-capability-lab/{p.relative_to(ROOT).as_posix()}")
        z.writestr("agent-capability-lab/MANIFEST.json", json.dumps(manifest, indent=2))
        z.writestr("agent-capability-lab/SHA256SUMS", "".join(f"{f['sha256']}  {f['path']}\n" for f in manifest["files"]))
    return {"path": str(out), "bytes": out.stat().st_size, "files": len(files), "sha256": _sha(out)}


def build() -> dict:
    from validation.redistribution import apply_to_review_files, count_unredacted
    apply_to_review_files()
    left = {k: v for k, v in count_unredacted().items() if v}
    if left:
        raise RuntimeError(f"Refusing to package: restricted source text still present in {left}")
    kit = _zip("agent-capability-research-kit.zip", _collect(KIT, []),
               "Source code, pinned dependencies, configs, dataset manifests and checksums, download scripts, tests and reproduction docs. "
               "No source data: run `python run.py collect` to download it from the pinned revisions.")
    res = _zip("agent-capability-research-results.zip", _collect(RESULTS, RESULTS_EXCLUDE),
               "Measured observations, aggregates, statistics, validation reports, review samples, findings ledger, reports, dashboard and figures. "
               "Contains identifiers and derived statistics only; restricted source text (Cohere ATE, Glama) is not redistributed.")
    sums = DIST / "SHA256SUMS"
    sums.write_text("".join(f"{a['sha256']}  {Path(a['path']).name}\n" for a in (kit, res)))
    return {"kit": kit, "results": res, "checksums": str(sums)}


if __name__ == "__main__":
    print(build())
