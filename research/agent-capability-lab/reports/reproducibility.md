# Reproducibility

Code commit at generation: `69b4952d25deb8e4656bcdab013fcc89e575dd5c`. Seed: 20261215. Python 3.13; dependencies pinned in `requirements.lock`.

```bash
cd agent-capability-lab
uv venv && uv pip sync requirements.lock          # pinned dependencies
python run.py collect                             # pinned revisions, SHA-256 verified (about 1.2 GB)
python run.py normalize
python run.py embed                               # local bge-small-en-v1.5, CPU, about 40 min
python run.py experiments                         # E01-E07, E11 and the E08-E10 dry-run plans
python run.py validate
python run.py report
python -m pytest tests -q
```

- Downloads are pinned and verified against `data/manifests/dataset_checksums.sha256`; a changed upstream file fails verification instead of silently changing results.
- The embedding model is pinned by snapshot and its ONNX file hash is recorded in `data/cache/embeddings/catalog_provenance.json`.
- Every experiment writes `config.json` with commit, platform and seed. Re-running produces identical tables, except latency columns, which are wall-clock measurements.
- `python run.py validate` re-runs integrity checks and the independent DuckDB reconciliation; findings whose reconciliation fails are marked UNVALIDATED in the ledger.
- Restricted sources are not redistributed; `python run.py collect` downloads them from the original publishers.
- Inference (E08–E10) refuses to run unless `ACL_APPROVED_BUDGET_USD` is set to an approved amount.
