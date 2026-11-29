#!/usr/bin/env python3
"""Generate unrated candidates from an already downloaded local model (offline by default)."""
import argparse, collections, json, pathlib, re

PLAN=pathlib.Path("configs/category_plan.json")
GUIDANCE={
"chess_emotional":"A scene where a chess image can reveal a second emotional meaning. The board situation is illustrative, not engine analysis.",
"love_reciprocity":"A fresh fictional or general moment about mutual care, choice, or reciprocity. Do not assume the user's private relationship status.",
"nostalgia":"A specific sensory memory or return that carries a second meaning without forcing sadness.",
"projection_battle":"A playful exchange in which two people improvise metaphorical projections; keep it kind and inventive.",
"everyday":"An ordinary object, routine, or small event that can support an unexpected metaphor.",
"philosophy_growth":"A grounded reflection about choice, learning, time, or growth with a concrete image.",
"behavior_boundaries":"A warm but clear scene about respect, consent, limits, or care; avoid shaming and coercion."
}
SYSTEM="You are NEXUS Projection. Write original Spanish projections with clear context, an earned second meaning or turn, natural rhythm, and room for an imaginative continuation. Avoid stock phrases and melodrama. Never infer private feelings. The output must be one JSON object with keys context and response. Do not include chess analysis claims; chess scenes are illustrative."

def extract_json(text):
    m=re.search(r"\{.*\}",text,re.S)
    if not m: raise ValueError("No JSON object in generation")
    obj=json.loads(m.group())
    if not isinstance(obj.get("context"),str) or not isinstance(obj.get("response"),str) or not obj["context"].strip() or not obj["response"].strip(): raise ValueError("context/response missing")
    return obj

def main():
    ap=argparse.ArgumentParser(); ap.add_argument("--model",required=True,help="Local model directory; remote downloads are disabled"); ap.add_argument("--output",type=pathlib.Path,default=pathlib.Path("data/candidates/generated.jsonl")); ap.add_argument("--references",type=pathlib.Path,default=pathlib.Path("data/golden/absolute_cinema_style_refs.jsonl")); ap.add_argument("--count",type=int,default=1000); ap.add_argument("--seed",type=int,default=20661129); ap.add_argument("--max-new-tokens",type=int,default=220); ap.add_argument("--force",action="store_true"); a=ap.parse_args()
    plan=json.loads(PLAN.read_text(encoding="utf-8")); quotas=plan["categories"]
    if a.count!=sum(quotas.values()): raise SystemExit("Configured category quotas must sum to the requested count; edit category_plan.json explicitly.")
    if a.output.exists() and not a.force: raise SystemExit(f"Refusing to overwrite {a.output}; use --force after backing up.")
    refs=[json.loads(x) for x in a.references.read_text(encoding="utf-8").splitlines() if x.strip()]
    if len(refs)!=8 or any(r.get("human_rating")!="ABSOLUTE CINEMA" for r in refs):raise SystemExit("Expected exactly the eight protected ABSOLUTE CINEMA style references.")
    style="\n".join(f"Context: {r['context']}\nExample: {r['response']}" for r in refs)
    try:
        import torch
        from transformers import AutoModelForCausalLM,AutoTokenizer
    except Exception as e: raise SystemExit(f"Transformers/PyTorch unavailable: {e}")
    tokenizer=AutoTokenizer.from_pretrained(a.model,local_files_only=True)
    model=AutoModelForCausalLM.from_pretrained(a.model,local_files_only=True,device_map="auto",torch_dtype="auto")
    model.eval(); a.output.parent.mkdir(parents=True,exist_ok=True); counts=collections.Counter(); errors=[]; idx=0
    with a.output.open("w",encoding="utf-8") as f:
        for category,quota in quotas.items():
            for j in range(quota):
                prompt=f"Create one original example for category {category}. Category brief: {GUIDANCE[category]} Return exactly JSON {{\"context\":...,\"response\":...}}. Do not echo or paraphrase any known example. Variation index: {j+1}; choose a distinct setting, image, relation, and ending."
                messages=[{"role":"system","content":SYSTEM},{"role":"user","content":f"Style references only (eight owner-selected ABSOLUTE CINEMA examples). Study the craft, but do not copy wording, images, emotional premise, or sentence structure; invent a different connection and ending.\n{style}\n\nNew task: {prompt}"}]
                enc=tokenizer.apply_chat_template(messages,tokenize=True,add_generation_prompt=True,return_tensors="pt").to(model.device)
                torch.manual_seed(a.seed+idx)
                with torch.inference_mode(): ids=model.generate(enc,do_sample=True,temperature=0.82,top_p=0.92,max_new_tokens=a.max_new_tokens,pad_token_id=tokenizer.eos_token_id)
                raw=tokenizer.decode(ids[0,enc.shape[-1]:],skip_special_tokens=True)
                try: obj=extract_json(raw)
                except Exception as e: errors.append({"candidate_index":idx,"category":category,"error":str(e)}); idx+=1; continue
                row={"id":f"GEN-{category}-{j+1:04d}","context":obj["context"].strip(),"response":obj["response"].strip(),"category":category,"scenario_family":f"generated:{category}:{j%10}","source_type":"generated","source_ref":a.model,"source_hash":None,"human_rating":None,"rating_provenance":None,"review_status":"unreviewed","chess_claim_status":"illustrative" if category=="chess_emotional" else "not_applicable","fen":None,"pgn":None,"engine_evidence":None,"tags":["model_generated","unreviewed","candidate"],"language":"es","generation":{"model":a.model,"seed":a.seed+idx,"temperature":0.82,"top_p":0.92,"style_reference_ids":[r["id"] for r in refs]}}
                f.write(json.dumps(row,ensure_ascii=False)+"\n"); counts[category]+=1; idx+=1
    report={"requested":a.count,"written":sum(counts.values()),"category_counts":dict(counts),"parse_failures":errors,"ratings_assigned":False,"next_step":"Run tools/projection.py audit and human review; no candidate is accepted by generation alone."}
    a.output.with_suffix(".generation_report.json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=="__main__":main()
