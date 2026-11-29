# Candidate model registry

Checked against the publisher's Hugging Face model cards on 2026-11-29. Cards list Apache-2.0; verify the exact repository revision and license file before each download/export. Qwen3 model cards specify Transformers 4.51.0 or newer; older Transformers does not recognize the Qwen3 architecture. Model names below are repository IDs, not pinned immutable revisions.

| Tier | Requested family | Candidate repository | Initial decision |
|---|---|---|---|
| Lite | Qwen3 0.6B | `Qwen/Qwen3-0.6B` | Smallest; recommended first smoke run. |
| Pro | Qwen3 1.7B | `Qwen/Qwen3-1.7B` | Secondary comparison. |
| Ultra | Qwen3 4B Instruct | `Qwen/Qwen3-4B-Instruct-2507` | Stronger instruction baseline. |
| Ultra Max | Qwen3 8B | `Qwen/Qwen3-8B` | Likely memory-constrained at 8 GB even with NF4; benchmark only after smaller model. |

All four are decoder-only causal language models and are intended for Transformers `AutoModelForCausalLM`. Hugging Face documents QLoRA with 4-bit NF4, nested quantization, PEFT, and gradient checkpointing. This confirms the approach, not the full package/GPU compatibility of this exact combination. The execution environment has no PyTorch/CUDA or RTX 5060, so no CUDA smoke run was possible. Start with Lite; the 8B model is especially memory-constrained at 8 GB. The starting recipe is in `configs/qlora_qwen3_0_6b.json`; `requirements-train.in` describes package floors but must be locked after installation on the target machine.

Sources: [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B), [Qwen3-1.7B](https://huggingface.co/Qwen/Qwen3-1.7B), [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507), [Qwen3-8B](https://huggingface.co/Qwen/Qwen3-8B).
