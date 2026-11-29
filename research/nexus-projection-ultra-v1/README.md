# NEXUS Projection Ultra — Operation Genesis

This workspace contains the data, evaluation, and QLoRA preparation pipeline for NEXUS Projection. It deliberately keeps human judgments, model-generated candidates, and verified chess examples as distinct provenance classes.

## Current evidence state

- The owner seed archive is preserved under `data/seed/original/`. Integrity checks confirmed all 52 human evaluations: 8 ABSOLUTE CINEMA, 29 PEAK, 12 Buena, and 3 Mejorable.
- `data/golden/owner_golden.jsonl` is the protected 52-row human gold set. The eight ABSOLUTE CINEMA records are separately indexed as style references. `data/candidates/` remains empty until generation runs.
- The requested branch did not exist; this work is on `research/nexus-projection-ultra-v1`, created from `main`. NEXUS Mittens branches were not modified.
- QLoRA infrastructure is prepared, but no training, benchmark, Stockfish validation, or WebGPU export has been run.

## Quick start

Use Python 3.10+. Core dataset tooling uses only the Python standard library:

```sh
python tools/projection.py validate data/seed/owner_seed.jsonl
python tools/projection.py audit data/seed/owner_seed.jsonl
python tools/projection.py split data/candidates/accepted.jsonl --output data/splits
python tools/studio.py --data data/candidates/accepted.jsonl
```

When a local Qwen3 model is present, run `python tools/generate_candidates.py --model /path/to/local/Qwen3-0.6B`; model downloads are disabled by default. Use `tools/semantic_audit.py` with a local embedding model to flag semantic-near-duplicates. For blind model comparison, create output pairs with `tools/build_pairs.py`, then run `tools/compare_studio.py`.

The evaluation Studio binds only to `127.0.0.1`; it writes a separate review ledger and never rewrites source records. Do not put private conversations or private romantic disclosures into any dataset.

## Directories

- `data/seed/`: immutable owner source records after archive import.
- `data/candidates/`: generated, unrated candidates.
- `data/golden/`: human-reviewed benchmark / golden items, with explicit consent and provenance.
- `data/splits/`: group-isolated train/validation/test output.
- `configs/`: candidate model and QLoRA settings.
- `tools/`: validation, dataset export, local human-review UI, and training entrypoint.
- `docs/`: personality and architecture notes.

See `docs/STATUS.md` for individual acceptance states.
