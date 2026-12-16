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


def cmd_embed(args: argparse.Namespace) -> None:
    from retrieval import embeddings
    print("[embed] catalog", embeddings.build_catalog())


def cmd_experiments(args: argparse.Namespace) -> None:
    from experiments import atlas_demand, e01_universe, e02_redundancy, e06_alignment, e07_retrieval, e08_e10, e11_evolution, e12_exposure_cost, splits
    steps = {
        "e01": e01_universe.run, "e03": atlas_demand.run_e03, "e04": atlas_demand.run_e04, "e05": atlas_demand.run_e05,
        "splits": splits.run, "e06": e06_alignment.run, "e07": lambda: (e07_retrieval.run_atlas_envs(), e07_retrieval.run_catalog_envs(), e07_retrieval.analyze()),
        "e02": e02_redundancy.run, "e11": e11_evolution.run, "e08_e10_plans": lambda: e08_e10.build_plans(50),
        "e12": e12_exposure_cost.run,
    }
    for name, fn in steps.items():
        if args.only and name not in args.only:
            continue
        print(f"[experiments] {name}", fn(), flush=True)


def cmd_validate(args: argparse.Namespace) -> None:
    from validation import coverage, data_dictionary, integrity, reconcile
    print("[validate] coverage", coverage.build())
    print("[validate] integrity", integrity.run())
    from validation import redistribution
    print("[validate] redistribution guard (cells withheld)", redistribution.apply_to_review_files())
    print("[validate] reconciliation", reconcile.run())
    print("[validate] data dictionary", data_dictionary.build())


def cmd_report(args: argparse.Namespace) -> None:
    from visualization import charts, dashboard, reports
    from evaluation import ledger
    print("[report] ledger", ledger.build())
    print("[report] charts", charts.build())
    print("[report] dashboard", dashboard.build())
    print("[report] reports", reports.build())


def cmd_web_export(args: argparse.Namespace) -> None:
    from visualization import web_export
    print("[web-export]", web_export.build(Path(args.out), args.repository))
    if (web_export.RESULTS / "e12_cost_overlap" / "summary.json").exists():
        print("[web-export]", web_export.build_cost(Path(args.out), args.repository))
    if (web_export.RESULTS / "e08_e10_inference" / "inference_summary.json").exists():
        print("[web-export]", web_export.build_selection(Path(args.out), args.repository))


def cmd_package(args: argparse.Namespace) -> None:
    from evaluation import package
    print("[package]", package.build())


def cmd_infer(args: argparse.Namespace) -> None:
    """Paid inference (E08-E10). Needs ANTHROPIC_API_KEY and an explicitly approved budget."""
    import os
    from experiments import e08_e10
    budget = args.approved_budget_usd or float(os.environ.get("ACL_APPROVED_BUDGET_USD", "0") or 0)
    if args.estimate_only:
        _, items = e08_e10.load_plans()
        done, spent, _ = e08_e10.existing(args.model)
        pending = [i for i in items if e08_e10._key(i) not in done and i["exp"] in args.exp]
        print("[infer] pending", len(pending), "spent so far", round(spent, 4), "estimate", e08_e10.estimate_cost(pending, args.model))
        return
    print("[infer]", e08_e10.run_inference(args.model, budget, workers=args.workers, effort=args.effort or None,
                                           max_tokens=args.max_tokens, exps=tuple(args.exp), limit=args.limit))
    print("[infer] analysis", e08_e10.analyze(args.model))


def cmd_infer_analyze(args: argparse.Namespace) -> None:
    from experiments import e08_e10
    print("[infer-analyze]", e08_e10.analyze(args.model))


def cmd_all(args: argparse.Namespace) -> None:
    """Full offline analysis from already-collected raw data (no network needed except the first
    embedding-model download)."""
    cmd_normalize(argparse.Namespace(source=None, skip_cached=True))
    cmd_embed(args)
    cmd_experiments(argparse.Namespace(only=None))
    cmd_validate(args)
    cmd_report(args)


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
    sub.add_parser("embed", help="local embeddings for the observed catalog").set_defaults(func=cmd_embed)
    x = sub.add_parser("experiments", help="run offline experiments")
    x.add_argument("--only", nargs="+", action="extend", help="e01 e02 e03 e04 e05 splits e06 e07 e11 e08_e10_plans e12")
    x.set_defaults(func=cmd_experiments)
    sub.add_parser("validate", help="integrity checks, review samples, reconciliation").set_defaults(func=cmd_validate)
    sub.add_parser("report", help="findings ledger, charts, dashboard").set_defaults(func=cmd_report)
    sub.add_parser("package", help="build the two ZIP archives").set_defaults(func=cmd_package)
    we = sub.add_parser("web-export", help="aggregate-only JSON + CSV of the results for publication")
    we.add_argument("--out", default="reports/web")
    we.add_argument("--repository", default=None, help="public URL of the code, shown with the published results")
    we.set_defaults(func=cmd_web_export)
    i = sub.add_parser("infer", help="PAID: E08-E10 tool-selection inference (needs an approved budget)")
    i.add_argument("--model", default="claude-haiku-5-5")
    i.add_argument("--approved-budget-usd", type=float, default=None)
    i.add_argument("--workers", type=int, default=4)
    i.add_argument("--effort", default="low")
    i.add_argument("--max-tokens", type=int, default=4096)
    i.add_argument("--exp", nargs="+", default=["e08", "e09", "e10"], choices=["e08", "e09", "e10"])
    i.add_argument("--limit", type=int, default=None, help="send at most this many pending requests")
    i.add_argument("--estimate-only", action="store_true")
    i.set_defaults(func=cmd_infer)
    ia = sub.add_parser("infer-analyze", help="analyze recorded E08-E10 observations (no API calls)")
    ia.add_argument("--model", default="claude-haiku-5-5")
    ia.set_defaults(func=cmd_infer_analyze)
    sub.add_parser("all", help="normalize -> embed -> experiments -> validate -> report").set_defaults(func=cmd_all)
    args = p.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
