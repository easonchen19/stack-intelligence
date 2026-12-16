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
