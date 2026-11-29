#!/usr/bin/env python3
"""Stdlib-only dataset tooling for NEXUS Projection. Similarity is a review flag, not a verdict."""
from __future__ import annotations
import argparse, hashlib, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path

RATINGS = {"ABSOLUTE CINEMA", "PEAK", "Buena", "Mejorable"}
SOURCES = {"owner_seed", "generated", "human_authored", "external_licensed"}
REQUIRED = {"id", "context", "response", "category", "source_type", "review_status"}
EXPECTED_OWNER_RATINGS = {"ABSOLUTE CINEMA": 8, "PEAK": 29, "Buena": 12, "Mejorable": 3}

def read_jsonl(path: Path):
    rows=[]
    with path.open(encoding="utf-8") as f:
        for n,line in enumerate(f,1):
            if not line.strip(): continue
            try: row=json.loads(line)
            except Exception as e: raise ValueError(f"{path}:{n}: invalid JSON: {e}")
            if not isinstance(row,dict): raise ValueError(f"{path}:{n}: expected object")
            rows.append((n,row))
    return rows

def norm(s): return re.sub(r"\s+", " ", s.casefold()).strip()
def grams(s, n=3):
    s=f"  {norm(s)}  "
    return {s[i:i+n] for i in range(max(0,len(s)-n+1))}
def similarity(a,b):
    ga,gb=grams(a),grams(b)
    return len(ga&gb)/len(ga|gb) if ga|gb else 1.0

def validate(path: Path):
    rows=read_jsonl(path); errors=[]; ids={}; exact={}; ratings=Counter(); families=Counter()
    for line,r in rows:
        missing=REQUIRED-r.keys()
        if missing: errors.append(f"line {line}: missing {sorted(missing)}"); continue
        if not all(isinstance(r[k],str) and r[k].strip() for k in ("id","context","response","category","source_type","review_status")):
            errors.append(f"line {line}: required strings must be nonempty")
        if r["source_type"] not in SOURCES: errors.append(f"line {line}: invalid source_type {r['source_type']}")
        if r.get("human_rating") is not None and r["human_rating"] not in RATINGS: errors.append(f"line {line}: invalid human_rating")
        if r["source_type"]=="generated" and (r.get("human_rating") is not None or r.get("rating_provenance") is not None):
            errors.append(f"line {line}: generated record cannot carry owner human_rating or rating_provenance")
        if r["source_type"]=="owner_seed":
            if r.get("owner_rating")!=r.get("human_rating"): errors.append(f"line {line}: copied owner_rating and human_rating differ")
            if r.get("review_status")!="owner_original": errors.append(f"line {line}: owner seed review_status must remain owner_original")
        if r.get("chess_claim_status")=="verified" and (not r.get("fen") or not isinstance(r.get("engine_evidence"),dict)):
            errors.append(f"line {line}: verified chess claim requires FEN and engine_evidence")
        if r["id"] in ids: errors.append(f"line {line}: duplicate id {r['id']} (line {ids[r['id']]})")
        ids[r["id"]]=line
        key=norm(r.get("context",""))+"\0"+norm(r.get("response",""))
        if key in exact: errors.append(f"line {line}: exact duplicate of line {exact[key]}")
        exact[key]=line
        if r.get("human_rating"): ratings[r["human_rating"]]+=1
        families[r.get("scenario_family") or "MISSING"]+=1
    return rows,errors,ratings,families

def audit(path: Path, threshold: float):
    rows,errors,ratings,families=validate(path)
    records=[(line,r) for line,r in rows if isinstance(r.get("response"),str)]
    near=[]
    for i,(la,a) in enumerate(records):
        for lb,b in records[i+1:]:
            score=similarity(a[1].get("response",""),b[1].get("response",""))
            if score>=threshold: near.append({"line_a":la,"id_a":a.get("id"),"line_b":lb,"id_b":b.get("id"),"char_ngram_jaccard":round(score,4)})
    return {"path":str(path),"records":len(rows),"errors":errors,"rating_counts":dict(ratings),"scenario_families":dict(families),"near_duplicate_candidates":near,"similarity_note":"Character 3-gram Jaccard only; review flagged pairs manually. This is not semantic similarity."}

def split(path: Path, out: Path, threshold: float=0.72):
    rows,errors,_,_=validate(path)
    if errors: raise ValueError("validation errors; refusing split: "+"; ".join(errors[:10]))
    records=[]
    for _,r in rows:
        family=r.get("scenario_family")
        if not family: raise ValueError(f"record {r['id']} lacks scenario_family; refusing leakage-prone random split")
        if r.get("source_type")=="owner_seed" and r.get("review_status")=="owner_original":
            raise ValueError(f"owner seed record {r['id']} must remain outside training splits")
        records.append(r)
    parent=list(range(len(records)))
    def find(x):
        while parent[x]!=x: parent[x]=parent[parent[x]]; x=parent[x]
        return x
    def union(x,y):
        x,y=find(x),find(y)
        if x!=y: parent[y]=x
    family_owner={}
    for i,r in enumerate(records):
        fam=r["scenario_family"]
        if fam in family_owner: union(i,family_owner[fam])
        else: family_owner[fam]=i
    for i,a in enumerate(records):
        ta=a.get("context","")+" "+a.get("response","")
        for j in range(i+1,len(records)):
            b=records[j]
            if similarity(ta,b.get("context","")+" "+b.get("response",""))>=threshold: union(i,j)
    components=defaultdict(list)
    for i,r in enumerate(records): components[find(i)].append(r)
    groups={"cluster:"+"|".join(sorted({r["scenario_family"] for r in comp})):comp for comp in components.values()}
    names=sorted(groups); assigned={}
    for i,name in enumerate(names): assigned[name] = "test" if i%10==0 else ("validation" if i%10==1 else "train")
    out.mkdir(parents=True,exist_ok=True)
    for part in ("train","validation","test"):
        with (out/f"{part}.jsonl").open("w",encoding="utf-8") as f:
            for name in names:
                if assigned[name]==part:
                    for r in groups[name]: f.write(json.dumps(r,ensure_ascii=False)+"\n")
    manifest={"input":str(path),"group_key":"scenario-family and near-duplicate connected components","near_duplicate_threshold":threshold,"similarity_note":"Character n-gram Jaccard is a lexical screen, not semantic similarity.","assignment":"sorted component index: 0 mod 10 test; 1 mod 10 validation; otherwise train","clusters":assigned,"record_counts":{p:sum(len(v) for k,v in groups.items() if assigned[k]==p) for p in ("train","validation","test")}}
    (out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    return manifest

def owner_reconcile(path: Path):
    rows,errors,ratings,_=validate(path)
    counts={k:ratings.get(k,0) for k in EXPECTED_OWNER_RATINGS}
    owner_rows=[r for _,r in rows if r.get("source_type")=="owner_seed"]
    owner_counts=Counter(r.get("owner_rating") for r in owner_rows)
    return {"owner_records":len(owner_rows),"expected_owner_records":52,"rating_counts":counts,"owner_rating_counts":dict(owner_counts),"expected_rating_counts":EXPECTED_OWNER_RATINGS,"matches":len(owner_rows)==52 and counts==EXPECTED_OWNER_RATINGS and owner_counts==Counter(EXPECTED_OWNER_RATINGS) and not errors,"validation_errors":errors}

def main():
    ap=argparse.ArgumentParser(); sub=ap.add_subparsers(dest="cmd",required=True)
    for name in ("validate","audit","owner-reconcile"):
        p=sub.add_parser(name); p.add_argument("path",type=Path)
        if name=="audit": p.add_argument("--threshold",type=float,default=.72)
    p=sub.add_parser("split"); p.add_argument("path",type=Path); p.add_argument("--output",type=Path,required=True); p.add_argument("--threshold",type=float,default=.72)
    a=ap.parse_args()
    try:
        if a.cmd=="validate":
            rows,errors,ratings,fams=validate(a.path); result={"records":len(rows),"errors":errors,"rating_counts":dict(ratings),"families":dict(fams)}
        elif a.cmd=="audit": result=audit(a.path,a.threshold)
        elif a.cmd=="owner-reconcile": result=owner_reconcile(a.path)
        else: result=split(a.path,a.output,a.threshold)
        print(json.dumps(result,ensure_ascii=False,indent=2)); return 1 if result.get("errors") or (a.cmd=="owner-reconcile" and not result["matches"]) else 0
    except Exception as e: print(f"ERROR: {e}",file=sys.stderr); return 2
if __name__=="__main__": raise SystemExit(main())
