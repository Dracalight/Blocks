#!/usr/bin/env python3
"""Build blind comparison rows from outputs with exactly two model responses per prompt."""
import argparse,collections,json,pathlib

def main():
    p=argparse.ArgumentParser();p.add_argument("outputs",type=pathlib.Path);p.add_argument("--out",type=pathlib.Path,required=True);a=p.parse_args()
    prompts=collections.defaultdict(list)
    for n,line in enumerate(a.outputs.read_text(encoding="utf-8").splitlines(),1):
        if not line.strip():continue
        r=json.loads(line)
        if not all(r.get(k) for k in ("record_id","model","context","response")):raise SystemExit(f"output line {n} missing required fields")
        prompts[r["context"]].append(r)
    pairs=[]
    for i,(context,rows) in enumerate(sorted(prompts.items()),1):
        if len(rows)!=2:raise SystemExit(f"context has {len(rows)} responses, expected exactly 2: {context[:100]}")
        if rows[0]["model"]==rows[1]["model"]:raise SystemExit(f"context compares duplicate model {rows[0]['model']}")
        pairs.append({"pair_id":f"PAIR-{i:05d}","context":context,"response_id_a":rows[0]["record_id"],"response_a":rows[0]["response"],"model_a":rows[0]["model"],"response_id_b":rows[1]["record_id"],"response_b":rows[1]["response"],"model_b":rows[1]["model"]})
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text("".join(json.dumps(x,ensure_ascii=False)+"\n" for x in pairs),encoding="utf-8");print(f"pairs={len(pairs)} output={a.out}")
if __name__=="__main__":main()
