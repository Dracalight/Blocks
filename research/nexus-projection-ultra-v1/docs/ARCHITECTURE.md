# Pipeline architecture

```text
immutable seed archive -> verified owner seed JSONL -> human golden set
                                             \-> stylistic references (no label transfer)
local model -> generated candidates -> provenance/schema/duplicate checks -> human review
                                                            -> grouped splits -> SFT / optional DPO
                                                            -> blind benchmark -> export experiments
```

## Boundaries

- Owner-reviewed source is copied byte-for-byte to `data/seed/original/` and accompanied by SHA-256 before parsing. Parsed records retain all original keys and values, including ID, context, response, ordinal, and rating; normalization adds provenance fields and never overwrites the raw source.
- Synthetic/model generations always use `source_type: generated`, `human_rating: null`, and `review_status: unreviewed` until an evaluator records a judgment in the separate review ledger.
- Illustrative chess contexts remain `chess_claim_status: illustrative`. Only verified FEN/PGN-derived examples can claim engine validation; record engine name/version, command, position/game hash, and analysis depth/time.
- Splitting is by scenario family plus near-duplicate connected component, never by random row. Golden/test items are not used as training demonstrations or DPO pairs.
- Semantic similarity in the stdlib tool is a character n-gram candidate detector, not embedding-based semantic proof. It must be manually reviewed.
- DPO pairs require explicit human preference records linked to two responses for the same prompt. Rating category alone is not automatically converted into a pair.

## Pipeline steps

1. Preserve and hash the archive; inventory entries and parse only documented formats.
2. Import records with original labels exactly preserved; reconcile counts 8/29/12/3 (52 total) before accepting the import.
3. Generate diverse candidates from scenario families and the approved profile. Keep references out of prompt templates except the eight approved style exemplars.
4. Validate schema, provenance, safety, lexical near-duplicates, and category distribution. Human review confirms quality and catalytic effect separately.
5. Freeze train/validation/test manifests by scenario family and similarity cluster; keep the human golden benchmark sealed.
6. Train the smallest candidate first with QLoRA; keep base/model/tokenizer/adapters and config fingerprints.
7. Compare base, instruction-only, QLoRA SFT, and optional DPO with blinded human review and measured inference latency.
8. Export adapters only after a separate WebGPU feasibility pass; do not call a quantized desktop adapter browser-compatible by assumption.
