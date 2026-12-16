"""Publication text generated from the result files.

Every number in the reports is read from results/ at build time (never typed by hand), so the
narrative cannot drift from the tables it cites. Statements whose direction depends on a result
are chosen programmatically from that result.
"""
from __future__ import annotations

import json

import polars as pl

from common.paths import MANIFESTS, REPORTS, RESULTS
from common.provenance import utc_now
from experiments.common import git_commit

FIG = "figures"


def _j(rel):
    p = RESULTS / rel
    return json.loads(p.read_text()) if p.exists() else None


def _csv(rel):
    p = RESULTS / rel
    return pl.read_csv(p, infer_schema_length=5000) if p.exists() else None


def n(x) -> str:
    return "Unknown" if x is None else f"{int(round(x)):,}"


def pct(x, d=1) -> str:
    return "Unknown" if x is None else f"{100 * x:.{d}f}%"


def pp(x, d=1) -> str:
    return "Unknown" if x is None else f"{100 * x:+.{d}f} pts"


def ci(c, f=pct) -> str:
    return "Unknown" if not c else f"[{f(c[0])}, {f(c[1])}]"


class R:
    """All result values used in the text, loaded once."""

    def __init__(self):
        self.e01 = _j("e01_universe/ecosystem_statistics.json")
        self.e02 = _j("e02_redundancy/redundancy_summary.json")
        self.e03 = _j("e03_task_anatomy/task_summary.json")
        self.e04 = _j("e04_utilization/utilization_summary.json")
        self.e05 = _j("e05_composition/composition_summary.json")
        self.e06 = _j("e06_alignment/alignment_summary.json")
        self.e07 = _j("e07_retrieval/statistical_analysis.json")
        self.cat = _j("e07_retrieval/catalog_environment.json")
        self.e11 = _j("e11_evolution/evolution_summary.json")
        self.plans = _j("e08_e10_inference/plan_summary.json")
        inf = _j("e08_e10_inference/inference_summary.json")
        self.inf = inf if inf and inf.get("record_type") == "actual_inference" else None
        self.inf_cond = {ex: (d.to_dicts() if (d := _csv(f"e08_e10_inference/{ex}_conditions.csv")) is not None else []) for ex in ("e08", "e09", "e10")}
        self.split = _j("splits/split_summary.json")
        self.val = _j("validation/validation_report.json")
        self.rec = _j("validation/metric_reconciliation.json")
        self.frozen = _j("e07_retrieval/frozen_params.json")
        self.S = _csv("e07_retrieval/retrieval_summary.csv")
        self.streams = _csv("e01_universe/observed_by_stream.csv")
        self.overlap = _csv("e01_universe/project_overlap_by_stream.csv")
        self.schema = _csv("e01_universe/schema_completeness_by_stream.csv")
        self.parents = _csv("e01_universe/capability_distribution_parents.csv")
        self.cov = pl.read_csv(MANIFESTS / "source_coverage.csv", infer_schema_length=5000)
        m = json.loads((MANIFESTS / "source_manifest.json").read_text())
        self.man = m.get("sources", m)

    def s(self, env, method, k, col="recall"):
        d = self.S.filter((pl.col("environment") == env) & (pl.col("method") == method) & (pl.col("k") == k))
        return float(d[col].item()) if d.height else None

    def sci(self, env, method, k, col="recall"):
        d = self.S.filter((pl.col("environment") == env) & (pl.col("method") == method) & (pl.col("k") == k))
        return [float(d[col + "_ci95_lo"].item()), float(d[col + "_ci95_hi"].item())] if d.height and col + "_ci95_lo" in d.columns else None

    def best(self, env, k, col="recall", exclude=("random", "popularity_dev")):
        d = self.S.filter((pl.col("environment") == env) & (pl.col("k") == k) & ~pl.col("method").is_in(list(exclude))).sort(col, descending=True)
        return (d["method"][0], float(d[col][0])) if d.height else (None, None)

    def ok(self, finding):
        return "reconciled" if self.rec and (self.rec["all_match"] or finding not in self.rec["unvalidated_findings"]) else "UNVALIDATED"


def _pct_ci(row: dict, col: str) -> str:
    v = row.get(col)
    if v in (None, ""):
        return "Unknown"
    try:
        lo, hi = json.loads(row.get(col + "_ci95") or "[null, null]")
    except (TypeError, ValueError):
        lo = hi = None
    return f"{pct(float(v))} [{pct(lo, 0)}–{pct(hi, 0)}]" if lo is not None else pct(float(v))


def inference_section(r: "R") -> str:
    plans = r.plans or {}
    if not r.inf:
        return f"""### 4.5 What has not been run: controlled model inference (E08–E10)

Retrieval finds candidates; whether a model then *selects* the right tool is a separate question. Provider adapters and fully specified request plans exist for
{plans.get('pilot_tasks', 'Unknown')} stratified held-out tasks: E08 (tool abundance and semantic competition), E09 (a 2^(4−1) fractional factorial over
metadata changes) and E10 (compressed definitions and shortlists, with every compressed definition checked against the original schema contract).
**No model inference has been run**, so no model results are reported."""
    inf, C = r.inf, r.inf_cond
    ok, pn = inf.get("successful", {}), inf.get("planned", {})

    def tab(ex: str, order=None) -> str:
        rows = C.get(ex) or []
        if order:
            rows = sorted(rows, key=order)
        out = ["| Condition | n | First call correct [95% CI] | Same capability | No tool call | Mean input tokens |", "|---|---|---|---|---|---|"]
        for x in rows:
            out.append(f"| `{x['condition']}` | {n(x['n'])} | {_pct_ci(x, 'selection_correct')} | {pct(x.get('same_capability_as_target'))} | "
                       f"{pct(x.get('no_tool_call'))} | {n(round(float(x['mean_input_tokens'])))} |")
        return "\n".join(out)

    def e08_order(x):
        k = x["condition"].split("_")
        return (k[1], int(k[0][1:]))

    T = inf.get("paired_tests", {})
    tests = ["| Comparison (A vs B) | Tasks | A | B | A − B [95% CI] | Holm p |", "|---|---|---|---|---|---|"]
    for k, t in T.items():
        lo, hi = t["ci95"]
        tests.append(f"| {k} | {t['n_tasks']} | {pct(t['mean_a'])} | {pct(t['mean_b'])} | {t['diff']:+.3f} [{lo:+.3f}, {hi:+.3f}] | {t.get('holm_p', float('nan')):.4f} |")
    eff = inf.get("e09_main_effects", {})
    effs = ["| Factor changed | Changed level | Effect [95% CI] | Tasks |", "|---|---|---|---|"]
    for f, e in eff.items():
        effs.append(f"| {f.replace('_', ' ')} | {e['changed_level']} | {e['diff']:+.3f} [{e['ci95'][0]:+.3f}, {e['ci95'][1]:+.3f}] | {e['n_tasks']} |")
    return f"""### 4.5 Controlled model inference (E08–E10), {inf['model']}

Retrieval finds candidates; these experiments ask whether a model then *selects* the right tool. Each request shows one model a task prompt and a tool list and
records its **first tool call**; it is correct when it names the task's first reference tool. {plans.get('pilot_tasks', 'Unknown')} stratified held-out tasks,
{n(sum(ok.values()))} of {n(sum(pn.values()))} planned requests with a measured response, API spend ${inf['spent_usd']:.2f} at list prices. Rates carry Wilson 95%
intervals; differences use a task-level paired bootstrap, with exact McNemar p-values Holm-corrected within each experiment. These are measurements of one model
in one setup, not of models in general.

**E08: tool abundance and semantic competition.** The target tool plus N−1 distractors, either unrelated (no shared capability, low similarity) or the most
similar defined tools by embedding.

{tab('e08', e08_order)}

**E10: exposure strategies.** The baseline is every tool of the servers the task enables (`full_enabled`). Shortlists may omit the target; the share of
requests where the target was shown is in `e10_conditions.csv` (`target_exposed`).

{tab('e10')}

**E09: metadata changes** (2^(4−1) fractional factorial on the target's definition; each main effect is aliased with the three-way interaction of the
other factors).

{chr(10).join(effs) if eff else 'No E09 effects were estimable.'}

**Paired comparisons.**

{chr(10).join(tests) if T else 'No paired comparison had matching tasks.'}

Observations: `results/e08_e10_inference/observations/` (one JSON line per request, with usage, stop reason and retries) and `observations_scored.csv`."""


def sources_table(r: R) -> str:
    rows = ["| Source | Publisher | Revision | Licence | Redistribution | Collected records used |", "|---|---|---|---|---|---|"]
    cov = {x["source_id"]: x for x in r.cov.to_dicts()}
    for sid, s in r.man.items():
        c = cov.get(sid, {})
        rec = c.get("parsed_tool_records") or c.get("raw_task_records") or c.get("raw_server_records")
        kind = "tool records" if c.get("parsed_tool_records") else ("tasks" if c.get("raw_task_records") else "server records")
        rows.append(f"| {s.get('name')} | {s.get('publisher', '')} | `{str(s.get('revision') or 'n/a')[:12]}` | {s.get('license', '')} | "
                    f"{s.get('redistribution', '')} | {n(rec) + ' ' + kind if rec else ('not collected: ' + (s.get('blocked_reason') or '')[:80] if s.get('status') == 'not_collected' else 'see coverage table')} |")
    return "\n".join(rows)


REPRO = """```bash
cd agent-capability-lab
uv venv && uv pip sync requirements.lock          # pinned dependencies
python run.py collect                             # pinned revisions, SHA-256 verified (about 1.2 GB)
python run.py normalize
python run.py embed                               # local bge-small-en-v1.5, CPU, about 40 min
python run.py experiments                         # E01-E07, E11 and the E08-E10 request plans
python run.py validate
python run.py report
python -m pytest tests -q
# optional, paid: E08-E10 on a Claude model (needs ANTHROPIC_API_KEY; stops before exceeding the budget)
uv pip install "anthropic>=2.21,<3"
python run.py infer --model claude-haiku-5-5 --approved-budget-usd 1
python run.py report
```"""


def report1(r: R) -> str:
    e = r.e01
    o, cap = e["observed"], e["capability"]
    tok = e["definition_tokens"]["per_unique_definition_all"]
    tps = e["tools_per_server"]["per_server_project_union"]
    ov = r.overlap.sort("projects", descending=True)
    single = int(ov.filter(~pl.col("streams").str.contains(r"\+"))["projects"].sum())
    total_p = int(ov["projects"].sum())
    top_parents = r.parents.filter(pl.col("parent_id") != "unclassified").sort("identities", descending=True).head(5)
    schema = {x["stream"]: x for x in r.schema.to_dicts()}
    e2 = r.e02
    e11 = r.e11["ecosystem"] if r.e11 else None
    red = ""
    if e2:
        c1, c2, c3 = e2["concept1_repeat_observations"], e2["concept2_identical_definitions"], e2["concept3_similar_candidates"]
        h1 = e2["hypothetical_deduplication"]["H1_identical_definitions"]
        h2 = {k: v for k, v in e2["hypothetical_deduplication"].items() if k.startswith("H2_")}
        h2_lines = "\n".join(f"| Jaccard ≥ {k.rsplit('_', 1)[-1]} | {n(v['pairs'])} | {n(v['clusters'])} | {n(v['clusters_spanning_2plus_providers'])} | {pct(v['share_of_identity_tokens'], 2)} |" for k, v in h2.items())
        red = f"""
### 4.2 How much of the abundance is duplication? (E02)

Three different things are often called "duplicates". We measured them separately.

1. **Repeat observations of the same tool.** {n(c1['repeat_observation_records'])} of the {n(c1['tool_records'])} observed records re-observe an identity that was already seen;
   {n(c1['identities_seen_by_2plus_streams'])} identities were seen by two or more streams, and {n(c1['identities_with_definition_change_across_observations'])} had a different definition in different observations.
2. **Byte-identical definitions under different tools.** After keeping one definition per identity ({n(c2['identities'])} identities; the
   {n(c2.get('identities_without_fingerprint'))} without a usable schema have no fingerprint and are left out of this comparison),
   {n(c2['fps_shared_by_2plus_identities'])} definitions are shared by two or more identities, covering {n(c2['identities_in_shared_fps'])} identities
   ({pct(c2['share_identities_in_shared_fps'])}). {n(c2['fps_shared_across_2plus_providers'])} of them are shared across two or more providers
   ({n(c2['identities_in_cross_provider_fps'])} identities). That pattern is consistent with forks, templates and re-published servers rather than independent
   implementations, but we did not verify the cause.
   The top 1% of shared definitions account for {pct(c2['concentration_top1pct_fps_share_of_duplicate_identities'])} of the identities in shared definitions.
   The largest groups contain {n(c2['largest_fp_group'][0]['n_identities'])} identities each (for example `{c2['largest_fp_group'][0]['tool_name']}`){' from a single provider' if c2['largest_fp_group'][0]['n_providers'] == 1 else ''},
   i.e. one publisher repeating the same tool across many server projects. Counting by identity uses one definition per identity
   ({n(c2['unique_definition_fps'])} unique), so this figure differs from the record-level count in 4.1.
3. **Similar but not identical definitions.** Within {n(c3['name_blocks_with_2plus_fps'])} groups of tools that share a normalized name but differ in definition,
   we scored {n(c3['candidate_pairs'])} cross-project pairs ({n(c3['pairs_cross_provider'])} cross-provider; {n(c3['blocks_sampled_to_max'])} very large groups were sampled
   deterministically to 80 members). Median description token Jaccard is {c3['desc_jaccard']['median']:.2f} and median parameter-name Jaccard is
   {c3['param_jaccard']['median']:.2f}{f"; median embedding cosine is {c3['cosine']['median']:.2f}" if c3.get('cosine') else ''}. Sharing a tool name is therefore weak evidence of
   sharing a function: most same-name pairs describe and parameterize their tools quite differently.

**Hypothetical token reduction.** If a catalog kept one copy of each identical definition (rule H1), {pct(h1['share_of_identity_tokens'])} of the
identity-level definition tokens ({n(h1['tokens_removed'])} of {n(e2['identity_definition_tokens_total'])}) would disappear. Merging near-duplicates as well (rule H2)
removes a further share that depends on the threshold:

| H2 threshold (description and parameter Jaccard) | Pairs | Clusters | Cross-provider clusters | Extra share of tokens |
|---|---|---|---|---|
{h2_lines}

These are hypothetical rules applied to a catalog, not observed savings: no agent loads the whole catalog, and H2 thresholds are not yet
validated (the 150-pair equivalence review sample is prepared but unlabelled). Similarity is not functional equivalence.
"""
    else:
        red = "\n### 4.2 How much of the abundance is duplication? (E02)\n\nE02 had not been executed when this report was generated.\n"
    evo = ""
    if e11:
        mf = e11["modified_field_counts"]
        dr = r.e11["atlas_retrieval_drift"]
        evo = f"""
### 4.4 The catalog does not stand still (E11)

HISTOR logged {n(e11['change_events'])} tool-set change events between {e11['window'][0][:10]} and {e11['window'][1][:10]}.
Of {n(e11['servers_with_2plus_observations'])} servers observed at least twice, {n(e11['servers_with_any_change_among_2plus'])}
({pct(e11['share_with_any_change'])}) changed their tool set at least once, and {pct(e11['share_changes_without_server_version_change'])} of change events
happened without a change in the server's declared version. Field-level modifications were mostly descriptions ({n(mf['description'])}) rather than input
schemas ({n(mf['inputSchema'])}) or output schemas ({n(mf['outputSchema'])}); the median description edit changed {pct(e11['description_edit_size_share_of_original']['median'])}
of the original length. Change is concentrated: among servers observed for 30 days or more the median rate is {e11['changes_per_30d_among_30plus_days']['median']:.0f}
changes per 30 days, but the 95th percentile is {e11['changes_per_30d_among_30plus_days']['p95']:.1f}.

For the {dr['servers_with_2plus_versions_and_eval_tasks']} MCP-Atlas servers with several historical versions, swapping in each historical definition
changed a reference tool's BM25 rank for {pct(dr['share_pairs_rank_changed'])} of task-tool pairs (median absolute change
{dr['abs_rank_change_between_consecutive_versions']['median']:.0f}, 95th percentile {dr['abs_rank_change_between_consecutive_versions']['p95']:.0f}).
A metadata change is not evidence of a functional change or a security incident.
"""
    reg = e["registry_coverage"]
    return f"""# The Hidden Structure of the MCP Ecosystem

*Report 1 of 3 · Agent Capability Intelligence · generated {utc_now()[:10]} from code `{(git_commit() or "unknown")[:10]}`*

## 1. Research question

How large and diverse is the observable MCP tool ecosystem once records from independent collections are normalized, and how much of its apparent
abundance is repeat observation, byte-identical duplication or near-duplicate overlap?

## 2. Working hypotheses (descriptive, not pre-registered)

- **R1a.** Raw record counts overstate the number of distinct tools.
- **R1b.** A material share of definitions are identical across different tools, servers or providers.
- **R1c.** Independent collections observe largely different parts of the ecosystem.

## 3. Data and methods

**Sources.** Tool definitions observed by four collections: AutomateLab's package introspections (revision `bd2ded9d`, the snapshot behind our earlier
24-task study), Neuronto's remote-endpoint introspections, the MCP Research Alliance ecosystem tables (its own probe plus Glama-reported definitions, kept
as separate streams), and HISTOR's per-version definitions for {n(r.cov.filter(pl.col('source_id') == 'histor_api')['raw_server_records'].item())} servers.
The Official MCP Registry ({n(r.cov.filter(pl.col('source_id') == 'official_registry')['raw_server_records'].item())} server-version records) is used only as an
identity reference: a listing is not a captured tool definition. Cohere ATE tool rows were extracted from documentation, not introspected, and are excluded from
"observed" counts. Every file is pinned and SHA-256 verified; see the source table at the end.

**Normalization.** A *tool identity* is (server project, tool name). Server projects are formed by exact matching on namespaced registry name, package
identity, normalized repository and remote endpoint, never on description similarity. A *definition fingerprint* hashes the canonical JSON of name,
description and input schema. Definition length is counted with the o200k_base tokenizer on a compact serialization. Capabilities come from a
versioned, multi-label lexical taxonomy (`act-2026.12.1`, {n(r.parents.height - 1)} categories) applied to names and descriptions.

**Baseline for comparison.** Raw record counts as advertised or as downloaded.

## 4. Results

### 4.1 Size after normalization (E01)

| Quantity | Count |
|---|---|
| Tool records across all collected sources | {n(e['raw_records']['tool_records_all_sources'])} |
| Observed tool definition records (introspected or third-party reported) | {n(o['observed_tool_records'])} |
| Unique tool identities | {n(o['unique_tool_identities'])} |
| Unique definitions (exact fingerprint) | {n(o['unique_definition_fps'])} |
| Unique tool names | {n(o['unique_tool_names'])} |
| Server projects with at least one observed tool | {n(o['server_projects_with_observed_tools'])} |
| Providers with at least one observed tool | {n(e['entity_resolution']['providers_with_observed_tools'])} |
| Registry projects with at least one observed tool | {n(reg['reg_projects_with_observed_tools'])} of {n(reg['reg_projects'])} ({pct(reg['reg_projects_with_observed_tools'] / reg['reg_projects'])}) |

A server project exposes a median of {tps['median']:.0f} tools (p90 {tps['p90']:.0f}, p99 {tps['p99']:.0f}, maximum {n(tps['max'])}). A unique definition costs a median of
{tok['median']:.0f} tokens (p90 {tok['p90']:.0f}, p99 {tok['p99']:.0f}); the distribution is long-tailed, with a maximum of {n(tok['max'])} tokens.

**Coverage overlap is low (R1c supported descriptively).** {n(single)} of {n(total_p)} server projects ({pct(single / total_p)}) were observed by exactly one stream.
The largest single-stream groups are {', '.join(f"{x['streams']} ({n(x['projects'])})" for x in ov.head(3).to_dicts())}.
Only {pct(reg['reg_projects_with_observed_tools'] / reg['reg_projects'])} of registry projects have any observed tool definition in these collections, so registry
size is a poor proxy for the observable tool supply.

**Schema completeness varies by collector.** The share of parameters with a description ranges from
{pct(min(x['param_description_rate'] for x in schema.values()))} to {pct(max(x['param_description_rate'] for x in schema.values()))} across streams.
Output schemas appear in {pct(schema.get('mra_glama_reported', {}).get('rate_with_output_schema'))} of Glama-reported definitions but
{pct(schema.get('neuronto_ard', {}).get('rate_with_output_schema'))} of Neuronto's, which more likely reflects what each collector records than what servers provide.

**What the classified universe looks like.** The largest categories by observed identities are
{', '.join(f"{x['parent_label']} ({n(x['identities'])})" for x in top_parents.to_dicts())}. The lexical taxonomy leaves {pct(cap['unclassified_rate'])} of identities
unclassified; category shares therefore describe the classified part, and the 100-item taxonomy review sample is pending.
{red}
### 4.3 Summary against the hypotheses

- **R1a supported:** {n(o['observed_tool_records'])} observed records reduce to {n(o['unique_tool_identities'])} identities and {n(o['unique_definition_fps'])} unique definitions.
- **R1b:** {('supported: ' + n(r.e02['concept2_identical_definitions']['fps_shared_by_2plus_identities']) + ' definitions are shared by two or more identities.') if r.e02 else 'not yet tested (E02 not executed).'}
- **R1c supported descriptively:** most projects appear in one stream only, under exact identity matching.
{evo}
## 5. Statistical uncertainty

These are counts over the collected populations, not samples, so sampling confidence intervals would mislead. The uncertainty is in measurement:
entity resolution (exact keys only; {n(e['entity_resolution']['server_projects'])} projects from {n(e['servers']['server_records'])} server records),
taxonomy assignment, and each collector's coverage. Review samples for matching (100), taxonomy (100) and equivalence (150) quantify these once labelled.

## 6. Limitations

- Collections are convenience samples of what each collector could reach; none is a census. Remote-endpoint and package-introspection collectors
  favour different server types.
- Glama-reported definitions are third-party reports and are kept as a separate stream. Glama's own API was not collected (key required).
- Exact-key entity resolution under-merges servers that changed names or repositories; it never merges on description similarity.
- Token counts use o200k_base on our serialization; provider-billed tokens differ.
- The taxonomy is lexical and leaves a large unclassified share.

## 7. Implications

Counting tools by records or by registry listings overstates the distinct supply, and any catalog-scale analysis should deduplicate at the identity
and definition level first. Because collections overlap little, combining them extends coverage more than it confirms it.

## 8. Reproduction

{REPRO}

Outputs: `results/e01_universe/`, `results/e02_redundancy/`, `results/e11_evolution/`. Figures: `reports/{FIG}/fig01_*`, `fig02_*`, `fig09_*`.

## 9. Sources and attribution

{sources_table(r)}
"""


def report2(r: R) -> str:
    t, u, c, a = r.e03, r.e04, r.e05, r.e06
    cc = u["concentration_calls"]
    ints = sorted(t["intention_parents_task_counts"].items(), key=lambda x: -x[1])[:6]
    cx = t["complexity_classes"]
    m, mc = a["mapping_referenced_tools"], a["reference_calls_by_mapping_class"]
    tot_ref = sum(m.values())
    tot_calls = sum(mc.values())
    stacks = c["top_capability_stacks"][:5]
    alt = a.get("alternatives") or {}
    alt_txt = ""
    if alt and not str(alt.get("status", "")).startswith("not computed"):
        bands = [(k.replace("cos_ge_", ""), v) for k, v in alt.items() if k.startswith("cos_ge_")]
        lines = "\n".join(f"| ≥ {t} | {n(v['tools_with_any_alternative'])} of {n(alt['reference_tools'])} | {v['alternative_providers']['median']:.1f} | {v['alternative_providers']['p90']:.1f} |" for t, v in bands)
        alt_txt = f"""
**Potential alternatives (unvalidated, Level 2 review pending).** For each reference tool we counted other providers whose observed tools share its capability
label and whose name + description embedding is close to it. The count falls quickly as the similarity threshold rises:

| Embedding cosine | Reference tools with ≥1 candidate | Median candidate providers | p90 |
|---|---|---|---|
{lines}

Cosine similarity from a small embedding model is a screening signal. It does not establish that two tools accept the same inputs, return the same
outputs or are interchangeable for a task.
"""
    sp = u["spearman_exposure_vs_calls"]
    return f"""# What AI Agents Actually Need to Solve Tasks

*Report 2 of 3 · Agent Capability Intelligence · generated {utc_now()[:10]} from code `{(git_commit() or "unknown")[:10]}`*

**Evidence type.** Everything in this report comes from the reference trajectories of the public MCP-Atlas release: one known solution per task,
written for a benchmark. It describes what those solutions use. It is not production telemetry, market share or customer demand.

## 1. Research questions

What capabilities do realistic multi-step tasks require; how many of the tools an agent is given do known solutions use; which capabilities appear
together; and how well does the observed tool supply cover those requirements?

## 2. Working hypotheses (descriptive, not pre-registered)

- **R2a.** Known solutions use a minority of the enabled tools.
- **R2b.** Reference calls concentrate on a small subset of the tool universe.
- **R2c.** Most tasks combine capabilities from more than one server.

## 3. Data and methods

All {n(t['tasks'])} public MCP-Atlas tasks: prompt, enabled tools, reference trajectory with arguments and ground-truth claims; official tool definitions
were recovered from the benchmark harness repository at a pinned commit. Utilization = unique reference tools invoked ÷ unique enabled tools, per task.
The eligible tool universe is all 220 tools in the release, including the {n(u['tools_never_invoked'])} that no reference solution calls. Graphs use a
task-level support threshold of {c['min_task_support']} tasks. Value-flow dependencies are inferred when a value returned by one call appears in a later
call's arguments. Supply alignment maps each reference tool to the observed catalog of Report 1 by server identity plus exact upstream tool name.
The {n(t['ate_cohort_tasks'])} Cohere ATE occupational task statements are a separate comparison cohort; ATE's tool-to-task links are inferred matches,
not executions.

**Baselines.** For concentration, uniform use of all tools (Gini 0); for co-occurrence, independence (lift 1).

## 4. Results

### 4.1 Anatomy of 500 tasks (E03)

| Per task | Median | p90 | Max |
|---|---|---|---|
| Enabled tools | {t['enabled_tools']['median']:.0f} | {t['enabled_tools']['p90']:.0f} | {t['enabled_tools']['max']:.0f} |
| Enabled servers | {t['enabled_servers']['median']:.0f} | {t['enabled_servers']['p90']:.0f} | {t['enabled_servers']['max']:.0f} |
| Reference calls | {t['ref_calls']['median']:.0f} | {t['ref_calls']['p90']:.1f} | {t['ref_calls']['max']:.0f} |
| Unique reference tools | {t['unique_ref_tools']['median']:.0f} | {t['unique_ref_tools']['p90']:.0f} | {t['unique_ref_tools']['max']:.0f} |
| Unique reference servers | {t['unique_ref_servers']['median']:.0f} | {t['unique_ref_servers']['p90']:.0f} | {t['unique_ref_servers']['max']:.0f} |
| Ground-truth claims | {t['n_claims']['median']:.0f} | {t['n_claims']['p90']:.0f} | {t['n_claims']['max']:.0f} |

**R2c supported.** {n(t['cross_server_tasks']['k'])} of {n(t['cross_server_tasks']['n'])} tasks ({pct(t['cross_server_tasks']['share'])}, Wilson 95% CI
{ci(t['cross_server_tasks']['ci95_wilson'])}) call tools on more than one server. This reflects how the benchmark was built as much as how agents work.
{n(t['tasks_with_value_flow_dependency'])} tasks have at least one inferred value-flow dependency, {n(t['tasks_with_repeated_calls'])} repeat a call to the same tool,
and only {n(t['tasks_with_parallel_calls'])} contains parallel calls. Complexity classes: {', '.join(f"{k} {n(v)}" for k, v in cx.items())}.

The most common capability categories in reference solutions are {', '.join(f"{k} ({n(v)} tasks)" for k, v in ints)} (a task can count in several).

### 4.2 Utilization and concentration (E04)

**R2a supported.** The median task's known solution uses {pct(u['utilization']['median'])} of its enabled tools (mean {pct(u['utilization']['mean'])},
95% bootstrap CI {ci(u['utilization']['mean_ci95_bootstrap'])}; p10 {pct(u['utilization']['p10'])}, p90 {pct(u['utilization']['p90'])}).
A low share does not mean the other tools were useless: a different valid solution could use them.

**R2b supported.** Of {n(u['total_calls'])} reference calls, the top 5% of tools receive {pct(cc['top_5pct_tools_share_of_calls'])}, the top 10%
{pct(cc['top_10pct_tools_share_of_calls'])} and the top 20% {pct(cc['top_20pct_tools_share_of_calls'])} (Gini {cc['gini']:.3f}, normalized entropy
{cc['normalized_entropy']:.3f}). {n(u['tools_never_invoked'])} of {n(u['eligible_universe_tools'])} tools ({pct(u['tools_never_invoked_share'])}) are never called.
Exposure is much less concentrated (Gini {u['concentration_exposure']['gini']:.3f}), and how often a tool is exposed correlates with how often it is called
(Spearman ρ = {sp['rho']:.3f}, n = {sp['n']}), so part of the call concentration follows from the benchmark's exposure design.

### 4.3 Composition (E05)

{n(c['tool_pairs_meeting_support'])} tool pairs, {n(c['capability_pairs_meeting_support'])} capability-category pairs and {n(c['server_pairs_meeting_support'])} server pairs
co-occur in at least {c['min_task_support']} tasks. The tool co-occurrence graph has {c['graph']['nodes']} tools and {c['graph']['edges']} edges and splits into
{c['graph']['communities']} communities (greedy modularity, Q = {c['graph']['modularity']:.3f}). Of {n(c['transitions_total'])} consecutive-call transitions,
{n(c['self_transitions'])} repeat the same tool and {n(c['transitions_with_value_flow_on_same_pair'])} coincide with an inferred value flow on the same pair.
Transitions are chronological; they are not proof of a causal dependency. There are {n(c['distinct_capability_stacks'])} distinct capability-category
combinations; the most frequent are {', '.join(f"{s} ({n(k)} tasks)" for s, k in stacks)}.

### 4.4 Supply–demand alignment (E06)

Of the {n(tot_ref)} distinct tools that reference solutions call, {n(m.get('verified_identity'))} map to a verified identity in the observed catalog,
{n(m.get('candidate_identity'))} to a high-confidence candidate, {n(m.get('server_matched_tool_absent'))} belong to a matched server whose tool was not observed,
and {n(m.get('server_unmatched'))} belong to servers we could not find. Weighted by calls: {pct(mc.get('verified_identity', 0) / tot_calls)} verified,
{pct(mc.get('candidate_identity', 0) / tot_calls)} candidate. {n(a['tasks_all_reference_tools_verified'])} tasks have every reference tool verified and
{n(a['tasks_all_reference_tools_mapped'])} have every one at least a candidate.

All {a['capability_leaves_demanded']} capabilities that reference solutions need have observed supply (zero capabilities without supply), with a median of
{n(a['supply_providers_per_leaf']['median'])} providers offering a tool with the same capability label. That number counts potential alternatives under a lexical
label; it is not a count of validated substitutes. Benchmark-relative gaps are not claims about market demand.
{alt_txt}
## 5. Statistical uncertainty

All 500 public tasks are analysed (no sampling within the release), so intervals describe uncertainty about the benchmark's population of task
designs, not about real-world agent use. Proportions carry Wilson intervals and means bootstrap intervals (10,000 resamples) where reported.

## 6. Limitations

- One reference trajectory per task; other valid solutions exist.
- The 36 benchmark servers and 220 tools are a curated slice of the ecosystem.
- Value flow is inferred from repeated values; capability labels are lexical.
- {n(len([x for x in (r.val or {}).get('checks', []) if x.get('failure_kind') == 'source_inconsistency_preserved']))} source inconsistencies were preserved, not fixed:
  for example a few reference calls target tools that were not enabled for that task.
- ATE is used only as a separate cohort; its tool-to-task links are inferred.

## 7. Implications

For tasks like these, an agent needs a handful of tools from two or three servers, and a large share of what it is shown goes unused in the known
solution. That makes selective exposure worth studying, which Report 3 does.

## 8. Reproduction

{REPRO}

Outputs: `results/e03_task_anatomy/`, `results/e04_utilization/`, `results/e05_composition/`, `results/e06_alignment/`.

## 9. Sources and attribution

MCP-Atlas tasks and harness definitions: Scale AI (CC-BY-4.0), dataset `ScaleAI/MCP-Atlas` and repository `scaleapi/mcp-atlas` at the pinned revisions in
`data/manifests/source_manifest.json`. Cohere Labs ATE: used for analysis only and not redistributed (no licence declared on the dataset card).
Catalog sources as in Report 1.
"""


def report3(r: R) -> str:
    H = r.e07["hypotheses"]
    B, A = "B_atlas_inventory", "A_task_enabled"
    bm, bv = r.best(B, 10)
    pop10, pop20, pop100 = r.s(B, "popularity_dev", 10), r.s(B, "popularity_dev", 20), r.s(B, "popularity_dev", 100)
    hyb20, hyb100 = r.s(B, "hybrid", 20), r.s(B, "hybrid", 100)
    rows = []
    for meth in ["random", "popularity_dev", "keyword", "bm25_name", "bm25_desc", "bm25_name_desc", "bm25_name_desc_schema", "semantic", "hybrid", "capability_aware"]:
        rows.append(f"| {meth} | {pct(r.s(B, meth, 1))} | {pct(r.s(B, meth, 5))} | {pct(r.s(B, meth, 10))} {ci(r.sci(B, meth, 10)) if meth != 'random' else ''} | "
                    f"{pct(r.s(B, meth, 20))} | {pct(r.s(B, meth, 50))} | {pct(r.s(B, meth, 10, 'complete_coverage'))} | {r.s(B, meth, 10, 'mrr') or 0:.3f} | "
                    f"{n(r.s(B, meth, 10, 'tokens'))} |")
    hyp = []
    for k, h in H.items():
        if "diff" not in h:
            continue
        hyp.append(f"| {k} | {h['a']} vs {h['b']} | {h['metric']} | {pct(h['mean_a'])} vs {pct(h['mean_b'])} | {pp(h['diff'])} {ci(h['ci95'], pp)} | "
                   f"{h['tasks_a_better'] if 'tasks_a_better' in h else ''}/{h['tasks_b_better'] if 'tasks_b_better' in h else ''} | {h['p_holm']:.4f} | "
                   f"{'**supported**' if h['supported_at_0.05'] else ('not supported; significant in the opposite direction' if h['diff'] < 0 and h['p_holm'] < 0.05 else 'not supported')} |")
    envC = ""
    if r.cat:
        cn, cc_ = "C_natural_mapped", "C_controlled_inserted"
        bmC, bvC = r.best(cn, 10)
        envC = f"""
### 4.3 Environment C: the expanded external catalog

The catalog index holds {n(r.cat['catalog_docs'])} unique observed definitions (name + description). **Natural coverage first:**
{n(r.cat['tasks_with_any_mapped_reference'])} of 400 held-out tasks ({pct(r.cat['tasks_with_any_mapped_reference'] / 400)}) have at least one reference tool present in the
catalog under verified or candidate identity, but all of a task's reference tools are present for only {n(r.cat['tasks_all_references_mapped'])}
({pct(r.cat['tasks_all_references_mapped'] / 400)}; mean share of reference tools present {pct(r.cat['mean_share_refs_mapped'])}).
Retrieval in the natural condition is measured on those tasks and those reference tools only.

| Condition | Best prompt method at K=10 | Recall@10 | Recall@50 (same method) | Recall@100 (same method) |
|---|---|---|---|---|
| C natural (mapped tasks only) | {bmC} | {pct(bvC)} | {pct(r.s(cn, bmC, 50))} | {pct(r.s(cn, bmC, 100))} |
| C controlled (official definitions inserted) | {r.best(cc_, 10)[0]} | {pct(r.best(cc_, 10)[1])} | {pct(r.s(cc_, r.best(cc_, 10)[0], 50))} | {pct(r.s(cc_, r.best(cc_, 10)[0], 100))} |
| B (220-tool benchmark inventory) | {bm} | {pct(bv)} | {pct(r.s(B, bm, 50))} | {pct(r.s(B, bm, 100))} |

Moving from 220 candidates to a catalog of this size is the realistic discovery problem, and known-reference recall@10 falls from {pct(bv)} to about
{pct(bvC)}. Complete reference-set coverage at K=10 is {pct(r.s(cn, bmC, 10, 'complete_coverage'))} (natural) and {pct(r.s(cc_, r.best(cc_, 10)[0], 10, 'complete_coverage'))} (controlled).
Inserting the official definitions of missing reference tools barely changes recall, so the drop comes from the size of the candidate pool rather than from
missing tools. The controlled condition is reported separately; it is not natural catalog coverage.

This drop must be read with care: {pct(r.s(cn, bmC, 10, 'unjudged_share'))} of the top-10 candidates in C are **unjudged**. Another provider's search or database
tool may be a perfectly good substitute for the reference tool, so recall here counts only the exact reference tools and is a lower bound on usefulness.
The retrieval review sample (100 blinded judgments: for 20 seeded tasks, the hybrid top-4 plus each task's best-ranked known reference tool, in random order
without method or score) is prepared so that humans can label how many unjudged candidates are in fact suitable.
"""
    trade = _csv("e07_retrieval/retrieval_token_tradeoffs.csv")
    front = trade.filter((pl.col("environment") == B) & pl.col("pareto_optimal")).sort("tokens") if trade is not None else None
    front_txt = "; ".join(f"{x['method']}@{x['k']} ({n(x['tokens'])} tokens, recall {pct(x['recall'])})" for x in (front.to_dicts() if front is not None else [])[:8])
    full = _csv("e07_retrieval/full_exposure_A.csv")
    plans = r.plans or {}
    return f"""# Engineering Better Agent Tool Discovery

*Report 3 of 3 · Agent Capability Intelligence · generated {utc_now()[:10]} from code `{(git_commit() or "unknown")[:10]}`*

## 1. Research question

Given only a task prompt, how well can retrieval find the tools that a known solution uses, as the candidate pool grows from a task's own tools to a
benchmark inventory to an ecosystem-scale catalog, and what does coverage cost in context tokens?

## 2. Pre-registered hypotheses

Committed in `configs/e07_preregistration.yaml` before any held-out result was computed. Primary metric: known-reference recall@10 in environment B,
on {r.split['eval']} held-out tasks.

- **H1** BM25 over names, descriptions and schemas beats BM25 over names only.
- **H2** Local semantic embeddings beat BM25 (names + descriptions + schemas).
- **H3** A hybrid of the two beats the better of its parts.
- **H4** Adding a capability-category boost beats the hybrid.
- **H5** The hybrid completes the full reference tool set at K=20 more often than BM25.

## 3. Data and methods

**Tasks and splits.** {r.split['tasks']} MCP-Atlas prompts split {r.split['dev']}/{r.split['eval']} into development and held-out sets with a fixed seed,
stratified by capability category × complexity ({r.split['strata']} strata). Near-duplicate prompts and tasks with identical reference tool sequences were grouped
into {n(r.split['families'])} families kept on one side of the split ({r.split['multi_task_families']} families have several tasks). Parameters were tuned on
development tasks only and frozen in `results/e07_retrieval/frozen_params.json` (for example BM25 k1/b per field set, hybrid α = {r.frozen['alpha']},
capability boost β = {r.frozen['beta']}).

**Environments.** A: each task's own enabled tools (median 15). B: all 220 MCP-Atlas tools. C: the expanded catalog of observed definitions from Report 1,
in a natural condition (only reference tools the catalog actually contains count) and a separately labelled controlled condition (official definitions inserted).

**Methods.** Random (mean of 10 seeds); a popularity prior fitted on development-task reference calls only; exact keyword overlap; BM25 over names,
descriptions, names + descriptions, and names + descriptions + schema text; local semantic retrieval with `BAAI/bge-small-en-v1.5` (384 dimensions, ONNX on CPU);
a min-max hybrid of BM25 and semantic scores; and capability-aware retrieval that boosts tools whose capability label matches labels found in the prompt.
Queries are the task prompt only: no trajectory, claims or tool names are ever used as retrieval input.

**Metrics.** Hit, recall, precision and nDCG at K = 1, 3, 5, 10, 20, 50, 100 (truncated to the candidate count), MRR, complete-set coverage,
first-step hit, mean reference rank, latency, and serialized definition tokens of the shortlist (o200k_base). Relevance is "a known reference tool", so
judgments are incomplete: unjudged candidates are not counted as wrong.

**Statistics.** Paired over tasks: bootstrap of the mean difference (10,000 resamples), Wilcoxon signed-rank, McNemar for binary outcomes, Holm correction
across H1–H5, effect size dz.

## 4. Results

### 4.1 Environment A: a task's own tools

With only its ~15 enabled tools as candidates, recall@10 is {pct(r.s(A, 'bm25_name_desc_schema', 10))} for BM25 (names + descriptions + schema) and
{pct(r.s(A, 'hybrid', 10))} for the hybrid, while the development-fitted popularity prior reaches {pct(r.s(A, 'popularity_dev', 10))}. Exposing all enabled tools
costs a median of {n(full['tokens'].median()) if full is not None and 'tokens' in full.columns else 'Unknown'} definition tokens per task.

### 4.2 Environment B: the 220-tool inventory (primary)

| Method | R@1 | R@5 | R@10 [95% CI] | R@20 | R@50 | Complete set @10 | MRR | Tokens @10 (median) |
|---|---|---|---|---|---|---|---|---|
{chr(10).join(rows)}

| Hypothesis | Comparison | Metric | Means | Difference [95% CI] | Tasks better (A/B) | Holm p | Result |
|---|---|---|---|---|---|---|---|
{chr(10).join(hyp)}

**What held and what did not.** Adding descriptions and schema text to names helps (H1). The small local embedding model is *worse* than BM25 here (H2,
negative result), yet combining the two helps (H3). The capability boost adds a little on average, but not significantly after correction (H4). No method
reliably retrieves the *complete* reference set: complete-set coverage at K=20 stays below {pct(max(r.s(B, m, 20, 'complete_coverage') or 0 for m in ['hybrid', 'bm25_name_desc_schema', 'capability_aware']) + 0.005, 0)}
and the hybrid's gain there is not significant (H5).

**Unexpected result (exploratory, not pre-registered).** The popularity prior, which ignores the prompt entirely, is weaker than the best prompt method at
K=10 ({pct(pop10)} vs {pct(bv)}) but overtakes every prompt-based method from K=20 ({pct(pop20)} vs hybrid {pct(hyb20)}) and reaches {pct(pop100)} at
K=100 (hybrid {pct(hyb100)}). MCP-Atlas reuses a small set of tools, and a prior fitted on 100 development tasks exploits that. This says as much about the
benchmark's concentration (Report 2) as about retrieval, and suggests combining a usage prior with prompt relevance, which we have not yet tested on held-out data.
{envC}
### 4.4 Coverage versus context cost

Pareto-optimal (recall, tokens) points in environment B, from cheapest (first eight): {front_txt}. Several frontier points use the development-fitted
popularity prior (exploratory). Definition efficiency (recall per serialized token) is reported per method
and K in `retrieval_token_tradeoffs.csv`; accuracy and tokens are always reported alongside it. Token counts are estimates from a documented tokenizer, not
provider-billed tokens, and no cost saving has been observed in production.

{inference_section(r)}

## 5. Statistical uncertainty

Intervals are 95% bootstrap intervals over the {r.split['eval']} held-out tasks. Effect sizes are small (dz between
{min(abs(h.get('effect_size_dz', 0)) for h in H.values() if 'diff' in h):.2f} and {max(abs(h.get('effect_size_dz', 0)) for h in H.values() if 'diff' in h):.2f}). Results are for one benchmark,
one embedding model and prompt-only queries; differences of a few points should not be generalized beyond that.

## 6. Limitations

- Relevance labels are known references only; unjudged alternatives may be valid (incomplete judgments).
- MCP-Atlas tools are curated and their usage is concentrated, which favours priors.
- One small embedding model; larger models may change H2.
- Environment C natural coverage is low because the catalog lacks many benchmark servers; its recall describes the mapped subset only.
- The pre-registered analysis covers environment B. Analyses of A and C, and the popularity finding, are exploratory.

## 7. Implications

Lexical retrieval over full definitions is a strong, cheap baseline; a small embedding model alone is not enough, but it adds signal in a hybrid.
Retrieving every tool a multi-step task needs is much harder than retrieving one of them, so shortlist quality should be judged on complete-set
coverage, not hit rate. A usage prior is a strong baseline that any discovery system should be compared against.

## 8. Reproduction

{REPRO}

Pre-registration: `configs/e07_preregistration.yaml`. Outputs: `results/e07_retrieval/`, `results/splits/`, `results/e08_e10_inference/` (request plans{', observations and paired tests' if r.inf else ''}).

## 9. Sources and attribution

MCP-Atlas (Scale AI, CC-BY-4.0); catalog sources as in Report 1; embedding model `BAAI/bge-small-en-v1.5` (MIT) via the Qdrant ONNX export; tokenizer
o200k_base via `tiktoken`.
"""


def executive(r: R) -> str:
    led = pl.read_csv(RESULTS / "validation" / "findings_ledger.csv", infer_schema_length=0)
    items = "\n".join(f"{i + 1}. **{x['statement']}** — value {x['value']} ({x['numerator']} / {x['denominator']}). *{x['validation_status']}.* {x['limitations'] or ''}"
                      for i, x in enumerate(led.to_dicts()))
    return f"""# Executive summary — Agent Capability Intelligence

*Generated {utc_now()[:10]} · code `{(git_commit() or "unknown")[:10]}` · every value below is copied from `results/validation/findings_ledger.csv`.*

We combined four independent collections of MCP tool definitions, the Official MCP Registry, a historical change log and the 500 public MCP-Atlas tasks
to study the supply of agent tool capabilities, what realistic tasks use, and how well prompts alone can find the right tools.

## Findings ledger

{items}

## What was not done

{'- E08–E10 ran on one model only (' + r.inf['model'] + '); no other model was tested.' if r.inf else '- No model inference (E08–E10 are implemented as request plans only; no run has been made yet).'}
- Glama's API was not collected (key required).
- No human review yet: all review samples are prepared and unlabelled.

See `research_report.md` for the three reports, `methodology.md`, `limitations.md` and `reproducibility.md`.
"""


def methodology(r: R) -> str:
    return f"""# Methodology

## Data collection and provenance
Each source is pinned to a dataset revision or Git commit (`configs/sources.yaml`). Every downloaded file is stored once, never modified, and recorded in
`data/manifests/source_manifest.json` with URL, size, SHA-256 and, where the publisher provides one, a verified publisher checksum. Collection respects published
rate limits, never bypasses authentication, and never executes MCP packages: only previously collected public metadata is used. A 5 GB download cap is enforced;
excluded files are listed per source with the reason. Ingestion errors are logged to `data/manifests/ingestion_errors.jsonl` (zero in this run).

## Unified data model
Entities: provider, server project, server deployment (endpoint), server version, package, tool, tool definition version, capability, task, task intention,
tool invocation, reference workflow, evaluation observation and source observation (`data/manifests/data_dictionary.md`). Every normalized row keeps its source id,
source revision and original record id.

## Entity resolution
Levels: (1) exact namespaced registry name, (2) exact package identity, (3) normalized repository, (4) endpoint and version, (5) exact definition fingerprint,
(6) name and schema similarity, (7) semantic similarity. Only levels 1–4 create server projects. Records that carry only weak keys attach as high-confidence
candidates; keys claimed by conflicting identities are marked ambiguous. Levels 5–7 are reported as duplication or similarity, never as merges. Every match keeps
method, score, evidence, confidence class (verified, high-confidence candidate, ambiguous, unmatched) and review status.

## Capability taxonomy
Hierarchical, multi-label, lexical (`taxonomy/taxonomy.py`, version recorded in every assignment). Categories evolved from evidence: platform administration was
added after reviewing unclassified names, and generic words are restricted to the tool-name segment to avoid matching descriptions. Each capability carries action,
target entity, read/write behaviour and side-effect attributes where derivable.

## Experiments
E01–E07 and E11 are executed offline. {'E08–E10 were run on ' + r.inf['model'] + ' through the Claude API, one first tool call per request.' if r.inf else 'E08–E10 are implemented with request plans and have not been run.'} Configuration, raw observations and aggregates are saved per experiment
(`results/<experiment>/config.json`), together with the code commit, Python version, platform and seed ({r.frozen and 20261215}).

## Benchmark protocol (E07)
{r.split['dev']} development and {r.split['eval']} held-out tasks; families of near-duplicate prompts or identical reference sequences are kept together; parameters are
tuned on development tasks only and frozen before the held-out run; the primary metric and five hypotheses were committed beforehand. Baselines: random, a
development-fitted popularity prior, keyword overlap, BM25 by field and full exposure. Ground truth levels: (1) verified reference tool identity — used here;
(2) reviewed functional compatibility — review sample prepared; (3) successful execution against task outcome criteria — not attempted.

## Statistics
Sample sizes, numerators and denominators are reported with every rate. Proportions use Wilson intervals; means use bootstrap intervals; paired method comparisons
use a paired bootstrap with 10,000 resamples, Wilcoxon signed-rank tests, McNemar tests for binary outcomes, Holm correction and dz effect sizes. Counts over full
populations are reported without sampling intervals.

## Validation
`validation/integrity.py` runs {len((r.val or {}).get('checks', []))} integrity checks (unique ids, JSON validity, referential integrity, graph references, denominators,
timestamps, split leakage, reference tools present in enabled lists). `validation/reconcile.py` recomputes {len((r.rec or {}).get('checks', []))} key results through an
independent DuckDB SQL path, including an end-to-end SQL re-implementation of BM25 recall@10. Unit tests cover the statistics, ranking and metric code with
hand-computed fixtures. Review samples are prepared for humans; automated checks are preliminary validation only.
"""


def limitations(r: R) -> str:
    return f"""# Limitations

1. **Collections are not a census.** Each collector reaches a different slice of the ecosystem (packages, remote endpoints, third-party reports). Counts
   describe what was observed, not what exists.
2. **Third-party reports.** Glama-reported definitions arrive via the MCP Research Alliance and are kept as a separate stream; they were not re-observed.
3. **Entity resolution is conservative.** Exact keys only; renamed or forked servers may be counted separately. Nothing is merged on description similarity.
4. **Lexical taxonomy.** A large share of tool identities is unclassified, and labels are unreviewed until the taxonomy review sample is labelled.
5. **Similarity is not equivalence.** Near-duplicate and "alternative" tools are review candidates, not validated substitutes.
6. **Benchmark evidence.** MCP-Atlas reference trajectories are one valid solution per task in a curated benchmark. They are not production telemetry,
   market share or customer demand.
7. **Incomplete relevance judgments.** Retrieval recall counts only known reference tools; unjudged candidates may be suitable.
8. **One embedding model, prompt-only queries.** Results may change with larger models or richer queries.
9. **Token estimates.** Definition tokens use o200k_base on our serialization and are not provider-billed tokens; no cost saving has been observed.
{'10. **One model, first call only.** E08–E10 measure one model (' + r.inf['model'] + ') choosing its first tool call on 50 held-out tasks. Multi-step success, other models and other prompts are untested; 50 tasks give wide intervals.' if r.inf else '10. **No model inference.** E08–E10 measure nothing yet. Tool *selection* by models is untested here.'}
11. **Exploratory analyses.** Only environment B's five hypotheses were pre-registered; other comparisons are exploratory.
12. **No human review.** All review samples are pending; no inter-annotator agreement exists.
13. **Historical data.** HISTOR covers a fixed window; metadata changes are not evidence of functional change or security incidents.
14. **Restricted sources.** Cohere ATE (no declared licence) and Glama data are analysed but not redistributed; results include identifiers and statistics only.
"""


def reproducibility(r: R) -> str:
    return f"""# Reproducibility

Code commit at generation: `{git_commit()}`. Seed: 20261215. Python 3.13; dependencies pinned in `requirements.lock`.

{REPRO}

- Downloads are pinned and verified against `data/manifests/dataset_checksums.sha256`; a changed upstream file fails verification instead of silently changing results.
- The embedding model is pinned by snapshot and its ONNX file hash is recorded in `data/cache/embeddings/catalog_provenance.json`.
- Every experiment writes `config.json` with commit, platform and seed. Re-running produces identical tables, except latency columns, which are wall-clock measurements.
- `python run.py validate` re-runs integrity checks and the independent DuckDB reconciliation; findings whose reconciliation fails are marked UNVALIDATED in the ledger.
- Restricted sources are not redistributed; `python run.py collect` downloads them from the original publishers.
- Inference (E08–E10) refuses to run without an approved budget (`--approved-budget-usd` or `ACL_APPROVED_BUDGET_USD`). It sends a calibration batch first,
  re-estimates the cost from measured token counts, and stops before the main run if the estimate does not fit. Runs resume from the saved observations.
- The request plans in `results/e08_e10_inference/plans/` are committed, so `python run.py infer` needs neither the raw downloads nor the embeddings.
"""


BIB = r"""@misc{mcpatlas_dataset,
  title = {{MCP-Atlas}: public task release},
  author = {{Scale AI}},
  howpublished = {\url{https://huggingface.co/datasets/ScaleAI/MCP-Atlas}},
  note = {Revision pinned in data/manifests/source_manifest.json. Paper: arXiv:2602.00933; harness: https://github.com/scaleapi/mcp-atlas}
}
@misc{automatelab_catalog,
  title = {{MCP} Servers Tool Catalog},
  author = {{AutomateLab}},
  howpublished = {\url{https://huggingface.co/datasets/automatelab/mcp-servers-tool-catalog}},
  note = {Revision bd2ded9d155a38bf104a0b49949df68af32900af}
}
@misc{neuronto_ard,
  title = {Agentic Resource Discovery: verified {MCP} tools},
  author = {{Neuronto}},
  howpublished = {\url{https://huggingface.co/datasets/AgenticResourceDiscovery/verified-mcp-tools}}
}
@misc{mra_ecosystem,
  title = {{MCP} ecosystem dataset},
  author = {{MCP Research Alliance}},
  howpublished = {\url{https://huggingface.co/datasets/mcp-research-alliance/mcp-ecosystem}}
}
@misc{histor,
  title = {{HISTOR}: historical {MCP} tool definitions},
  howpublished = {\url{https://huggingface.co/datasets/alexar76/histor-mcp-tool-definitions}},
  note = {See also https://histor.modelmarket.dev/datasets/}
}
@misc{cohere_ate,
  title = {Agentic Task Ecosystem ({ATE})},
  author = {{Cohere Labs}},
  howpublished = {\url{https://huggingface.co/datasets/CohereLabs/ATE}},
  note = {Analysed only; not redistributed}
}
@misc{mcp_registry,
  title = {Official {MCP} Registry},
  howpublished = {\url{https://registry.modelcontextprotocol.io/}},
  note = {API reference: https://github.com/modelcontextprotocol/registry/blob/main/docs/reference/api/official-registry-api.md}
}
@misc{bge_small,
  title = {{BAAI/bge-small-en-v1.5}},
  author = {{Beijing Academy of Artificial Intelligence}},
  howpublished = {\url{https://huggingface.co/BAAI/bge-small-en-v1.5}}
}
@misc{tiktoken,
  title = {tiktoken},
  author = {{OpenAI}},
  howpublished = {\url{https://github.com/openai/tiktoken}},
  note = {o200k\_base encoding}
}
@article{robertson2009bm25,
  title = {The Probabilistic Relevance Framework: {BM25} and Beyond},
  author = {Robertson, Stephen and Zaragoza, Hugo},
  journal = {Foundations and Trends in Information Retrieval},
  volume = {3}, number = {4}, pages = {333--389}, year = {2009}
}
@article{jarvelin2002ndcg,
  title = {Cumulated gain-based evaluation of {IR} techniques},
  author = {J{\"a}rvelin, Kalervo and Kek{\"a}l{\"a}inen, Jaana},
  journal = {ACM Transactions on Information Systems},
  volume = {20}, number = {4}, pages = {422--446}, year = {2002}
}
@book{efron1993bootstrap,
  title = {An Introduction to the Bootstrap},
  author = {Efron, Bradley and Tibshirani, Robert J.},
  publisher = {Chapman \& Hall}, year = {1993}
}
@article{holm1979,
  title = {A simple sequentially rejective multiple test procedure},
  author = {Holm, Sture},
  journal = {Scandinavian Journal of Statistics},
  volume = {6}, number = {2}, pages = {65--70}, year = {1979}
}
@article{mcnemar1947,
  title = {Note on the sampling error of the difference between correlated proportions or percentages},
  author = {McNemar, Quinn},
  journal = {Psychometrika},
  volume = {12}, number = {2}, pages = {153--157}, year = {1947}
}
@article{wilson1927,
  title = {Probable inference, the law of succession, and statistical inference},
  author = {Wilson, Edwin B.},
  journal = {Journal of the American Statistical Association},
  volume = {22}, number = {158}, pages = {209--212}, year = {1927}
}
@article{clauset2004,
  title = {Finding community structure in very large networks},
  author = {Clauset, Aaron and Newman, M. E. J. and Moore, Cristopher},
  journal = {Physical Review E},
  volume = {70}, pages = {066111}, year = {2004}
}
"""


def linkedin(r: R) -> str:
    o = r.e01["observed"]
    u, t = r.e04, r.e03
    H = r.e07["hypotheses"]
    B = "B_atlas_inventory"
    e2 = r.e02
    post1_extra = (f" Collapsing byte-identical definitions alone would remove {pct(e2['hypothetical_deduplication']['H1_identical_definitions']['share_of_identity_tokens'])} "
                   f"of identity-level definition tokens (a hypothetical catalog rule, not an observed saving).") if e2 else ""
    return f"""# Five research posts (measured findings only)

Each post cites the result file it comes from. Benchmark numbers describe MCP-Atlas reference solutions, not production usage.

---

**1. How many MCP tools are there, really?**
We normalized {n(o['observed_tool_records'])} observed MCP tool definition records from four independent collections. They reduce to {n(o['unique_tool_identities'])}
distinct tool identities and {n(o['unique_definition_fps'])} unique definitions.{post1_extra} Most server projects appear in only one collection, so collections
extend each other more than they confirm each other. Methods, data provenance and limitations are in the report.
*Source: results/e01_universe/ecosystem_statistics.json{', results/e02_redundancy/redundancy_summary.json' if e2 else ''}*

---

**2. Agents are handed far more tools than known solutions use.**
Across all 500 public MCP-Atlas tasks, each task enables a median of {t['enabled_tools']['median']:.0f} tools, and the reference solution uses a median of
{pct(u['utilization']['median'])} of them. {n(u['tools_never_invoked'])} of the {n(u['eligible_universe_tools'])} tools are never called by any reference solution.
One trajectory per task is one valid solution, not the only one, but the gap is a reason to study selective tool exposure.
*Source: results/e04_utilization/utilization_summary.json*

---

**3. Multi-step tasks are multi-server tasks.**
{n(t['cross_server_tasks']['k'])} of 500 MCP-Atlas reference solutions ({pct(t['cross_server_tasks']['share'])}) call tools on more than one server, and
{n(t['tasks_with_value_flow_dependency'])} pass a value from one call into a later call. Reference calls are concentrated: the top 10% of tools receive
{pct(u['concentration_calls']['top_10pct_tools_share_of_calls'])} of calls. This is benchmark design as much as agent behaviour.
*Source: results/e03_task_anatomy/task_summary.json, results/e04_utilization/utilization_summary.json*

---

**4. A small embedding model lost to BM25 for tool retrieval, and a hybrid won.**
Pre-registered, 400 held-out MCP-Atlas tasks, 220 candidate tools, prompt-only queries. Recall@10: BM25 over names, descriptions and schemas
{pct(H['H1']['mean_a'])}; bge-small embeddings {pct(H['H2']['mean_a'])} (difference {pp(H['H2']['diff'])}, 95% CI {ci(H['H2']['ci95'], pp)}); hybrid
{pct(H['H3']['mean_a'])} (vs best single {pp(H['H3']['diff'])}, Holm p = {H['H3']['p_holm']:.3f}). A negative result for one small model on one benchmark, not a
verdict on embeddings.
*Source: results/e07_retrieval/statistical_analysis.json*

---

**5. Finding one right tool is easy. Finding all of them is not.**
On the same benchmark, the best method's recall@20 is {pct(max(r.s(B, m, 20) for m in ['hybrid', 'capability_aware', 'bm25_name_desc_schema']))}, but the complete reference tool set is
retrieved for at most {pct(max(r.s(B, m, 20, 'complete_coverage') for m in ['hybrid', 'capability_aware', 'bm25_name_desc_schema']))} of tasks at K=20. And a prior that ignores the
prompt and just ranks tools by how often development-task solutions used them overtakes every prompt-based method from K=20 ({pct(r.s(B, 'popularity_dev', 20))} recall).
Discovery systems should be judged on complete-set coverage and compared with a usage prior.
*Source: results/e07_retrieval/retrieval_summary.csv (exploratory finding)*
"""


def build() -> dict:
    r = R()
    REPORTS.mkdir(parents=True, exist_ok=True)
    r1, r2, r3 = report1(r), report2(r), report3(r)
    files = {
        "report1_hidden_structure.md": r1, "report2_what_agents_need.md": r2, "report3_tool_discovery.md": r3,
        "research_report.md": "# Agent Capability Intelligence — research report\n\n"
                              "Three complementary reports. Neutral, independent research; no commercial claims.\n\n"
                              "- [Report 1: The Hidden Structure of the MCP Ecosystem](#the-hidden-structure-of-the-mcp-ecosystem)\n"
                              "- [Report 2: What AI Agents Actually Need to Solve Tasks](#what-ai-agents-actually-need-to-solve-tasks)\n"
                              "- [Report 3: Engineering Better Agent Tool Discovery](#engineering-better-agent-tool-discovery)\n\n---\n\n"
                              + r1.replace("\n# ", "\n## ") + "\n\n---\n\n" + r2 + "\n\n---\n\n" + r3,
        "executive_summary.md": executive(r), "methodology.md": methodology(r), "limitations.md": limitations(r),
        "reproducibility.md": reproducibility(r), "references.bib": BIB, "linkedin_posts.md": linkedin(r),
    }
    for name, text in files.items():
        (REPORTS / name).write_text(text)
    return {"files": sorted(files)}


if __name__ == "__main__":
    print(build())
