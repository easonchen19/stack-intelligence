# What AI Agents Actually Need to Solve Tasks

*Report 2 of 3 · Agent Capability Intelligence · generated 2026-12-16 from code `5115e3e69e`*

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
