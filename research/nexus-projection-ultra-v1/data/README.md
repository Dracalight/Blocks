# Data area

The owner seed is now imported and hash-reconciled under `seed/`; `golden/owner_golden.jsonl` is a protected normalized copy. Do not alter the original archive/JSONL or reconstruct/adjust the owner ratings. Synthetic candidates have not been generated yet.

- `seed/`: original, immutable Owner seed source and parsed source records.
- `candidates/`: generated, unrated examples.
- `golden/`: human-reviewed and sealed benchmark set.
- `splits/`: generated split manifests.

Use UTF-8 JSONL, one record per line. Keep raw files and parsed JSONL under separate names and store SHA-256 in `seed/manifest.json`.
