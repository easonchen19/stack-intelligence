# Agent Capability Intelligence — research report

Three complementary reports. Neutral, independent research; no commercial claims.

- [Report 1: The Hidden Structure of the MCP Ecosystem](#the-hidden-structure-of-the-mcp-ecosystem)
- [Report 2: What AI Agents Actually Need to Solve Tasks](#what-ai-agents-actually-need-to-solve-tasks)
- [Report 3: Engineering Better Agent Tool Discovery](#engineering-better-agent-tool-discovery)

---

# The Hidden Structure of the MCP Ecosystem

*Report 1 of 3 · Agent Capability Intelligence · generated 2026-12-16 from code `13e76f0712`*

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
as separate streams), and HISTOR's per-version definitions for 74 servers.
The Official MCP Registry (357,823 server-version records) is used only as an
identity reference: a listing is not a captured tool definition. Cohere ATE tool rows were extracted from documentation, not introspected, and are excluded from
"observed" counts. Every file is pinned and SHA-256 verified; see the source table at the end.

**Normalization.** A *tool identity* is (server project, tool name). Server projects are formed by exact matching on namespaced registry name, package
identity, normalized repository and remote endpoint, never on description similarity. A *definition fingerprint* hashes the canonical JSON of name,
description and input schema. Definition length is counted with the o200k_base tokenizer on a compact serialization. Capabilities come from a
versioned, multi-label lexical taxonomy (`act-2026.12.1`, 20 categories) applied to names and descriptions.

**Baseline for comparison.** Raw record counts as advertised or as downloaded.

## 4. Results

### 4.1 Size after normalization (E01)

| Quantity | Count |
|---|---|
| Tool records across all collected sources | 1,023,857 |
| Observed tool definition records (introspected or third-party reported) | 327,346 |
| Unique tool identities | 294,839 |
| Unique definitions (exact fingerprint) | 281,954 |
| Unique tool names | 202,051 |
| Server projects with at least one observed tool | 19,873 |
| Providers with at least one observed tool | 15,307 |
| Registry projects with at least one observed tool | 5,950 of 95,423 (6.2%) |

A server project exposes a median of 7 tools (p90 33, p99 100, maximum 1,220). A unique definition costs a median of
117 tokens (p90 335, p99 1007); the distribution is long-tailed, with a maximum of 18,176 tokens.

**Coverage overlap is low (R1c supported descriptively).** 17,786 of 19,873 server projects (89.5%) were observed by exactly one stream.
The largest single-stream groups are mra_glama_reported (10,923), mra_probe (4,751), neuronto_ard (1,923).
Only 6.2% of registry projects have any observed tool definition in these collections, so registry
size is a poor proxy for the observable tool supply.

**Schema completeness varies by collector.** The share of parameters with a description ranges from
60.2% to 86.7% across streams.
Output schemas appear in 23.9% of Glama-reported definitions but
0.0% of Neuronto's, which more likely reflects what each collector records than what servers provide.

**What the classified universe looks like.** The largest categories by observed identities are
Productivity (21,649), Agent and workflow automation (19,116), Commerce (18,405), Scientific research (17,284), Infrastructure operations (16,785). The lexical taxonomy leaves 45.7% of identities
unclassified; category shares therefore describe the classified part, and the 100-item taxonomy review sample is pending.

### 4.2 How much of the abundance is duplication? (E02)

Three different things are often called "duplicates". We measured them separately.

1. **Repeat observations of the same tool.** 32,507 of the 327,346 observed records re-observe an identity that was already seen;
   28,605 identities were seen by two or more streams, and 7,184 had a different definition in different observations.
2. **Byte-identical definitions under different tools.** After keeping one definition per identity (294,839 identities; the
   1,349 without a usable schema have no fingerprint and are left out of this comparison),
   12,791 definitions are shared by two or more identities, covering 31,419 identities
   (10.7%). 10,661 of them are shared across two or more providers
   (26,064 identities). That pattern is consistent with forks, templates and re-published servers rather than independent
   implementations, but we did not verify the cause.
   The top 1% of shared definitions account for 6.7% of the identities in shared definitions.
   The largest groups contain 48 identities each (for example `generate_llms_txt`) from a single provider,
   i.e. one publisher repeating the same tool across many server projects. Counting by identity uses one definition per identity
   (274,862 unique), so this figure differs from the record-level count in 4.1.
3. **Similar but not identical definitions.** Within 22,442 groups of tools that share a normalized name but differ in definition,
   we scored 861,379 cross-project pairs (855,280 cross-provider; 74 very large groups were sampled
   deterministically to 80 members). Median description token Jaccard is 0.09 and median parameter-name Jaccard is
   0.00; median embedding cosine is 0.75. Sharing a tool name is therefore weak evidence of
   sharing a function: most same-name pairs describe and parameterize their tools quite differently.

**Hypothetical token reduction.** If a catalog kept one copy of each identical definition (rule H1), 5.6% of the
identity-level definition tokens (2,807,172 of 50,355,501) would disappear. Merging near-duplicates as well (rule H2)
removes a further share that depends on the threshold:

| H2 threshold (description and parameter Jaccard) | Pairs | Clusters | Cross-provider clusters | Extra share of tokens |
|---|---|---|---|---|
| Jaccard ≥ 0.8 | 10,070 | 2,829 | 2,592 | 1.75% |
| Jaccard ≥ 0.9 | 8,503 | 2,412 | 2,224 | 1.48% |
| Jaccard ≥ 0.95 | 8,171 | 2,321 | 2,150 | 1.41% |

These are hypothetical rules applied to a catalog, not observed savings: no agent loads the whole catalog, and H2 thresholds are not yet
validated (the 150-pair equivalence review sample is prepared but unlabelled). Similarity is not functional equivalence.

### 4.3 Summary against the hypotheses

- **R1a supported:** 327,346 observed records reduce to 294,839 identities and 281,954 unique definitions.
- **R1b:** supported: 12,791 definitions are shared by two or more identities.
- **R1c supported descriptively:** most projects appear in one stream only, under exact identity matching.

### 4.4 The catalog does not stand still (E11)

HISTOR logged 292,110 tool-set change events between 2026-09-24 and 2026-12-07.
Of 67,597 servers observed at least twice, 26,054
(38.5%) changed their tool set at least once, and 88.8% of change events
happened without a change in the server's declared version. Field-level modifications were mostly descriptions (903,120) rather than input
schemas (362,799) or output schemas (102,776); the median description edit changed 1.8%
of the original length. Change is concentrated: among servers observed for 30 days or more the median rate is 0
changes per 30 days, but the 95th percentile is 15.5.

For the 9 MCP-Atlas servers with several historical versions, swapping in each historical definition
changed a reference tool's BM25 rank for 12.3% of task-tool pairs (median absolute change
0, 95th percentile 4).
A metadata change is not evidence of a functional change or a security incident.

## 5. Statistical uncertainty

These are counts over the collected populations, not samples, so sampling confidence intervals would mislead. The uncertainty is in measurement:
entity resolution (exact keys only; 263,084 projects from 703,549 server records),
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

```bash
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
```

Outputs: `results/e01_universe/`, `results/e02_redundancy/`, `results/e11_evolution/`. Figures: `reports/figures/fig01_*`, `fig02_*`, `fig09_*`.

## 9. Sources and attribution

| Source | Publisher | Revision | Licence | Redistribution | Collected records used |
|---|---|---|---|---|---|
| Scale AI MCP-Atlas (public 500-task release) | Scale AI | `8c563b55d7c9` | CC-BY-4.0 | allowed_with_attribution | 220 tool records |
| AutomateLab MCP Servers Tool Catalog (original snapshot used by the prior study) | AutomateLab | `bd2ded9d155a` | CC-BY-4.0 | allowed_with_attribution | 9,971 tool records |
| Neuronto Agentic Resource Discovery - Verified MCP Tools | Neuronto | `8356c9079b9a` | CC-BY-4.0 | allowed_with_attribution | 31,411 tool records |
| Cohere Labs Agentic Task Ecosystem (ATE) | Cohere Labs | `4b567ba98acc` | Not declared on the dataset card (HF license field empty). Used for analysis only; not redistributed. | not_allowed | 696,291 tool records |
| MCP Research Alliance Ecosystem Dataset (selected tables) | MCP Research Alliance | `0acd74c68f8f` | CC-BY-4.0 | allowed_with_attribution | 284,845 tool records |
| Glama MCP Directory API | Glama | `n/a` | Glama API Data License (attribution and linking required) | not_allowed | not collected: Directory read endpoints require a Glama account API key (Bearer). Data is licen |
| HISTOR - MCP tool definitions and how they change (selected files) | alexar76 / histor.modelmarket.dev | `00da0b27a8e7` | CC-BY-4.0 | allowed_with_attribution | 135,611 server records |
| Official MCP Registry (v0 API) | Model Context Protocol project | `api-snapshot` | Registry metadata; see https://github.com/modelcontextprotocol/registry (MIT for code). Publisher-supplied fields. | identifiers_only | 357,823 server records |
| HISTOR API - tool sets for MCP-Atlas harness packages (bounded fetch) | alexar76 / histor.modelmarket.dev | `content-addr` | CC-BY-4.0 | allowed_with_attribution | 1,119 tool records |


---

# What AI Agents Actually Need to Solve Tasks

*Report 2 of 3 · Agent Capability Intelligence · generated 2026-12-16 from code `13e76f0712`*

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

All 500 public MCP-Atlas tasks: prompt, enabled tools, reference trajectory with arguments and ground-truth claims; official tool definitions
were recovered from the benchmark harness repository at a pinned commit. Utilization = unique reference tools invoked ÷ unique enabled tools, per task.
The eligible tool universe is all 220 tools in the release, including the 114 that no reference solution calls. Graphs use a
task-level support threshold of 5 tasks. Value-flow dependencies are inferred when a value returned by one call appears in a later
call's arguments. Supply alignment maps each reference tool to the observed catalog of Report 1 by server identity plus exact upstream tool name.
The 18,796 Cohere ATE occupational task statements are a separate comparison cohort; ATE's tool-to-task links are inferred matches,
not executions.

**Baselines.** For concentration, uniform use of all tools (Gini 0); for co-occurrence, independence (lift 1).

## 4. Results

### 4.1 Anatomy of 500 tasks (E03)

| Per task | Median | p90 | Max |
|---|---|---|---|
| Enabled tools | 15 | 17 | 37 |
| Enabled servers | 5 | 8 | 13 |
| Reference calls | 5 | 6.1 | 17 |
| Unique reference tools | 4 | 5 | 8 |
| Unique reference servers | 2 | 3 | 5 |
| Ground-truth claims | 3 | 6 | 23 |

**R2c supported.** 495 of 500 tasks (99.0%, Wilson 95% CI
[97.7%, 99.6%]) call tools on more than one server. This reflects how the benchmark was built as much as how agents work.
436 tasks have at least one inferred value-flow dependency, 226 repeat a call to the same tool,
and only 1 contains parallel calls. Complexity classes: complex 206, moderate 292, simple 2.

The most common capability categories in reference solutions are information_retrieval (254 tasks), productivity (172 tasks), software_engineering (146 tasks), scientific_research (132 tasks), geographic_intelligence (107 tasks), data_analytics (95 tasks) (a task can count in several).

### 4.2 Utilization and concentration (E04)

**R2a supported.** The median task's known solution uses 26.7% of its enabled tools (mean 27.2%,
95% bootstrap CI [26.6%, 27.8%]; p10 20.0%, p90 35.7%).
A low share does not mean the other tools were useless: a different valid solution could use them.

**R2b supported.** Of 2,423 reference calls, the top 5% of tools receive 33.3%, the top 10%
55.0% and the top 20% 82.6% (Gini 0.777, normalized entropy
0.774). 114 of 220 tools (51.8%) are never called.
Exposure is much less concentrated (Gini 0.451), and how often a tool is exposed correlates with how often it is called
(Spearman ρ = 0.753, n = 220), so part of the call concentration follows from the benchmark's exposure design.

### 4.3 Composition (E05)

166 tool pairs, 121 capability-category pairs and 65 server pairs
co-occur in at least 5 tasks. The tool co-occurrence graph has 65 tools and 166 edges and splits into
6 communities (greedy modularity, Q = 0.663). Of 1,923 consecutive-call transitions,
306 repeat the same tool and 967 coincide with an inferred value flow on the same pair.
Transitions are chronological; they are not proof of a causal dependency. There are 249 distinct capability-category
combinations; the most frequent are database_operations+information_retrieval (22 tasks), geographic_intelligence+information_retrieval (21 tasks), information_retrieval+productivity (14 tasks), productivity+specialized_data (13 tasks), information_retrieval+media_processing+specialized_data (10 tasks).

### 4.4 Supply–demand alignment (E06)

Of the 106 distinct tools that reference solutions call, 47 map to a verified identity in the observed catalog,
23 to a high-confidence candidate, 17 belong to a matched server whose tool was not observed,
and 19 belong to servers we could not find. Weighted by calls: 51.2% verified,
26.5% candidate. 89 tasks have every reference tool verified and
245 have every one at least a candidate.

All 37 capabilities that reference solutions need have observed supply (zero capabilities without supply), with a median of
926 providers offering a tool with the same capability label. That number counts potential alternatives under a lexical
label; it is not a count of validated substitutes. Benchmark-relative gaps are not claims about market demand.

**Potential alternatives (unvalidated, Level 2 review pending).** For each reference tool we counted other providers whose observed tools share its capability
label and whose name + description embedding is close to it. The count falls quickly as the similarity threshold rises:

| Embedding cosine | Reference tools with ≥1 candidate | Median candidate providers | p90 |
|---|---|---|---|
| ≥ 0.7 | 103 of 106 | 61.5 | 221.0 |
| ≥ 0.8 | 89 of 106 | 4.0 | 39.5 |
| ≥ 0.9 | 48 of 106 | 0.0 | 5.0 |

Cosine similarity from a small embedding model is a screening signal. It does not establish that two tools accept the same inputs, return the same
outputs or are interchangeable for a task.

## 5. Statistical uncertainty

All 500 public tasks are analysed (no sampling within the release), so intervals describe uncertainty about the benchmark's population of task
designs, not about real-world agent use. Proportions carry Wilson intervals and means bootstrap intervals (10,000 resamples) where reported.

## 6. Limitations

- One reference trajectory per task; other valid solutions exist.
- The 36 benchmark servers and 220 tools are a curated slice of the ecosystem.
- Value flow is inferred from repeated values; capability labels are lexical.
- 3 source inconsistencies were preserved, not fixed:
  for example a few reference calls target tools that were not enabled for that task.
- ATE is used only as a separate cohort; its tool-to-task links are inferred.

## 7. Implications

For tasks like these, an agent needs a handful of tools from two or three servers, and a large share of what it is shown goes unused in the known
solution. That makes selective exposure worth studying, which Report 3 does.

## 8. Reproduction

```bash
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
```

Outputs: `results/e03_task_anatomy/`, `results/e04_utilization/`, `results/e05_composition/`, `results/e06_alignment/`.

## 9. Sources and attribution

MCP-Atlas tasks and harness definitions: Scale AI (CC-BY-4.0), dataset `ScaleAI/MCP-Atlas` and repository `scaleapi/mcp-atlas` at the pinned revisions in
`data/manifests/source_manifest.json`. Cohere Labs ATE: used for analysis only and not redistributed (no licence declared on the dataset card).
Catalog sources as in Report 1.


---

# Engineering Better Agent Tool Discovery

*Report 3 of 3 · Agent Capability Intelligence · generated 2026-12-16 from code `13e76f0712`*

## 1. Research question

Given only a task prompt, how well can retrieval find the tools that a known solution uses, as the candidate pool grows from a task's own tools to a
benchmark inventory to an ecosystem-scale catalog, and what does coverage cost in context tokens?

## 2. Pre-registered hypotheses

Committed in `configs/e07_preregistration.yaml` before any held-out result was computed. Primary metric: known-reference recall@10 in environment B,
on 400 held-out tasks.

- **H1** BM25 over names, descriptions and schemas beats BM25 over names only.
- **H2** Local semantic embeddings beat BM25 (names + descriptions + schemas).
- **H3** A hybrid of the two beats the better of its parts.
- **H4** Adding a capability-category boost beats the hybrid.
- **H5** The hybrid completes the full reference tool set at K=20 more often than BM25.

## 3. Data and methods

**Tasks and splits.** 500 MCP-Atlas prompts split 100/400 into development and held-out sets with a fixed seed,
stratified by capability category × complexity (32 strata). Near-duplicate prompts and tasks with identical reference tool sequences were grouped
into 429 families kept on one side of the split (49 families have several tasks). Parameters were tuned on
development tasks only and frozen in `results/e07_retrieval/frozen_params.json` (for example BM25 k1/b per field set, hybrid α = 0.5,
capability boost β = 0.2).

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

With only its ~15 enabled tools as candidates, recall@10 is 81.5% for BM25 (names + descriptions + schema) and
72.8% for the hybrid, while the development-fitted popularity prior reaches 94.6%. Exposing all enabled tools
costs a median of 3,108 definition tokens per task.

### 4.2 Environment B: the 220-tool inventory (primary)

| Method | R@1 | R@5 | R@10 [95% CI] | R@20 | R@50 | Complete set @10 | MRR | Tokens @10 (median) |
|---|---|---|---|---|---|---|---|---|
| random | 0.4% | 2.3% | 4.5%  | 9.0% | 22.8% | 0.0% | 0.075 | 2,642 |
| popularity_dev | 2.6% | 12.4% | 23.0% [20.5%, 25.7%] | 44.0% | 82.5% | 0.0% | 0.248 | 2,740 |
| keyword | 3.6% | 12.6% | 20.5% [18.3%, 22.9%] | 32.4% | 51.7% | 1.5% | 0.254 | 5,242 |
| bm25_name | 5.4% | 17.0% | 21.8% [19.2%, 24.5%] | 27.1% | 44.4% | 1.8% | 0.302 | 1,828 |
| bm25_desc | 5.0% | 16.5% | 24.6% [22.1%, 27.1%] | 31.0% | 51.0% | 1.8% | 0.315 | 4,576 |
| bm25_name_desc | 5.5% | 16.9% | 25.5% [22.9%, 28.2%] | 33.4% | 51.6% | 2.5% | 0.322 | 4,463 |
| bm25_name_desc_schema | 5.6% | 17.1% | 25.3% [22.8%, 27.8%] | 34.9% | 55.2% | 2.5% | 0.333 | 5,032 |
| semantic | 5.2% | 15.1% | 21.4% [19.0%, 23.8%] | 29.2% | 42.3% | 2.0% | 0.304 | 2,952 |
| hybrid | 7.6% | 19.9% | 27.6% [24.9%, 30.3%] | 37.2% | 51.7% | 3.2% | 0.398 | 4,908 |
| capability_aware | 8.2% | 20.9% | 28.7% [26.0%, 31.4%] | 36.3% | 51.8% | 4.2% | 0.415 | 4,551 |

| Hypothesis | Comparison | Metric | Means | Difference [95% CI] | Tasks better (A/B) | Holm p | Result |
|---|---|---|---|---|---|---|---|
| H1 | bm25_name_desc_schema vs bm25_name | recall@10 | 25.3% vs 21.8% | +3.4 pts [+1.0 pts, +5.8 pts] | 131/64 | 0.0198 | **supported** |
| H2 | semantic vs bm25_name_desc_schema | recall@10 | 21.4% vs 25.3% | -3.9 pts [-6.2 pts, -1.5 pts] | 71/127 | 0.0040 | not supported; significant in the opposite direction |
| H3 | hybrid vs bm25_name_desc_schema | recall@10 | 27.6% vs 25.3% | +2.3 pts [+0.8 pts, +3.9 pts] | 70/46 | 0.0128 | **supported** |
| H4 | capability_aware vs hybrid | recall@10 | 28.7% vs 27.6% | +1.1 pts [-0.0 pts, +2.2 pts] | 31/20 | 0.1172 | not supported |
| H5 | hybrid vs bm25_name_desc_schema | complete_coverage@20 | 6.5% vs 5.0% | +1.5 pts [-0.8 pts, +3.8 pts] | 13/7 | 0.2632 | not supported |

**What held and what did not.** Adding descriptions and schema text to names helps (H1). The small local embedding model is *worse* than BM25 here (H2,
negative result), yet combining the two helps (H3). The capability boost adds a little on average, but not significantly after correction (H4). No method
reliably retrieves the *complete* reference set: complete-set coverage at K=20 stays below 7%
and the hybrid's gain there is not significant (H5).

**Unexpected result (exploratory, not pre-registered).** The popularity prior, which ignores the prompt entirely, is weaker than the best prompt method at
K=10 (23.0% vs 28.7%) but overtakes every prompt-based method from K=20 (44.0% vs hybrid 37.2%) and reaches 97.1% at
K=100 (hybrid 66.8%). MCP-Atlas reuses a small set of tools, and a prior fitted on 100 development tasks exploits that. This says as much about the
benchmark's concentration (Report 2) as about retrieval, and suggests combining a usage prior with prompt relevance, which we have not yet tested on held-out data.

### 4.3 Environment C: the expanded external catalog

The catalog index holds 277,529 unique observed definitions (name + description). **Natural coverage first:**
384 of 400 held-out tasks (96.0%) have at least one reference tool present in the
catalog under verified or candidate identity, but all of a task's reference tools are present for only 191
(47.8%; mean share of reference tools present 76.5%).
Retrieval in the natural condition is measured on those tasks and those reference tools only.

| Condition | Best prompt method at K=10 | Recall@10 | Recall@50 (same method) | Recall@100 (same method) |
|---|---|---|---|---|
| C natural (mapped tasks only) | capability_aware | 4.5% | 7.5% | 8.6% |
| C controlled (official definitions inserted) | capability_aware | 4.5% | 7.1% | 8.4% |
| B (220-tool benchmark inventory) | capability_aware | 28.7% | 51.8% | 67.1% |

Moving from 220 candidates to a catalog of this size is the realistic discovery problem, and known-reference recall@10 falls from 28.7% to about
4.5%. Complete reference-set coverage at K=10 is 0.3% (natural) and 0.0% (controlled).
Inserting the official definitions of missing reference tools barely changes recall, so the drop comes from the size of the candidate pool rather than from
missing tools. The controlled condition is reported separately; it is not natural catalog coverage.

This drop must be read with care: 98.4% of the top-10 candidates in C are **unjudged**. Another provider's search or database
tool may be a perfectly good substitute for the reference tool, so recall here counts only the exact reference tools and is a lower bound on usefulness.
The retrieval review sample (100 blinded judgments: for 20 seeded tasks, the hybrid top-4 plus each task's best-ranked known reference tool, in random order
without method or score) is prepared so that humans can label how many unjudged candidates are in fact suitable.

### 4.4 Coverage versus context cost

Pareto-optimal (recall, tokens) points in environment B, from cheapest (first eight): popularity_dev@1 (142 tokens, recall 2.6%); bm25_name@1 (171 tokens, recall 5.4%); popularity_dev@3 (217 tokens, recall 7.7%); popularity_dev@5 (414 tokens, recall 12.4%); bm25_name@3 (512 tokens, recall 13.2%); bm25_name@5 (852 tokens, recall 17.0%); bm25_name@10 (1,828 tokens, recall 21.8%); popularity_dev@10 (2,740 tokens, recall 23.0%). Several frontier points use the development-fitted
popularity prior (exploratory). Definition efficiency (recall per serialized token) is reported per method
and K in `retrieval_token_tradeoffs.csv`; accuracy and tokens are always reported alongside it. Token counts are estimates from a documented tokenizer, not
provider-billed tokens, and no cost saving has been observed in production.

### 4.5 Controlled model inference (E08–E10), claude-haiku-5-5

Retrieval finds candidates; these experiments ask whether a model then *selects* the right tool. Each request shows one model a task prompt and a tool list and
records its **first tool call**; it is correct when it names the task's first reference tool. 50 stratified held-out tasks,
1,200 of 1,200 planned requests with a measured response, API spend $1.40 at list prices. Rates carry Wilson 95%
intervals; differences use a task-level paired bootstrap, with exact McNemar p-values Holm-corrected within each experiment. These are measurements of one model
in one setup, not of models in general.

**E08: tool abundance and semantic competition.** The target tool plus N−1 distractors, either unrelated (no shared capability, low similarity) or the most
similar defined tools by embedding.

| Condition | n | First call correct [95% CI] | Same capability | No tool call | Mean input tokens |
|---|---|---|---|---|---|
| `N5_similar` | 50 | 60.0% [46%–72%] | 92.0% | 0.0% | 2,974 |
| `N10_similar` | 50 | 54.0% [40%–67%] | 74.0% | 2.0% | 5,354 |
| `N20_similar` | 50 | 46.0% [33%–60%] | 58.0% | 2.0% | 10,926 |
| `N50_similar` | 50 | 44.0% [31%–58%] | 62.0% | 0.0% | 27,852 |
| `N5_unrelated` | 50 | 96.0% [87%–99%] | 96.0% | 0.0% | 2,789 |
| `N10_unrelated` | 50 | 92.0% [81%–97%] | 92.0% | 0.0% | 4,326 |
| `N20_unrelated` | 50 | 82.0% [69%–90%] | 82.0% | 2.0% | 7,479 |
| `N50_unrelated` | 50 | 74.0% [60%–84%] | 74.0% | 0.0% | 36,488 |

**E10: exposure strategies.** The baseline is every tool of the servers the task enables (`full_enabled`). Shortlists may omit the target; the share of
requests where the target was shown is in `e10_conditions.csv` (`target_exposed`).

| Condition | n | First call correct [95% CI] | Same capability | No tool call | Mean input tokens |
|---|---|---|---|---|---|
| `bm25_k10` | 50 | 20.0% [11%–33%] | 40.0% | 4.0% | 8,263 |
| `bm25_k5` | 50 | 16.0% [8%–29%] | 24.0% | 4.0% | 4,452 |
| `capability_k10` | 50 | 18.0% [10%–31%] | 24.0% | 8.0% | 8,004 |
| `capability_k5` | 50 | 18.0% [10%–31%] | 26.0% | 10.0% | 4,595 |
| `compressed_full` | 50 | 58.0% [44%–71%] | 70.0% | 0.0% | 4,525 |
| `dynamic_k5` | 50 | 20.0% [11%–33%] | 28.0% | 24.0% | 8,363 |
| `full_enabled` | 50 | 50.0% [37%–63%] | 60.0% | 0.0% | 6,803 |
| `full_inventory` | 50 | 36.0% [24%–50%] | 50.0% | 0.0% | 101,769 |

**E09: metadata changes** (2^(4−1) fractional factorial on the target's definition; each main effect is aliased with the three-way interaction of the
other factors).

| Factor changed | Changed level | Effect [95% CI] | Tasks |
|---|---|---|---|
| name | neutral hashed name | -0.050 [-0.105, +0.005] | 50 |
| description | first sentence only | +0.010 [-0.015, +0.040] | 50 |
| param descriptions | removed | -0.020 [-0.055, +0.015] | 50 |
| example | example call added | +0.040 [-0.010, +0.095] | 50 |

**Paired comparisons.**

| Comparison (A vs B) | Tasks | A | B | A − B [95% CI] | Holm p |
|---|---|---|---|---|---|
| E08_N5_similar_vs_unrelated | 50 | 60.0% | 96.0% | -0.360 [-0.500, -0.220] | 0.0002 |
| E08_N10_similar_vs_unrelated | 50 | 54.0% | 92.0% | -0.380 [-0.520, -0.240] | 0.0001 |
| E08_N20_similar_vs_unrelated | 50 | 46.0% | 82.0% | -0.360 [-0.520, -0.200] | 0.0005 |
| E08_N50_similar_vs_unrelated | 50 | 44.0% | 74.0% | -0.300 [-0.460, -0.160] | 0.0022 |
| E08_unrelated_N50_vs_N5 | 50 | 74.0% | 96.0% | -0.220 [-0.340, -0.120] | 0.0022 |
| E08_similar_N50_vs_N5 | 50 | 44.0% | 60.0% | -0.160 [-0.260, -0.060] | 0.0078 |
| E10_full_inventory_vs_full_enabled | 50 | 36.0% | 50.0% | -0.140 [-0.260, -0.020] | 0.1309 |
| E10_bm25_k5_vs_full_enabled | 50 | 16.0% | 50.0% | -0.340 [-0.480, -0.220] | 0.0001 |
| E10_bm25_k10_vs_full_enabled | 50 | 20.0% | 50.0% | -0.300 [-0.440, -0.180] | 0.0003 |
| E10_capability_k5_vs_full_enabled | 50 | 18.0% | 50.0% | -0.320 [-0.460, -0.180] | 0.0006 |
| E10_capability_k10_vs_full_enabled | 50 | 18.0% | 50.0% | -0.320 [-0.460, -0.200] | 0.0002 |
| E10_compressed_full_vs_full_enabled | 50 | 58.0% | 50.0% | +0.080 [+0.000, +0.180] | 0.2188 |
| E10_dynamic_k5_vs_full_enabled | 50 | 20.0% | 50.0% | -0.300 [-0.440, -0.160] | 0.0008 |

Observations: `results/e08_e10_inference/observations/` (one JSON line per request, with usage, stop reason and retries) and `observations_scored.csv`.

## 5. Statistical uncertainty

Intervals are 95% bootstrap intervals over the 400 held-out tasks. Effect sizes are small (dz between
0.07 and 0.16). Results are for one benchmark,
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

```bash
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
```

Pre-registration: `configs/e07_preregistration.yaml`. Outputs: `results/e07_retrieval/`, `results/splits/`, `results/e08_e10_inference/` (request plans, observations and paired tests).

## 9. Sources and attribution

MCP-Atlas (Scale AI, CC-BY-4.0); catalog sources as in Report 1; embedding model `BAAI/bge-small-en-v1.5` (MIT) via the Qdrant ONNX export; tokenizer
o200k_base via `tiktoken`.
