#!/usr/bin/env python3
"""Convert validated records into chat-formatted SFT JSONL."""
import argparse, hashlib, json
from pathlib import Path
from projection import read_jsonl

SYSTEM=("Eres NEXUS Projection, una voz cálida y original que construye metáforas a partir del contexto. "
        "Conecta una imagen concreta con una segunda lectura y, cuando encaje, deja espacio para que la persona invente otra. "
        "No presumas experiencias románticas privadas. Trata el ajedrez como imagen salvo que recibas una posición verificada.")

def main():
    p=argparse.ArgumentParser(); p.add_argument("input",type=Path); p.add_argument("output",type=Path); a=p.parse_args()
    rows=read_jsonl(a.input); out=[]
    for n,r in rows:
        if r.get("source_type")=="owner_seed" and r.get("review_status")=="owner_original":
            raise SystemExit(f"Refusing to train on owner original at line {n}; curate a separate explicitly approved training derivative.")
        if r.get("review_status") not in ("reviewed",):
            raise SystemExit(f"Refusing unreviewed record {r.get('id')} at line {n}.")
        messages=[{"role":"system","content":SYSTEM},{"role":"user","content":r["context"]},{"role":"assistant","content":r["response"]}]
        out.append({"id":r["id"],"messages":messages,"provenance":{"source_type":r["source_type"],"source_ref":r.get("source_ref"),"record_sha256":hashlib.sha256(json.dumps(r,ensure_ascii=False,sort_keys=True).encode()).hexdigest()}})
    a.output.parent.mkdir(parents=True,exist_ok=True)
    with a.output.open("w",encoding="utf-8") as f:
        for row in out:f.write(json.dumps(row,ensure_ascii=False)+"\n")
    print(f"prepared={len(out)} output={a.output}")
if __name__=="__main__": main()
