# Methodology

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
E01–E07 and E11 are executed offline. E08–E10 were run on claude-haiku-5-5 through the Claude API, one first tool call per request. Configuration, raw observations and aggregates are saved per experiment
(`results/<experiment>/config.json`), together with the code commit, Python version, platform and seed (20261215).

## Benchmark protocol (E07)
100 development and 400 held-out tasks; families of near-duplicate prompts or identical reference sequences are kept together; parameters are
tuned on development tasks only and frozen before the held-out run; the primary metric and five hypotheses were committed beforehand. Baselines: random, a
development-fitted popularity prior, keyword overlap, BM25 by field and full exposure. Ground truth levels: (1) verified reference tool identity — used here;
(2) reviewed functional compatibility — review sample prepared; (3) successful execution against task outcome criteria — not attempted.

## Statistics
Sample sizes, numerators and denominators are reported with every rate. Proportions use Wilson intervals; means use bootstrap intervals; paired method comparisons
use a paired bootstrap with 10,000 resamples, Wilcoxon signed-rank tests, McNemar tests for binary outcomes, Holm correction and dz effect sizes. Counts over full
populations are reported without sampling intervals.

## Validation
`validation/integrity.py` runs 26 integrity checks (unique ids, JSON validity, referential integrity, graph references, denominators,
timestamps, split leakage, reference tools present in enabled lists). `validation/reconcile.py` recomputes 19 key results through an
independent DuckDB SQL path, including an end-to-end SQL re-implementation of BM25 recall@10. Unit tests cover the statistics, ranking and metric code with
hand-computed fixtures. Review samples are prepared for humans; automated checks are preliminary validation only.
