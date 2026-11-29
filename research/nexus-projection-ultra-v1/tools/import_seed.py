#!/usr/bin/env python3
"""Integrity-checked import of the owner-provided R1-R6 archive."""
import argparse, collections, hashlib, json, pathlib, zipfile

EXPECTED={"ABSOLUTE CINEMA":8,"PEAK":29,"Buena":12,"Mejorable":3}
EXPECTED_FILES={"README.md","owner_ratings_r1_r6.jsonl"}

def category(r):
    rid=r["id"]
    if rid.startswith(("R1-","R2-","R3-")): return "chess_emotional"
    if rid=="R4-012" or any(w in r["context"].casefold() for w in ("amor","reciprocidad","libertad","camino compartido")): return "love_reciprocity"
    if any(w in r["context"].casefold() for w in ("recuerdo","antiguo","infancia","tiempo","melodía","melodia","fotografía","fotografia","reinicia")): return "nostalgia"
    if "destino" in r["context"].casefold(): return "philosophy_growth"
    if r["id"] in {"R4-003"}: return "everyday"
    if r["id"] in {"R5-002","R6-002"}: return "projection_battle"
    if r["id"] in {"R5-001","R5-003","R5-004","R6-001","R6-003","R6-004","R6-005"}: return "chess_emotional"
    return "other"

def main():
    p=argparse.ArgumentParser(); p.add_argument("archive",type=pathlib.Path); p.add_argument("--out",type=pathlib.Path,required=True); a=p.parse_args()
    archive=a.archive.read_bytes(); archive_sha=hashlib.sha256(archive).hexdigest()
    with zipfile.ZipFile(a.archive) as z:
        members=[i for i in z.infolist() if not i.is_dir()]
        names={i.filename for i in members}
        if names!=EXPECTED_FILES: raise SystemExit(f"Unexpected archive members: {sorted(names)}")
        if any(".." in pathlib.PurePosixPath(n).parts or pathlib.PurePosixPath(n).is_absolute() for n in names): raise SystemExit("Unsafe archive path")
        raw=z.read("owner_ratings_r1_r6.jsonl")
        source_readme=z.read("README.md")
    rows=[]
    for no,line in enumerate(raw.decode("utf-8").splitlines(),1):
        if not line.strip(): continue
        try:r=json.loads(line)
        except Exception as e: raise SystemExit(f"Invalid JSONL row {no}: {e}")
        if not all(k in r for k in ("id","context","response","owner_rating")): raise SystemExit(f"Missing owner field at row {no}")
        rows.append(r)
    counts=collections.Counter(r["owner_rating"] for r in rows)
    if len(rows)!=52 or counts!=EXPECTED: raise SystemExit(f"Owner record reconciliation failed: total={len(rows)}, ratings={dict(counts)}")
    ids=[r["id"] for r in rows]
    if len(ids)!=len(set(ids)): raise SystemExit("Duplicate owner IDs")
    a.out.mkdir(parents=True,exist_ok=True); original=a.out/"original"; original.mkdir(exist_ok=True)
    ztarget=original/a.archive.name; ztarget.write_bytes(archive)
    (original/"owner_ratings_r1_r6.jsonl").write_bytes(raw)
    (original/"README.md").write_bytes(source_readme)
    normalized=[]
    for r in rows:
        d=dict(r)  # original keys and values retained exactly
        d.update({"source_type":"owner_seed","source_ref":"owner_ratings_r1_r6.jsonl#"+r["id"],"human_rating":r["owner_rating"],"rating_provenance":"owner_rating (copied verbatim)","review_status":"owner_original","category":category(r),"scenario_family":"owner_seed_reference_only","chess_claim_status":"illustrative" if "ajedrez" in r["context"].casefold() or r["id"].startswith(("R1-","R2-","R3-","R5-","R6-")) else "not_applicable","fen":None,"pgn":None,"engine_evidence":None,"tags":["golden_owner_seed"]+( ["absolute_cinema_style_reference"] if r["owner_rating"]=="ABSOLUTE CINEMA" else [] )})
        normalized.append(d)
    target=a.out/"owner_seed.jsonl"
    target.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in normalized),encoding="utf-8")
    refs=a.out.parent/"golden"; refs.mkdir(parents=True,exist_ok=True)
    (refs/"owner_golden.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in normalized),encoding="utf-8")
    reference=[r for r in normalized if r["owner_rating"]=="ABSOLUTE CINEMA"]
    (refs/"absolute_cinema_style_refs.jsonl").write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in reference),encoding="utf-8")
    manifest={"archive_name":a.archive.name,"archive_sha256":archive_sha,"archive_bytes":len(archive),"source_jsonl":"original/owner_ratings_r1_r6.jsonl","source_jsonl_sha256":hashlib.sha256(raw).hexdigest(),"source_jsonl_bytes":len(raw),"importer":"tools/import_seed.py","owner_record_count":len(rows),"owner_rating_counts":dict(counts),"human_ratings_modified":False,"raw_source_bytes_preserved":True,"absolute_cinema_reference_ids":[r["id"] for r in reference],"chess_contexts":"illustrative; not verified with Stockfish"}
    (a.out/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"state":"PASS","manifest":str(a.out/"manifest.json"),"records":len(rows),"rating_counts":dict(counts),"zip_sha256":archive_sha,"jsonl_sha256":manifest["source_jsonl_sha256"]},ensure_ascii=False,indent=2))
if __name__=="__main__":main()
