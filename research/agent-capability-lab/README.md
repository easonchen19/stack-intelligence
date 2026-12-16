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
| `experiments/` | E01–E07, E11, E12 (executed offline); E08–E10 (controlled inference; run with `run.py infer`) |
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
python run.py experiments        # E01-E07, E11, E12, E08-E10 request plans (or --only e07 e02 ...)
python run.py validate           # coverage, integrity checks, review samples, reconciliation, data dictionary
python run.py report             # findings ledger, charts, dashboard, reports
python run.py package            # dist/agent-capability-research-{kit,results}.zip + SHA256SUMS
python -m pytest tests -q
```

### Controlled inference (E08–E10, paid)

The request plans in `results/e08_e10_inference/plans/` are committed, so this needs neither the downloads nor the
embeddings. It needs `ANTHROPIC_API_KEY` and an approved budget in USD:

```bash
uv pip install "anthropic>=2.21,<3"
python run.py infer --model claude-haiku-5-5 --estimate-only           # plan-based estimate, sends nothing
python run.py infer --model claude-haiku-5-5 --approved-budget-usd 1   # 1,200 requests over 50 held-out tasks
python run.py report && python run.py package
```

The runner sends a 24-request calibration batch first, re-estimates the cost from measured token counts, and stops
before the main run if the estimate does not fit the budget. During the run it stops submitting when spend comes within
a safety margin of the budget. It resumes from the observations already on disk, so a second call never repeats a
finished request. Every response (usage, stop reason, retries) is kept in `results/e08_e10_inference/observations/`.

**On GitHub Actions.** The workflow `.github/workflows/lab-inference.yml` runs the same commands on a GitHub-hosted
runner. Save the key as the repository secret `ANTHROPIC_API_KEY`, then start "Lab inference (paid)" from the Actions
tab with a budget; only the repository owner can start it. It commits the observations to the branch
`lab/e08-e10-inference`. A later run starts from that branch, so the budget is the total across runs and finished
requests are never sent twice. Tick "estimate only" to see the pending requests and the cost without sending anything.

Every long step is resumable and idempotent: downloads skip verified files, embeddings skip finished chunks, and raw
files are never overwritten.

## Ground rules the code enforces

- Raw data is immutable; normalized rows keep source id, revision and original record id.
- No MCP package is ever executed; only previously collected public metadata is used. Downloaded content is untrusted.
- Missing values stay missing (`Unknown`), never zero.
- Similarity is never treated as functional equivalence; cross-provider matches are hypotheses until reviewed.
- Benchmark reference trajectories are not production telemetry.
- Retrieval uses the task prompt only; relevance judgments are incomplete and unjudged candidates are not counted as wrong.
- Paid inference refuses to start without an approved budget (`--approved-budget-usd` or `ACL_APPROVED_BUDGET_USD`).
- Inference plans embed only CC BY 4.0 tool definitions; the plan builder refuses any other source (see the plans' `ATTRIBUTION.md`).
- Restricted sources (Cohere ATE, Glama) are analysed but not redistributed.

## Status

See `reports/executive_summary.md` and `results/validation/` for what was executed, what passed validation and what is
pending (human review, Glama collection).

E08–E10 ran once on Claude Haiku 5.5 (1,200 requests, 50 held-out tasks, first tool call only) on GitHub Actions; see
`results/e08_e10_inference/run_manifest.json` for the run, and the observations for every response. Spend is
computed from each response's usage at list prices, with Haiku 5.5's higher rate for prompts above 100,000 tokens.

E12 (`experiments/e12_exposure_cost.py`, results in `results/e12_cost_overlap/`) is a modelled analysis on top of E03,
E05, E06 and E07: tool-definition tokens per task under five exposure strategies, priced at list input prices, plus
overlap per capability. It calls no model; its token counts use o200k_base as a stand-in for the model's tokenizer.
