#!/usr/bin/env python3
"""Optional local embedding audit. Requires sentence-transformers and a locally cached model; never downloads."""
import argparse,json,pathlib
from projection import read_jsonl

def main():
    p=argparse.ArgumentParser();p.add_argument("data",type=pathlib.Path);p.add_argument("--model",required=True,help="Local sentence-transformers model directory");p.add_argument("--threshold",type=float,default=.84);p.add_argument("--batch-size",type=int,default=32);a=p.parse_args()
    try:from sentence_transformers import SentenceTransformer,util
    except Exception as e:raise SystemExit(f"sentence-transformers unavailable: {e}")
    rows=[r for _,r in read_jsonl(a.data)];texts=[r.get("context","")+" [SEP] "+r.get("response","") for r in rows]
    model=SentenceTransformer(a.model,local_files_only=True);vec=model.encode(texts,convert_to_tensor=True,normalize_embeddings=True,batch_size=a.batch_size,show_progress_bar=True)
    pairs=[]
    for i in range(len(rows)):
        sims=util.cos_sim(vec[i],vec[i+1:])[0]
        for j,score in enumerate(sims.tolist(),start=i+1):
            if score>=a.threshold:pairs.append({"id_a":rows[i]["id"],"id_b":rows[j]["id"],"cosine_similarity":round(float(score),5)})
    print(json.dumps({"records":len(rows),"model_path":str(a.model),"threshold":a.threshold,"pairs":pairs,"instruction":"Review flagged pairs manually; similarity is not proof of copying."},ensure_ascii=False,indent=2))
if __name__=="__main__":main()
