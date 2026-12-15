"""E03-E05 on MCP-Atlas reference trajectories (benchmark solutions, not production telemetry).

E03 anatomy of the 500 tasks; E04 reference utilization and concentration; E05 composition graphs.
Reference trajectories are known solutions; other valid solutions may use other tools.
"""
from __future__ import annotations

import itertools
from collections import Counter, defaultdict

import networkx as nx
import numpy as np
import polars as pl

from common.paths import NORMALIZED
from experiments.common import (SEED, bootstrap_mean_ci, describe, entropy, gini, save_config, save_json, save_table, wilson)

MIN_SUPPORT = 5  # tasks; relationships seen in fewer tasks are not interpreted


def _load():
    inv = pl.read_parquet(NORMALIZED / "reference_invocations.parquet").sort("task_id", "call_order")
    exp = pl.read_parquet(NORMALIZED / "atlas_exposure.parquet")
    tasks = pl.read_parquet(NORMALIZED / "atlas_tasks.parquet")
    caps = pl.read_parquet(NORMALIZED / "atlas_tool_capabilities.parquet")
    deps = pl.read_parquet(NORMALIZED / "atlas_dependencies.parquet")
    tcm = pl.read_parquet(NORMALIZED / "task_capability_mapping.parquet")
    return inv, exp, tasks, caps, deps, tcm


def _parents_of(caps: pl.DataFrame) -> dict[str, list[str]]:
    d = defaultdict(set)
    for t, p in caps.select("tool_name", "parent_id").iter_rows():
        d[t].add(p or "unclassified")
    return {k: sorted(v) for k, v in d.items()}


def run_e03() -> dict:
    inv, exp, tasks, caps, deps, tcm = _load()
    par = _parents_of(caps)
    save_config("e03_task_anatomy", {"source": "MCP-Atlas public release (500 tasks)", "steps": "distinct assistant message indices with tool calls",
                                     "complexity_classes": "simple: <=3 calls and 1 server; complex: >=8 calls or >=3 servers; else moderate",
                                     "intention": "capability parents of reference tools (multi-label); prompt-lexical labels reported separately"})
    per = inv.group_by("task_id").agg(
        pl.len().alias("ref_calls"), pl.col("tool_name").n_unique().alias("unique_ref_tools"),
        pl.col("server_key").n_unique().alias("unique_ref_servers"), pl.col("message_index").n_unique().alias("sequential_steps"),
        pl.col("parallel_group_size").max().alias("max_parallel_calls"), pl.col("tool_name").alias("tool_seq"),
        (~pl.col("in_enabled")).sum().alias("calls_to_non_enabled_tools"), pl.col("output_error_signal").sum().alias("calls_with_error_signal"))
    en = exp.group_by("task_id").agg(pl.col("tool_name").n_unique().alias("enabled_tools"), pl.col("server_key").n_unique().alias("enabled_servers"))
    dp = deps.group_by("task_id").agg(pl.len().alias("value_flow_edges"))
    t = (tasks.select("task_id", "n_claims", "claims_parse_method").join(en, on="task_id", how="left").join(per, on="task_id", how="left")
         .join(dp, on="task_id", how="left").with_columns(pl.col("value_flow_edges").fill_null(0)))
    t = t.with_columns(
        (pl.col("ref_calls") - pl.col("unique_ref_tools")).alias("repeated_calls"),
        (pl.col("unique_ref_servers") > 1).alias("cross_server"),
        pl.col("tool_seq").map_elements(lambda s: "|".join(sorted({p for x in s for p in par.get(x, ["unclassified"])})), return_dtype=pl.Utf8).alias("ref_capability_parents"),
        pl.when((pl.col("ref_calls") <= 3) & (pl.col("unique_ref_servers") == 1)).then(pl.lit("simple"))
          .when((pl.col("ref_calls") >= 8) | (pl.col("unique_ref_servers") >= 3)).then(pl.lit("complex")).otherwise(pl.lit("moderate")).alias("complexity_class"))
    lex = (tcm.filter((pl.col("cohort") == "mcp_atlas") & (pl.col("method") == "prompt_lexical")).group_by("task_id")
           .agg(pl.col("parent_id").unique().sort().str.join("|").alias("prompt_capability_parents")))
    t = t.join(lex, on="task_id", how="left").with_columns(pl.col("tool_seq").list.join(">").alias("reference_tool_sequence")).drop("tool_seq")
    save_table("e03_task_anatomy", "task_analysis.csv", t)
    n = t.height
    cross = int(t["cross_server"].sum())
    # intention categories (multi-label, task share)
    intent = Counter(p for s in t["ref_capability_parents"].to_list() for p in s.split("|"))
    # ATE comparison on a like-for-like basis: prompt-lexical labels for both cohorts
    lexall = tcm.filter(pl.col("method") == "prompt_lexical")
    ate_n = pl.read_parquet(NORMALIZED / "ate_tasks.parquet").height
    comp = []
    for parent, g in lexall.group_by("parent_id"):
        a = g.filter(pl.col("cohort") == "mcp_atlas")["task_id"].n_unique()
        b = g.filter(pl.col("cohort") == "cohere_ate_onet")["task_id"].n_unique()
        comp.append({"parent_id": parent[0], "atlas_tasks": a, "atlas_share": a / n, "ate_tasks": b, "ate_share": b / ate_n})
    comp_df = pl.DataFrame(comp).sort("atlas_share", descending=True)
    save_table("e03_task_anatomy", "cohort_comparison_prompt_lexical.csv", comp_df)
    stats = {"tasks": n, **{k: describe(t[k].to_list()) for k in ["enabled_tools", "enabled_servers", "ref_calls", "unique_ref_tools", "unique_ref_servers",
                                                                   "repeated_calls", "sequential_steps", "value_flow_edges", "n_claims"]},
             "cross_server_tasks": {"k": cross, "n": n, "share": cross / n, "ci95_wilson": wilson(cross, n)},
             "tasks_with_repeated_calls": int((t["repeated_calls"] > 0).sum()),
             "tasks_with_value_flow_dependency": int((t["value_flow_edges"] > 0).sum()),
             "tasks_with_parallel_calls": int((t["max_parallel_calls"] > 1).sum()),
             "tasks_calling_non_enabled_tools": int((t["calls_to_non_enabled_tools"] > 0).sum()),
             "complexity_classes": dict(Counter(t["complexity_class"].to_list())),
             "intention_parents_task_counts": dict(intent.most_common()),
             "ate_cohort_tasks": ate_n,
             "ate_comparison_note": "Both cohorts labelled by the same prompt-lexical rules; ATE statements are occupational task descriptions with inferred tool matching, not agent executions."}
    save_json("e03_task_anatomy", "task_summary.json", stats)
    return {"tasks": n, "cross_server_share": round(cross / n, 3)}


def run_e04() -> dict:
    inv, exp, tasks, caps, deps, tcm = _load()
    E = "e04_utilization"
    save_config(E, {"utilization": "unique reference tools that were enabled / unique enabled tools, per task",
                    "variant_all_refs": "unique reference tools (incl. 4 calls to non-enabled tools) / unique enabled tools",
                    "eligible_universe": "union of all enabled tools and all referenced tools (zero-invocation tools included)",
                    "bootstrap": "10,000 task-level resamples"})
    en = exp.group_by("task_id").agg(pl.col("tool_name").unique().alias("enabled"))
    rf = inv.group_by("task_id").agg(pl.col("tool_name").unique().alias("refs"))
    j = en.join(rf, on="task_id", how="left").join(pl.read_parquet(NORMALIZED / "task_capability_mapping.parquet").filter(
        (pl.col("cohort") == "mcp_atlas") & (pl.col("method") == "reference_tool_capability")).group_by("task_id").agg(pl.col("parent_id").unique().alias("parents")), on="task_id", how="left")
    rows = []
    for tid, enabled, refs, parents in j.iter_rows():
        es, rs = set(enabled), set(refs or [])
        rows.append({"task_id": tid, "enabled_tools": len(es), "ref_tools_enabled": len(rs & es), "ref_tools_all": len(rs),
                     "utilization": len(rs & es) / len(es), "utilization_all_refs": len(rs) / len(es), "parents": "|".join(sorted({p or "unclassified" for p in (parents or [])}))})
    U = pl.DataFrame(rows)
    save_table(E, "utilization_analysis.csv", U)
    u = U["utilization"].to_numpy()
    by_cat = []
    for p in sorted({x for s in U["parents"].to_list() for x in s.split("|") if x}):
        g = U.filter(pl.col("parents").str.contains(p, literal=True))
        by_cat.append({"parent_id": p, "tasks": g.height, "median_utilization": float(g["utilization"].median()), "mean_utilization": float(g["utilization"].mean())})
    save_table(E, "utilization_by_capability.csv", pl.DataFrame(by_cat).sort("tasks", descending=True))

    universe = sorted(set(exp["tool_name"].to_list()) | set(inv["tool_name"].to_list()))
    expo = exp.group_by("tool_name").agg(pl.col("task_id").n_unique().alias("exposure_tasks"))
    calls = inv.group_by("tool_name").agg(pl.len().alias("calls"), pl.col("task_id").n_unique().alias("invocation_tasks"))
    server = pl.concat([exp.select("tool_name", "server_key"), inv.select("tool_name", "server_key")]).unique("tool_name")
    par = _parents_of(caps)
    F = (pl.DataFrame({"tool_name": universe}).join(server, on="tool_name", how="left").join(expo, on="tool_name", how="left")
         .join(calls, on="tool_name", how="left").with_columns(pl.col("exposure_tasks", "calls", "invocation_tasks").fill_null(0)))
    F = F.with_columns((pl.col("invocation_tasks") / pl.col("exposure_tasks")).alias("conditional_utilization"),
                       pl.col("tool_name").map_elements(lambda x: "|".join(par.get(x, ["unclassified"])), return_dtype=pl.Utf8).alias("capability_parents")
                       ).sort("calls", descending=True)
    save_table(E, "tool_frequency.csv", F)
    c = np.sort(F["calls"].to_numpy())[::-1]
    tot = c.sum()
    conc = {f"top_{q}pct_tools_share_of_calls": float(c[:max(1, int(round(len(c) * q / 100)))].sum() / tot) for q in (5, 10, 20)}
    h, hn = entropy(c.tolist())
    xe = np.sort(F["exposure_tasks"].to_numpy())[::-1]
    lorenz = pl.DataFrame({"tool_rank": np.arange(1, len(c) + 1), "cum_share_tools": np.arange(1, len(c) + 1) / len(c), "cum_share_calls": np.cumsum(c) / tot})
    save_table(E, "cumulative_calls_curve.csv", lorenz)
    lo, hi = bootstrap_mean_ci(u)
    stats = {"tasks": U.height, "utilization": {**describe(u.tolist()), "mean_ci95_bootstrap": [lo, hi]},
             "utilization_all_refs": describe(U["utilization_all_refs"].to_list()),
             "eligible_universe_tools": len(universe), "tools_never_invoked": int((F["calls"] == 0).sum()),
             "tools_never_invoked_share": float((F["calls"] == 0).mean()), "total_calls": int(tot),
             "concentration_calls": {**conc, "gini": gini(c), "shannon_entropy_bits": h, "normalized_entropy": hn},
             "concentration_exposure": {"gini": gini(xe), "top_10pct_tools_share_of_exposures": float(xe[:max(1, round(len(xe) * 0.1))].sum() / xe.sum())},
             "conditional_utilization_given_exposure": describe(F.filter(pl.col("exposure_tasks") > 0)["conditional_utilization"].to_list()),
             "spearman_exposure_vs_calls": _spearman(F["exposure_tasks"].to_list(), F["calls"].to_list()),
             "interpretation_guard": "Benchmark reference usage; not market share, customer behaviour, or production utilization."}
    save_json(E, "utilization_summary.json", stats)
    return {"median_utilization": stats["utilization"]["median"], "gini": round(gini(c), 3), "never_invoked": stats["tools_never_invoked"]}


def _spearman(a, b) -> dict:
    from scipy.stats import spearmanr
    r = spearmanr(a, b)
    return {"rho": float(r.statistic), "p": float(r.pvalue), "n": len(a)}


def _pair_stats(sets: list[set], min_support: int, n_tasks: int) -> pl.DataFrame:
    item = Counter(x for s in sets for x in s)
    pair = Counter(p for s in sets for p in itertools.combinations(sorted(s), 2))
    rows = []
    for (a, b), k in pair.items():
        if k < min_support:
            continue
        sa, sb = item[a], item[b]
        rows.append({"a": a, "b": b, "tasks_both": k, "tasks_a": sa, "tasks_b": sb, "support": k / n_tasks,
                     "jaccard": k / (sa + sb - k), "confidence_a_to_b": k / sa, "confidence_b_to_a": k / sb,
                     "lift": (k / n_tasks) / ((sa / n_tasks) * (sb / n_tasks))})
    return pl.DataFrame(rows).sort("tasks_both", descending=True) if rows else pl.DataFrame()


def run_e05() -> dict:
    inv, exp, tasks, caps, deps, tcm = _load()
    E = "e05_composition"
    save_config(E, {"min_task_support": MIN_SUPPORT, "transitions": "consecutive reference calls in call order; parallel calls flagged",
                    "dependencies": "inferred value flow (argument contains a value from an earlier output); chronological, not causal proof",
                    "communities": "greedy modularity on the task-weighted tool co-occurrence graph (min support applied)"})
    par = _parents_of(caps)
    n = inv["task_id"].n_unique()
    seqs = {tid: g for (tid,), g in inv.group_by("task_id")}
    tool_sets = [set(g["tool_name"].to_list()) for g in seqs.values()]
    cap_sets = [{p for x in s for p in par.get(x, ["unclassified"])} for s in tool_sets]
    srv_sets = [set(g["server_key"].to_list()) for g in seqs.values()]
    tool_co = _pair_stats(tool_sets, MIN_SUPPORT, n)
    cap_co = _pair_stats(cap_sets, MIN_SUPPORT, n)
    srv_co = _pair_stats(srv_sets, MIN_SUPPORT, n)
    save_table(E, "tool_cooccurrence.csv", tool_co)
    save_table(E, "capability_cooccurrence.csv", cap_co)
    save_table(E, "server_relationships.csv", srv_co)

    trans, cap_trans, out_deg = Counter(), Counter(), Counter()
    for g in seqs.values():
        g = g.sort("call_order")
        names, msgs = g["tool_name"].to_list(), g["message_index"].to_list()
        for i in range(len(names) - 1):
            a, b = names[i], names[i + 1]
            parallel = msgs[i] == msgs[i + 1]
            trans[(a, b, parallel)] += 1
            out_deg[a] += 1
            for pa in par.get(a, ["unclassified"]):
                for pb in par.get(b, ["unclassified"]):
                    cap_trans[(pa, pb)] += 1
    dep_pairs = Counter(zip(deps["from_tool"].to_list(), deps["to_tool"].to_list()))
    T = pl.DataFrame([{"from_tool": a, "to_tool": b, "parallel": p, "count": k, "p_next_given_from": k / out_deg[a],
                       "self_transition": a == b, "value_flow_edges_same_pair": dep_pairs.get((a, b), 0)} for (a, b, p), k in trans.items()]).sort("count", descending=True)
    save_table(E, "tool_transitions.csv", T)
    cap_out = Counter()
    for (a, b), k in cap_trans.items():
        cap_out[a] += k
    CT = pl.DataFrame([{"from_parent": a, "to_parent": b, "count": k, "p_next_given_from": k / cap_out[a]} for (a, b), k in cap_trans.items()]).sort("count", descending=True)
    save_table(E, "capability_transitions.csv", CT)

    # graph metrics on the tool co-occurrence graph
    G = nx.Graph()
    for a, b, k in tool_co.select("a", "b", "tasks_both").iter_rows():
        G.add_edge(a, b, weight=k, distance=1.0 / k)
    comms = list(nx.community.greedy_modularity_communities(G, weight="weight", resolution=1.0, best_n=None)) if G.number_of_edges() else []
    btw = nx.betweenness_centrality(G, weight="distance", seed=SEED) if G.number_of_nodes() else {}
    cm = {node: i for i, c in enumerate(comms) for node in c}
    GM = pl.DataFrame([{"tool_name": v, "degree": G.degree(v), "weighted_degree": G.degree(v, weight="weight"), "betweenness": btw.get(v, 0.0),
                        "community": cm.get(v), "capability_parents": "|".join(par.get(v, ["unclassified"]))} for v in G.nodes]).sort("betweenness", descending=True)
    save_table(E, "tool_graph_metrics.csv", GM)
    D = nx.DiGraph()
    for (a, b), k in dep_pairs.items():
        D.add_edge(a, b, weight=k)

    # motifs: ordered capability-parent sequences (consecutive duplicates collapsed) and capability stacks
    motifs, stacks = Counter(), Counter()
    for g, cs in zip(seqs.values(), cap_sets):
        seq = []
        for x in g.sort("call_order")["tool_name"].to_list():
            p = "+".join(par.get(x, ["unclassified"]))
            if not seq or seq[-1] != p:
                seq.append(p)
        for L in (2, 3):
            for i in range(len(seq) - L + 1):
                motifs[" > ".join(seq[i:i + L])] += 1
        stacks["+".join(sorted(cs))] += 1
    W = pl.concat([
        pl.DataFrame([{"pattern_type": "capability_sequence", "pattern": k, "occurrences": v} for k, v in motifs.items() if v >= MIN_SUPPORT]),
        pl.DataFrame([{"pattern_type": "capability_stack", "pattern": k, "occurrences": v} for k, v in stacks.items() if v >= MIN_SUPPORT]),
    ]).sort("pattern_type", "occurrences", descending=[False, True])
    save_table(E, "workflow_patterns.csv", W)
    tr_total = sum(trans.values())
    stats = {"tasks": n, "min_task_support": MIN_SUPPORT,
             "tool_pairs_meeting_support": tool_co.height, "capability_pairs_meeting_support": cap_co.height, "server_pairs_meeting_support": srv_co.height,
             "transitions_total": tr_total, "self_transitions": sum(v for (a, b, p), v in trans.items() if a == b),
             "parallel_transitions": sum(v for (a, b, p), v in trans.items() if p),
             "transitions_with_value_flow_on_same_pair": sum(v for (a, b, p), v in trans.items() if dep_pairs.get((a, b))),
             "graph": {"nodes": G.number_of_nodes(), "edges": G.number_of_edges(), "communities": len(comms),
                       "modularity": float(nx.community.modularity(G, comms, weight="weight")) if comms else None,
                       "community_sizes": sorted((len(c) for c in comms), reverse=True)},
             "dependency_graph": {"nodes": D.number_of_nodes(), "edges": D.number_of_edges(), "value_flow_edges": int(sum(dep_pairs.values()))},
             "distinct_capability_stacks": len(stacks), "top_capability_stacks": stacks.most_common(10),
             "caveat": "Co-occurrence and transitions describe reference solutions; chronology is not causality."}
    save_json(E, "composition_summary.json", stats)
    return {"tool_pairs": tool_co.height, "communities": len(comms), "stacks": len(stacks)}
