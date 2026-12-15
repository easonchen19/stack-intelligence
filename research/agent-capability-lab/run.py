#!/usr/bin/env python3
"""agent-capability-lab command line.

Deterministic, resumable, idempotent stages:
  collect [--source ID ...]   download pinned raw snapshots with provenance
  normalize                   raw -> normalized parquet (unified data model)
  validate                    integrity checks + review samples
  prepare-benchmark           task splits + frozen retrieval configuration
  experiment E01 ... E11      one experiment
  analyze                     E01-E07 (+E11) offline analysis
  reconcile                   independent DuckDB reconciliation of key metrics
  report                      dashboard, reports, charts
  reproduce-check             re-run analysis and diff key outputs
  package                     build the two ZIP archives
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from common.paths import ensure_dirs  # noqa: E402


def cmd_collect(args: argparse.Namespace) -> None:
    from common.net import Net
    from common.provenance import rebuild_checksum_file, update_source_manifest
    from ingestion import github, huggingface, registry
    from ingestion.config import load_sources

    cfg = load_sources()
    net = Net(cfg["allowed_hosts"], cfg["download_budget_bytes"])
    wanted = set(args.source or [])
    for src in cfg["sources"]:
        if wanted and src["id"] not in wanted:
            continue
        print(f"[collect] {src['id']} (tier {src['tier']}, kind {src['kind']})")
        if src["kind"] == "huggingface":
            entry = huggingface.collect(net, src)
            if src["id"] == "histor":
                update_source_manifest("histor", huggingface.verify_publisher_manifest_histor(entry))
            if src.get("harness_repo"):
                github.clone(src["id"], src["harness_repo"]["url"], src["harness_repo"]["commit"])
            print(f"   {len(entry['files'])} files, {sum(f['bytes'] for f in entry['files'])/1e6:.1f} MB")
        elif src["kind"] == "mcp_registry":
            entry = registry.collect(net, src)
            print(f"   {entry['pages']} pages, {entry['raw_records']} raw records")
        elif src["kind"] == "blocked":
            update_source_manifest(src["id"], {
                "name": src["name"], "publisher": src["publisher"], "tier": src["tier"],
                "original_urls": src["urls"], "status": "not_collected",
                "blocked_reason": src["blocked_reason"], "license": src["license"],
                "redistribution": src["redistribution"]})
            print(f"   not collected: {src['blocked_reason'][:90]}...")
    if not wanted or "histor_api" in wanted:
        from ingestion import histor_toolsets
        from common.paths import NORMALIZED
        if (NORMALIZED / "by_source" / "histor__servers.parquet").exists():
            print("[collect] histor_api", histor_toolsets.collect(net))
        else:
            print("[collect] histor_api: run `normalize` first (needs the HISTOR server index)")
    rebuild_checksum_file()
    print(f"[collect] download budget used: {net.spent()/1e6:.1f} MB of {cfg['download_budget_bytes']/1e9:.1f} GB")


def cmd_normalize(args: argparse.Namespace) -> None:
    from normalization import build
    from normalization.sources import LOADERS
    print("[normalize] mcp_atlas", build.build_atlas())
    for sid in (args.source or list(LOADERS)):
        if args.skip_cached and (build.BY_SOURCE / f"{sid}__stats.json").exists():
            print(f"[normalize] {sid}: cached")
            continue
        print(f"[normalize] {sid}", build.build_source(sid), flush=True)
    print("[normalize] combined", build.combine())
    from matching import resolve
    print("[normalize] entity resolution", resolve.resolve())
    from normalization import atlas_definitions, tasks
    print("[normalize] atlas definitions", atlas_definitions.build())
    from taxonomy import classify
    print("[normalize] taxonomy", classify.run())
    print("[normalize] tasks", tasks.build())


def main() -> None:
    ensure_dirs()
    p = argparse.ArgumentParser(prog="run.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("collect")
    c.add_argument("--source", action="append")
    c.set_defaults(func=cmd_collect)
    n = sub.add_parser("normalize")
    n.add_argument("--source", action="append")
    n.add_argument("--skip-cached", action="store_true")
    n.set_defaults(func=cmd_normalize)
    args = p.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
