# Results and limitations — 2026-11-29

## Completed evidence

- Imported the exact owner ZIP and retained the archive, README, and JSONL source bytes.
- Recorded archive SHA-256 `6f86a2e759fd33f38faab483457852058d132a2daa2c6378de6470702039f783`; source JSONL SHA-256 `8ea178d236afa613c64fb072b2ca9d2eb8e4ce117ae5885c4bb0a1a06182b8a7`.
- Verified 52 unique owner IDs and exact label counts: 8 ABSOLUTE CINEMA, 29 PEAK, 12 Buena, 3 Mejorable. Parsed records retain the original fields and values; normalized records only add pipeline metadata.
- Froze `owner_golden.jsonl` by SHA-256. It is explicitly excluded from SFT/DPO and cannot support a claim of independent generalization.
- Indexed the eight ABSOLUTE CINEMA items for style-only prompting. The local candidate generator tells the model to invent a different setting, imagery, premise, and structure; automatic filtering and human review are still required.
- Built JSONL validation/audit/split tools, a loopback-only human review interface and separate append-only review ledger, a blind A/B comparison interface, optional local embedding similarity audit, SFT/DPO preparation, QLoRA entrypoint, and benchmark aggregation.

## Not completed

- No original synthetic candidates were generated in this run. The environment has no PyTorch and no visible NVIDIA GPU (`nvidia-smi` unavailable); the generator requires a locally installed model. No 1,000 candidate dataset is claimed.
- Semantic-duplicate audit has an optional local embedding path but was not run. The default character n-gram screen is only a near-duplicate candidate finder.
- Stockfish was unavailable; all 41 seed contexts with chess framing remain illustrative/unverified. No concrete chess evaluation was inferred from them.
- No SFT/DPO dataset was prepared, no QLoRA training ran, no adapter exists, and no model benchmark has been measured.
- No WebGPU export or iPhone/browser inference was run.
- CUDA/Windows/bitsandbytes compatibility remains unverified on the specified RTX 5060 Laptop. Package versions must be resolved and frozen on that device after a small smoke run.

No cloud GPU or paid service was used. The QLoRA files describe a reproducible starting recipe, not evidence of a trained model.
