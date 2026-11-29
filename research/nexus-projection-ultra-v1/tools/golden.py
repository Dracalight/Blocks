#!/usr/bin/env python3
"""Freeze owner golden records or promote separately reviewed generated cases."""
import argparse,datetime,hashlib,json,pathlib
from projection import read_jsonl,validate

def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def freeze_owner(data,out):
    rows,errors,ratings,_=validate(data)
    if errors:raise SystemExit("Refusing to freeze invalid records: "+"; ".join(errors[:5]))
    if len(rows)!=52 or any(r.get("source_type")!="owner_seed" for _,r in rows):raise SystemExit("Owner golden requires exactly 52 owner_seed rows")
    manifest={"dataset":data.name,"sha256":digest(data),"records":len(rows),"ratings":dict(ratings),"sealed_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"immutable_source":True,"training_use":False,"note":"Owner judgments remain verbatim; this set is not independent evidence of generalization."}
    out.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");print(json.dumps(manifest,ensure_ascii=False,indent=2))
def promote(source,ledger,out):
    rows,errors,_,_=validate(source)
    if errors:raise SystemExit("Invalid candidates: "+"; ".join(errors[:5]))
    reviews={}
    for n,line in enumerate(ledger.read_text(encoding="utf-8").splitlines(),1):
        if not line.strip():continue
        r=json.loads(line); reviews[r["record_id"]]=r
    promoted=[]
    for _,r in rows:
        review=reviews.get(r["id"])
        if not review or review.get("decision")!="accept":continue
        if r.get("source_type")=="owner_seed":raise SystemExit("Owner seed is immutable and cannot be promoted")
        d=dict(r); d["review_status"]="reviewed"; d["human_review"]={"scores":review["scores"],"decision":"accept","reviewed_at":review["reviewed_at"],"review_ledger_sha256":hashlib.sha256(json.dumps(review,sort_keys=True,ensure_ascii=False).encode()).hexdigest()}; d["human_rating"]=None; d["rating_provenance"]=None
        promoted.append(d)
    out.parent.mkdir(parents=True,exist_ok=True);out.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in promoted),encoding="utf-8")
    manifest={"dataset":out.name,"sha256":digest(out),"records":len(promoted),"source_file":source.name,"source_sha256":digest(source),"review_ledger_sha256":digest(ledger),"owner_human_rating_assigned":False,"golden_split":"human_reviewed_generated","created_at":datetime.datetime.now(datetime.timezone.utc).isoformat()}
    out.with_suffix(".manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");print(json.dumps(manifest,ensure_ascii=False,indent=2))
def main():
    p=argparse.ArgumentParser();sp=p.add_subparsers(dest="cmd",required=True)
    f=sp.add_parser("freeze-owner");f.add_argument("--data",type=pathlib.Path,default=pathlib.Path("data/golden/owner_golden.jsonl"));f.add_argument("--manifest",type=pathlib.Path,default=pathlib.Path("data/golden/owner_golden.manifest.json"))
    g=sp.add_parser("promote-reviewed");g.add_argument("--source",type=pathlib.Path,required=True);g.add_argument("--ledger",type=pathlib.Path,required=True);g.add_argument("--output",type=pathlib.Path,required=True)
    a=p.parse_args()
    if a.cmd=="freeze-owner":freeze_owner(a.data,a.manifest)
    else:promote(a.source,a.ledger,a.output)
if __name__=="__main__":main()
