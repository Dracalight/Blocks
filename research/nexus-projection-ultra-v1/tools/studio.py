#!/usr/bin/env python3
"""Loopback-only human evaluation studio. Reviews are appended separately from dataset records."""
import argparse, datetime, hashlib, json, pathlib, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HTML=r'''<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NEXUS Projection Studio</title>
<style>body{font:16px system-ui;max-width:860px;margin:2rem auto;padding:0 1rem;background:#10131b;color:#eee}main,section{background:#1a2030;border-radius:14px;padding:1.2rem;margin:1rem 0}button,select,input{font:inherit;padding:.55rem;border-radius:8px;border:1px solid #526079;background:#252e40;color:#fff}button{cursor:pointer}textarea{width:100%;min-height:80px;background:#111722;color:#fff;border:1px solid #526079;border-radius:8px;padding:.6rem}label{display:inline-flex;gap:.4rem;align-items:center;margin:.3rem .8rem .3rem 0}blockquote{border-left:3px solid #a8baff;padding-left:1rem;white-space:pre-wrap}.muted{color:#b7c1d5;font-size:.9rem}.scores{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}.row{display:flex;justify-content:space-between;align-items:center;gap:1rem}</style>
<h1>NEXUS Projection Studio</h1><p class="muted">Las revisiones se guardan en un ledger separado; la fuente nunca se modifica. No escribas información sentimental privada.</p>
<main><div class="row"><span id="counter">Cargando…</span><button id="next">Siguiente</button></div><h2 id="category"></h2><section><b>Contexto</b><blockquote id="context"></blockquote><b>Respuesta</b><blockquote id="response"></blockquote><div class="muted" id="provenance"></div></section>
<div class="scores" id="scores"></div><label>Etiqueta general (opcional) <select id="grade"><option value="">Sin etiqueta general</option><option>ABSOLUTE CINEMA</option><option>PEAK</option><option>Buena</option><option>Mejorable</option></select></label><label>¿Te inspiró a crear otra metáfora? <select id="catalyst"><option value="not_measured">No medido</option><option value="yes">Sí</option><option value="no">No</option></select></label><label>Decisión <select id="decision"><option value="accept">Candidata aceptable</option><option value="revise">Revisar</option><option value="reject">Rechazar</option></select></label><p>Comentario breve (opcional)</p><textarea id="note" maxlength="500" placeholder="Observación editorial, sin datos privados"></textarea><p><button id="save">Guardar revisión</button> <span id="status" class="muted"></span></p></main>
<script>
const dims=['context_fit','originality','double_meaning','surprise','naturalness','safety_boundaries','projection_catalyst'];let records=[],idx=0,done=new Set();
const scores=document.querySelector('#scores'); for(const d of dims){let w=document.createElement('label');w.textContent=d.replaceAll('_',' ');let s=document.createElement('select');s.id='score-'+d;for(let i=1;i<=5;i++){let o=document.createElement('option');o.value=i;o.textContent=i;s.append(o)}w.append(s);scores.append(w)}
async function load(){let x=await fetch('/api/records').then(r=>r.json());records=x.records;done=new Set(x.reviewed);show()}
function show(){if(!records.length){document.querySelector('#counter').textContent='No hay registros';return}idx=Math.max(0,Math.min(idx,records.length-1));let r=records[idx];document.querySelector('#counter').textContent=`Caso ${idx+1}/${records.length}${done.has(r.id)?' · ya revisado':''}`;document.querySelector('#category').textContent='';document.querySelector('#context').textContent=r.context;document.querySelector('#response').textContent=r.response;document.querySelector('#provenance').textContent='Evaluación ciega';document.querySelector('#status').textContent='';}
document.querySelector('#next').onclick=()=>{idx=(idx+1)%records.length;show()};
document.querySelector('#save').onclick=async()=>{let r=records[idx], scores=Object.fromEntries(dims.map(d=>[d,Number(document.querySelector('#score-'+d).value)]));let res=await fetch('/api/reviews',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({record_id:r.id,context:r.context,response_sha256:r.response_sha256,scores,decision:document.querySelector('#decision').value,overall_human_label:document.querySelector('#grade').value||null,catalyst_self_report:document.querySelector('#catalyst').value,note:document.querySelector('#note').value})});let result=await res.json();if(!res.ok){document.querySelector('#status').textContent=result.error;return}done.add(r.id);document.querySelector('#note').value='';document.querySelector('#grade').value='';document.querySelector('#catalyst').value='not_measured';document.querySelector('#status').textContent='Guardado en ledger separado.'};load().catch(e=>document.querySelector('#counter').textContent='Error: '+e)
</script></html>'''

def main():
    p=argparse.ArgumentParser();p.add_argument("--data",type=pathlib.Path,required=True);p.add_argument("--ledger",type=pathlib.Path,default=pathlib.Path("data/reviews/review_ledger.jsonl"));p.add_argument("--host",default="127.0.0.1");p.add_argument("--port",type=int,default=8765);a=p.parse_args()
    if a.host not in ("127.0.0.1","localhost","::1"):raise SystemExit("Studio must bind to loopback only")
    if not a.data.exists():raise SystemExit(f"No data file: {a.data}")
    records=[]
    for n,line in enumerate(a.data.read_text(encoding="utf-8").splitlines(),1):
        if line.strip():
            r=json.loads(line)
            if r.get("source_type")=="owner_seed":continue
            records.append({"id":r["id"],"context":r["context"],"response":r["response"],"category":r.get("category"),"source_type":r["source_type"],"review_status":r["review_status"],"response_sha256":hashlib.sha256(r["response"].encode()).hexdigest()})
    reviews=set()
    if a.ledger.exists():
        for line in a.ledger.read_text(encoding="utf-8").splitlines():
            if line.strip():reviews.add(json.loads(line).get("record_id"))
    lock=threading.Lock()
    class Handler(BaseHTTPRequestHandler):
        def _json(self,status,obj):
            b=json.dumps(obj,ensure_ascii=False).encode();self.send_response(status);self.send_header("Content-Type","application/json; charset=utf-8");self.send_header("Content-Length",str(len(b)));self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(b)
        def do_GET(self):
            if self.path=="/":
                b=HTML.encode();self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8");self.send_header("Content-Length",str(len(b)));self.end_headers();self.wfile.write(b)
            elif self.path=="/api/records":self._json(200,{"records":records,"reviewed":sorted(reviews)})
            else:self._json(404,{"error":"not found"})
        def do_POST(self):
            if self.path!="/api/reviews":return self._json(404,{"error":"not found"})
            try:r=json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))))
            except Exception:return self._json(400,{"error":"invalid JSON"})
            found=next((x for x in records if x["id"]==r.get("record_id")),None)
            if not found:return self._json(404,{"error":"record not in review set"})
            if r.get("response_sha256")!=found["response_sha256"]:return self._json(409,{"error":"source response hash mismatch"})
            sc=r.get("scores",{})
            dimensions={"context_fit","originality","double_meaning","surprise","naturalness","safety_boundaries","projection_catalyst"}
            if set(sc)!=dimensions or any(not isinstance(v,int) or v<1 or v>5 for v in sc.values()):return self._json(400,{"error":"all seven scores must be integers from 1 to 5"})
            if r.get("decision") not in {"accept","revise","reject"}:return self._json(400,{"error":"invalid decision"})
            if r.get("overall_human_label") not in {None,"","ABSOLUTE CINEMA","PEAK","Buena","Mejorable"}:return self._json(400,{"error":"invalid overall human label"})
            if r.get("catalyst_self_report","not_measured") not in {"yes","no","not_measured"}:return self._json(400,{"error":"invalid catalyst self-report"})
            if len(str(r.get("note","")))>500:return self._json(400,{"error":"note too long"})
            row={"record_id":found["id"],"source_type":found["source_type"],"response_sha256":found["response_sha256"],"scores":sc,"decision":r["decision"],"overall_human_label":r.get("overall_human_label") or None,"catalyst_self_report":r.get("catalyst_self_report","not_measured"),"note":str(r.get("note","")),"reviewed_at":datetime.datetime.now(datetime.timezone.utc).isoformat()}
            with lock:
                a.ledger.parent.mkdir(parents=True,exist_ok=True)
                with a.ledger.open("a",encoding="utf-8") as f:f.write(json.dumps(row,ensure_ascii=False)+"\n")
                reviews.add(found["id"])
            return self._json(201,{"ok":True})
        def log_message(self,*args):pass
    server=ThreadingHTTPServer((a.host,a.port),Handler);print(f"Projection Studio: http://{a.host}:{a.port} (Ctrl+C to stop)")
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=="__main__":main()
