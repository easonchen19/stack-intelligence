# The Hidden Structure of the MCP Ecosystem

*Report 1 of 3 · Agent Capability Intelligence · generated 2026-12-16 from code `5115e3e69e`*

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
