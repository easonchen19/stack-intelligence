"""Publication charts (PNG + SVG, light mode) built only from result tables.

Palette: validated default categorical slots (blue, orange, aqua) on a white surface, text in
text inks, thin marks, one axis per chart, direct labels where useful, recessive grid.
"""
from __future__ import annotations

import json

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import polars as pl  # noqa: E402

from common.paths import REPORTS, RESULTS  # noqa: E402

S1, S2, S3, GREY = "#257de0", "#f47230", "#00b894", "#9a9a9a"
INK, INK2 = "#191919", "#666666"
OUT = REPORTS / "figures"
plt.rcParams.update({"font.size": 10, "axes.edgecolor": "#d0d0d0", "axes.labelcolor": INK2, "xtick.color": INK2, "ytick.color": INK2,
                     "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": "#ececec", "grid.linewidth": 0.8,
                     "axes.axisbelow": True, "figure.facecolor": "white", "axes.facecolor": "white", "text.color": INK, "svg.fonttype": "none"})


def _save(fig, name: str, source: str) -> list[str]:
    ax = fig.axes[0]
    ax.annotate(f"Source: {source}", xy=(0.01, 0), xycoords=("figure fraction", ax.xaxis.label), xytext=(0, -6),
                textcoords="offset points", fontsize=7, color=INK2, ha="left", va="top")
    paths = []
    for ext in ("png", "svg"):
        p = OUT / f"{name}.{ext}"
        fig.savefig(p, dpi=200 if ext == "png" else None, bbox_inches="tight")
        paths.append(p.name)
    plt.close(fig)
    return paths


def _hbar(ax, labels, values, colors=None, fmt="{:,.0f}"):
    y = range(len(labels))[::-1]
    ax.barh(list(y), values, color=colors or S1, height=0.62, edgecolor="white", linewidth=2)
    ax.set_yticks(list(y), labels)
    ax.grid(axis="y", visible=False)
    xmax = max(values) if len(values) else 1
    for yi, v in zip(y, values):
        ax.text(v + xmax * 0.01, yi, fmt.format(v), va="center", fontsize=8, color=INK)
    ax.set_xlim(0, xmax * 1.15)


def build() -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    made = []
    e01 = json.loads((RESULTS / "e01_universe" / "ecosystem_statistics.json").read_text())
    o = e01["observed"]
    fig, ax = plt.subplots(figsize=(7, 2.8))
    _hbar(ax, ["All tool records (incl. ATE names)", "Observed definitions (records)", "Unique tool identities", "Unique definitions (fingerprint)"],
          [e01["raw_records"]["tool_records_all_sources"], o["observed_tool_records"], o["unique_tool_identities"], o["unique_definition_fps"]])
    ax.set_title("Raw versus deduplicated tool counts", loc="left", fontsize=11)
    ax.set_xlabel("tools")
    made += _save(fig, "fig01_universe_counts", "E01, ecosystem_statistics.json")

    cap = pl.read_csv(RESULTS / "e01_universe" / "capability_distribution_parents.csv").sort("identities", descending=True)
    top = cap.head(16)
    fig, ax = plt.subplots(figsize=(7, 4.8))
    _hbar(ax, top["parent_label"].to_list(), [v * 100 for v in top["share_of_identities"].to_list()],
          colors=[GREY if p is None or p == "unclassified" else S1 for p in top["parent_id"].to_list()], fmt="{:.1f}%")
    ax.set_title("Observed tool identities by capability category (multi-label)", loc="left", fontsize=11)
    ax.set_xlabel("% of unique tool identities (an identity can carry several labels)")
    made += _save(fig, "fig02_capability_distribution", "E01, lexical taxonomy act-2026.12.1")

    u = pl.read_csv(RESULTS / "e04_utilization" / "utilization_analysis.csv")
    us = json.loads((RESULTS / "e04_utilization" / "utilization_summary.json").read_text())
    fig, ax = plt.subplots(figsize=(7, 3))
    ax.hist(u["utilization"].to_numpy(), bins=20, range=(0, 0.6), color=S1, edgecolor="white", linewidth=2)
    med = us["utilization"]["median"]
    ax.axvline(med, color=INK, linewidth=1, linestyle="--")
    ax.text(med + 0.005, ax.get_ylim()[1] * 0.92, f"median {med:.2f}", fontsize=8)
    ax.set_xlabel("reference utilization = unique reference tools used / unique tools enabled")
    ax.set_ylabel("tasks")
    ax.set_title("MCP-Atlas: share of enabled tools used by the reference solution (500 tasks)", loc="left", fontsize=11)
    made += _save(fig, "fig03_utilization", "E04; benchmark reference trajectories, not production usage")

    lc = pl.read_csv(RESULTS / "e04_utilization" / "cumulative_calls_curve.csv")
    fig, ax = plt.subplots(figsize=(5, 4.2))
    ax.plot([0, 1], [0, 1], color=GREY, linewidth=1, linestyle="--")
    ax.plot(lc["cum_share_tools"], lc["cum_share_calls"], color=S1, linewidth=2)
    c = us["concentration_calls"]
    ax.annotate(f"top 10% of tools: {c['top_10pct_tools_share_of_calls']:.0%} of calls", (0.1, c["top_10pct_tools_share_of_calls"]), (0.22, 0.42),
                fontsize=8, arrowprops={"arrowstyle": "-", "color": INK2, "linewidth": 0.8})
    ax.text(0.55, 0.12, f"Gini {c['gini']:.2f}\n{us['tools_never_invoked']} of {us['eligible_universe_tools']} tools never called", fontsize=8, color=INK2)
    ax.set_xlabel("share of tools (ranked by calls)"); ax.set_ylabel("cumulative share of reference calls")
    ax.set_title("Concentration of reference calls", loc="left", fontsize=11)
    made += _save(fig, "fig04_concentration", "E04, tool_frequency.csv")

    S = pl.read_csv(RESULTS / "e07_retrieval" / "retrieval_summary.csv")
    B = S.filter((pl.col("environment") == "B_atlas_inventory") & (pl.col("k") == 10)).sort("recall")
    fig, ax = plt.subplots(figsize=(7, 3.8))
    y = list(range(B.height))
    ax.errorbar(B["recall"], y, xerr=[B["recall"] - B["recall_ci95_lo"], B["recall_ci95_hi"] - B["recall"]], fmt="o", color=S1, ecolor=S1,
                elinewidth=1.5, capsize=0, markersize=6)
    ax.set_yticks(y, B["method"].to_list()); ax.grid(axis="y", visible=False)
    for yi, v in zip(y, B["recall"].to_list()):
        ax.text(v, yi + 0.28, f"{v:.3f}", fontsize=7, ha="center", color=INK)
    ax.set_xlabel("recall@10 of reference tools (mean over 400 held-out tasks, 95% bootstrap CI)")
    ax.set_title("Finding reference tools among 220 MCP-Atlas tools from the prompt alone", loc="left", fontsize=11)
    made += _save(fig, "fig05_retrieval_recall10_B", "E07 environment B, eval split; incomplete (known-reference) judgments")

    T = pl.read_csv(RESULTS / "e07_retrieval" / "retrieval_token_tradeoffs.csv").filter(pl.col("environment") == "B_atlas_inventory")
    fig, ax = plt.subplots(figsize=(7, 4))
    placed = []
    for m, col in (("popularity_dev", S3), ("bm25_name_desc_schema", S1), ("hybrid", S2)):
        g = T.filter(pl.col("method") == m).sort("k")
        ax.plot(g["tokens"], g["recall"], marker="o", markersize=5, linewidth=2, color=col)
        last = g.tail(1).row(0, named=True)
        y = last["recall"]
        while any(abs(y - p) < 0.05 for p in placed):
            y -= 0.05
        placed.append(y)
        ax.text(last["tokens"] * 1.06, y, m, fontsize=8, va="center", color=INK)
    ax.set_xscale("log"); ax.set_xlabel("serialized definition tokens exposed (o200k_base, log scale)"); ax.set_ylabel("recall of reference tools")
    ax.set_title("Coverage versus context cost, K = 1…100 (environment B)", loc="left", fontsize=11)
    made += _save(fig, "fig06_recall_vs_tokens_B", "E07 retrieval_token_tradeoffs.csv")

    ck = pl.read_csv(RESULTS / "e11_evolution" / "change_kinds.csv").sort("changes", descending=True)
    fig, ax = plt.subplots(figsize=(7, 2.8))
    _hbar(ax, ck["change_kind"].str.replace_all("_", " ").to_list(), ck["changes"].to_list())
    ax.set_title("What changed in observed tool sets (HISTOR, 2026-09-24 to 2026-12-07)", loc="left", fontsize=11)
    ax.set_xlabel("change events")
    made += _save(fig, "fig07_change_kinds", "E11, HISTOR changes.jsonl.gz")

    al = json.loads((RESULTS / "e06_alignment" / "alignment_summary.json").read_text())["mapping_referenced_tools"]
    order = ["verified_identity", "candidate_identity", "server_matched_tool_absent", "server_unmatched"]
    fig, ax = plt.subplots(figsize=(7, 2.4))
    _hbar(ax, [o.replace("_", " ") for o in order], [al.get(o, 0) for o in order], colors=[S1, S1, GREY, GREY])
    ax.set_title("Can the 106 MCP-Atlas reference tools be found in the observed catalog?", loc="left", fontsize=11)
    ax.set_xlabel("reference tools")
    made += _save(fig, "fig08_alignment", "E06, atlas_catalog_mapping.parquet")

    p = RESULTS / "e02_redundancy" / "redundancy_summary.json"
    if p.exists():
        r = json.loads(p.read_text())["hypothetical_deduplication"]
        keys = list(r)
        vals = [100 * (r[k].get("share_of_identity_tokens") or 0) for k in keys]
        fig, ax = plt.subplots(figsize=(7, 2.6))
        labels = ["H1: identical definitions" if k.startswith("H1") else "H2: + near-duplicates, Jaccard ≥ " + k.rsplit("_", 1)[-1] for k in keys]
        _hbar(ax, labels, vals, fmt="{:.1f}%")
        ax.set_title("Hypothetical definition tokens removable by deduplication rule", loc="left", fontsize=11)
        ax.set_xlabel("% of identity-level definition tokens (H2 rows are in addition to H1)")
        made += _save(fig, "fig09_dedup_tokens", "E02; hypothetical rules, thresholds pending human review")
    return {"figures": len(made)}
