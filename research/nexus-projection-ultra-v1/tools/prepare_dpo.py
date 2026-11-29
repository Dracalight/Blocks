#!/usr/bin/env python3
"""Prepare preference pairs only from explicit pairwise human choices."""
import argparse, json, pathlib
from projection import read_jsonl

def main():
    p=argparse.ArgumentParser();p.add_argument("--examples",type=pathlib.Path,required=True);p.add_argument("--preferences",type=pathlib.Path,required=True,help="JSONL rows: prompt_id, winner_id, loser_id, preference_source=human_pairwise");p.add_argument("--output",type=pathlib.Path,required=True);a=p.parse_args()
    examples={r["id"]:r for _,r in read_jsonl(a.examples)};pairs=[];seen=set()
    for n,line in enumerate(a.preferences.read_text(encoding="utf-8").splitlines(),1):
        if not line.strip():continue
        pref=json.loads(line);wid,lid=pref.get("winner_id"),pref.get("loser_id");w,l=examples.get(wid),examples.get(lid)
        if pref.get("preference_source")!="human_pairwise":raise SystemExit(f"line {n}: preference_source must be explicit human_pairwise")
        if pref.get("vote")=="tie":continue
        if not w or not l:raise SystemExit(f"line {n}: unknown response id")
        if w["context"]!=l["context"]:raise SystemExit(f"line {n}: pair prompts/context must match exactly")
        if w.get("review_status")!="reviewed" or l.get("review_status")!="reviewed":raise SystemExit(f"line {n}: both records must be reviewed")
        if w["source_type"]=="owner_seed" or l["source_type"]=="owner_seed":raise SystemExit(f"line {n}: protected owner seed cannot become a DPO pair")
        key=(w["context"],w["response"],l["response"])
        if key in seen:raise SystemExit(f"line {n}: duplicate pair")
        seen.add(key);pairs.append({"prompt":w["context"],"chosen":w["response"],"rejected":l["response"],"pair_id":pref.get("pair_id",f"P{n:05d}"),"provenance":{"preference_source":"human_pairwise","preference_ref":pref.get("preference_ref"),"winner_id":wid,"loser_id":lid}})
    a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in pairs),encoding="utf-8");print(f"pairs={len(pairs)} output={a.output}")
if __name__=="__main__":main()
