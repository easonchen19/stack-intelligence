# agent-capability-lab

A reproducible research platform for **Agent Capability Intelligence**: the supply of tool capabilities available to AI
agents (MCP tool definitions), the demand for capabilities in realistic multi-step tasks, how much of the ecosystem
is redundant, which capabilities are used together, and how well retrieval can find the right tools from a prompt.

Independent research. Every number in the reports is generated from the result files by code; nothing is typed by hand.

## What is here

| Folder | Contents |
|---|---|
| `configs/` | Pinned sources (`sources.yaml`), E07 pre-registration (`e07_preregistration.yaml`) |
| `ingestion/` | Resumable, checksum-verified downloaders (Hugging Face datasets, Git repositories, Official MCP Registry API, HISTOR) |
| `normalization/` | Unified data model: providers, server projects, deployments, versions, packages, tools, definition versions, tasks, invocations |
| `matching/` | Entity resolution with match method, evidence, confidence class and review status |
| `taxonomy/` | Versioned hierarchical, multi-label capability taxonomy and classifier |
| `retrieval/` | BM25, keyword, local embeddings (bge-small-en-v1.5, ONNX/CPU), document builders |
| `experiments/` | E01–E07, E11 (executed); E08–E10 (implemented, dry-run plans only) |
| `providers/` | Inference adapters (Anthropic, OpenAI, OpenAI-compatible local). Never run without an approved budget |
| `validation/` | Integrity checks, review samples, independent DuckDB/Polars reconciliation, coverage, data dictionary |
| `evaluation/` | Findings ledger, experiment manifest, archive packaging |
| `visualization/` | Publication charts (PNG/SVG), standalone dashboard, report generator |
| `tests/` | Fixture tests with hand-computed expected values |
| `data/manifests/` | Source manifest, SHA-256 checksums, coverage table, data dictionary, ingestion errors |
| `data/review/` | Review samples with editable label fields (pending human review) |
| `results/` | Per-experiment configuration, raw observations and aggregates |
| `reports/` | Three reports, executive summary, methodology, limitations, reproducibility, references, dashboard, figures |

`data/raw/`, `data/normalized/` and `data/cache/` are created locally and never committed or redistributed.

## Run it

```bash
uv venv && uv pip sync requirements.lock
python run.py collect            # downloads pinned revisions (about 1.2 GB), verifies SHA-256, writes the manifest
python run.py normalize          # unified model, entity resolution, taxonomy, tasks
python run.py embed              # local embeddings for the observed catalog (CPU, about 40 minutes)
python run.py experiments        # E01-E07, E11, E08-E10 dry-run plans (or --only e07 e02 ...)
python run.py validate           # coverage, integrity checks, review samples, reconciliation, data dictionary
python run.py report             # findings ledger, charts, dashboard, reports
python run.py package            # dist/agent-capability-research-{kit,results}.zip + SHA256SUMS
python -m pytest tests -q
```

Every long step is resumable and idempotent: downloads skip verified files, embeddings skip finished chunks, and raw
files are never overwritten.

## Ground rules the code enforces

- Raw data is immutable; normalized rows keep source id, revision and original record id.
- No MCP package is ever executed; only previously collected public metadata is used. Downloaded content is untrusted.
- Missing values stay missing (`Unknown`), never zero.
- Similarity is never treated as functional equivalence; cross-provider matches are hypotheses until reviewed.
- Benchmark reference trajectories are not production telemetry.
- Retrieval uses the task prompt only; relevance judgments are incomplete and unjudged candidates are not counted as wrong.
- Paid inference refuses to start unless `ACL_APPROVED_BUDGET_USD` is set to an approved amount.
- Restricted sources (Cohere ATE, Glama) are analysed but not redistributed.

## Status

See `reports/executive_summary.md` and `results/validation/` for what was executed, what passed validation and what is
pending (human review, controlled inference, Glama collection).
