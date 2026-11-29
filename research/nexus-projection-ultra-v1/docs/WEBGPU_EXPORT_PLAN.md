# WebGPU export plan — NOT RUN

1. Train and benchmark a small adapter first; record exact base revision and adapter provenance.
2. Evaluate supported Transformers.js or WebLLM import/conversion path for this Qwen3 architecture at the time of export. Do not assume that a PEFT adapter or bitsandbytes NF4 checkpoint runs directly in WebGPU.
3. Prefer merging LoRA into a copy of the base checkpoint only when license checks and disk space allow. Quantize that copy to a browser-supported format and document conversion loss.
4. Compare the browser-converted model against the local PyTorch source on a fixed prompt set. Measure output drift, memory use, first-token latency, tokens/sec, mobile Safari behavior, and offline loading.
5. Test on the actual iPhone 13 Pro Max and target desktop GPU. A successful desktop build is not iOS WebGPU evidence.
6. Publish conversion scripts, exact package versions, model card/license files, hashes, and limitations. Never upload the owner's seed or review ledgers.

This is a plan only. No WebGPU package compatibility, model conversion, browser inference, or iPhone execution has been verified.
