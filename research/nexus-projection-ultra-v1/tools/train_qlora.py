#!/usr/bin/env python3
"""QLoRA SFT entrypoint. Requires a separately validated CUDA environment; never downloads compute."""
import argparse, hashlib, importlib.metadata as md, json, platform
from pathlib import Path

def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def main():
    p=argparse.ArgumentParser(); p.add_argument("--config",type=Path,default=Path("configs/qlora_qwen3_0_6b.json")); p.add_argument("--train",type=Path); p.add_argument("--validation",type=Path); p.add_argument("--dry-run",action="store_true"); a=p.parse_args()
    cfg=json.loads(a.config.read_text(encoding="utf-8")); tr=a.train or Path(cfg["data"]["train"]); ev=a.validation or Path(cfg["data"]["validation"])
    if not tr.exists() or not ev.exists(): raise SystemExit(f"Missing prepared train/validation JSONL: {tr}, {ev}")
    if a.dry_run:
        print(json.dumps({"state":"NOT_RUN","config_sha256":sha(a.config),"train_sha256":sha(tr),"validation_sha256":sha(ev),"reason":"dry-run only; no model loaded or trained"},indent=2)); return
    try:
        import torch
        from datasets import load_dataset
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
        from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
        from trl import SFTConfig, SFTTrainer
    except Exception as e: raise SystemExit(f"Training dependencies unavailable/incompatible: {e}")
    if not torch.cuda.is_available(): raise SystemExit("CUDA GPU unavailable; no training started")
    if not torch.cuda.is_bf16_supported(): compute_dtype=torch.float16
    else: compute_dtype=torch.bfloat16
    q=cfg["quantization"]
    bnb=BitsAndBytesConfig(load_in_4bit=q["load_in_4bit"],bnb_4bit_quant_type=q["bnb_4bit_quant_type"],bnb_4bit_use_double_quant=q["bnb_4bit_use_double_quant"],bnb_4bit_compute_dtype=compute_dtype)
    model=AutoModelForCausalLM.from_pretrained(cfg["base_model"],revision=cfg.get("revision"),quantization_config=bnb,device_map="auto")
    model=prepare_model_for_kbit_training(model)
    model.config.use_cache=False
    tokenizer=AutoTokenizer.from_pretrained(cfg["base_model"],revision=cfg.get("revision"))
    if tokenizer.pad_token is None: tokenizer.pad_token=tokenizer.eos_token
    ds=load_dataset("json",data_files={"train":str(tr),"eval":str(ev)})
    lc=cfg["lora"]; peft=LoraConfig(r=lc["r"],lora_alpha=lc["lora_alpha"],lora_dropout=lc["lora_dropout"],bias=lc["bias"],task_type=lc["task_type"],target_modules=lc["target_modules"])
    model=get_peft_model(model,peft)
    tc=cfg["training"]
    args=SFTConfig(output_dir=tc["output_dir"],num_train_epochs=tc["num_train_epochs"],learning_rate=tc["learning_rate"],per_device_train_batch_size=tc["per_device_train_batch_size"],per_device_eval_batch_size=tc["per_device_eval_batch_size"],gradient_accumulation_steps=tc["gradient_accumulation_steps"],gradient_checkpointing=tc["gradient_checkpointing"],max_length=tc["max_seq_length"],warmup_ratio=tc["warmup_ratio"],lr_scheduler_type=tc["lr_scheduler_type"],logging_steps=tc["logging_steps"],eval_strategy=tc["eval_strategy"],eval_steps=tc["eval_steps"],save_strategy=tc["save_strategy"],save_steps=tc["save_steps"],save_total_limit=tc["save_total_limit"],seed=tc["seed"],bf16=compute_dtype==torch.bfloat16,fp16=compute_dtype==torch.float16,report_to="none")
    trainer=SFTTrainer(model=model,args=args,train_dataset=ds["train"],eval_dataset=ds["eval"],processing_class=tokenizer)
    trainer.train(); trainer.save_model(tc["output_dir"]); tokenizer.save_pretrained(tc["output_dir"])
    versions={x:(md.version(x) if _has(x) else None) for x in ("torch","transformers","peft","trl","bitsandbytes","datasets")}
    provenance={"base_model":cfg["base_model"],"base_revision":cfg.get("revision"),"config_sha256":sha(a.config),"train_sha256":sha(tr),"validation_sha256":sha(ev),"versions":versions,"python":platform.python_version(),"cuda":torch.version.cuda,"gpu":torch.cuda.get_device_name(0),"training_status":"completed"}
    Path(tc["output_dir"],"training_provenance.json").write_text(json.dumps(provenance,indent=2)+"\n",encoding="utf-8")
def _has(x):
    try: md.version(x); return True
    except md.PackageNotFoundError:return False
if __name__=="__main__": main()
