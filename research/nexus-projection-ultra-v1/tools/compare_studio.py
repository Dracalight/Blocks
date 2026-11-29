#!/usr/bin/env python3
"""Blind A/B preference review on loopback. Expected JSONL fields include response_id_a/b."""
import argparse,datetime,hashlib,json,pathlib,random,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer

HTML=r'''<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Projection A/B Review</title><style>body{font:16px system-ui;max-width:850px;margin:2rem auto;padding:1rem;background:#111722;color:#eee}main,article{background:#1d2635;padding:1rem;border-radius:12px;margin:1rem 0}button{font:inherit;background:#33425a;color:white;border:0;border-radius:8px;padding:.7rem;cursor:pointer}blockquote{white-space:pre-wrap}article{min-height:120px}</style><h1>Comparación ciega</h1><p>Elige la respuesta que encaja mejor. No se muestran el modelo ni sus etiquetas.</p><main><div id="n"></div><b>Contexto</b><blockquote id="ctx"></blockquote><article><b>Respuesta A</b><blockquote id="a"></blockquote></article><article><b>Respuesta B</b><blockquote id="b"></blockquote></article><button onclick="vote('A')">A gana</button> <button onclick="vote('tie')">Empate</button> <button onclick="vote('B')">B gana</button> <button onclick="next()">Siguiente</button> <span id="msg"></span></main><script>let rows=[],i=0;async function init(){rows=(await fetch('/api/pairs').then(r=>r.json())).pairs;show()}function show(){if(!rows.length)return;let r=rows[i];document.querySelector('#n').textContent=`Par ${i+1} de ${rows.length}`;document.querySelector('#ctx').textContent=r.context;document.querySelector('#a').textContent=r.left;document.querySelector('#b').textContent=r.right;document.querySelector('#msg').textContent=''}async function vote(v){let r=rows[i],x=await fetch('/api/vote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:r.token,vote:v})});document.querySelector('#msg').textContent=x.ok?'Guardado.':'No se pudo guardar.'}function next(){i=(i+1)%rows.length;show()}init()</script></html>'''

def main():
    p=argparse.ArgumentParser();p.add_argument("--pairs",type=pathlib.Path,required=True);p.add_argument("--ledger",type=pathlib.Path,default=pathlib.Path("data/reviews/pairwise_ledger.jsonl"));p.add_argument("--port",type=int,default=8766);p.add_argument("--seed",type=int,default=20261129);a=p.parse_args()
    rows=[]
    for n,line in enumerate(a.pairs.read_text(encoding="utf-8").splitlines(),1):
        if not line.strip():continue
        r=json.loads(line)
        if not all(isinstance(r.get(k),str) and r[k] for k in ("pair_id","context","response_a","response_b","response_id_a","response_id_b","model_a","model_b")):raise SystemExit(f"pair line {n} missing fields")
        rng=random.Random(a.seed+n);swap=bool(rng.getrandbits(1));left,right=(r["response_b"],r["response_a"]) if swap else (r["response_a"],r["response_b"])
        rows.append({"token":hashlib.sha256(f"{a.seed}:{n}:{r['pair_id']}".encode()).hexdigest()[:24],"pair_id":r["pair_id"],"context":r["context"],"left":left,"right":right,"left_id":r["response_id_b"] if swap else r["response_id_a"],"right_id":r["response_id_a"] if swap else r["response_id_b"],"left_model":r["model_b"] if swap else r["model_a"],"right_model":r["model_a"] if swap else r["model_b"],"left_hash":hashlib.sha256(left.encode()).hexdigest(),"right_hash":hashlib.sha256(right.encode()).hexdigest()})
    by_token={r["token"]:r for r in rows};votes=set();voted_pairs=set();lock=threading.Lock()
    class H(BaseHTTPRequestHandler):
        def out(self,s,obj):
            b=json.dumps(obj,ensure_ascii=False).encode();self.send_response(s);self.send_header("Content-Type","application/json; charset=utf-8");self.send_header("Content-Length",str(len(b)));self.end_headers();self.wfile.write(b)
        def do_GET(self):
            if self.path=="/":
                b=HTML.encode();self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8");self.send_header("Content-Length",str(len(b)));self.end_headers();self.wfile.write(b)
            elif self.path=="/api/pairs":self.out(200,{"pairs":[{k:r[k] for k in ("token","context","left","right")} for r in rows]})
            else:self.out(404,{"error":"not found"})
        def do_POST(self):
            if self.path!="/api/vote":return self.out(404,{"error":"not found"})
            try:x=json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))));r=by_token[x["token"]]
            except Exception:return self.out(400,{"error":"invalid vote"})
            if x.get("vote") not in {"A","B","tie"}:return self.out(400,{"error":"invalid vote"})
            if r["pair_id"] in voted_pairs:return self.out(409,{"error":"already voted"})
            winner=None if x["vote"]=="tie" else (r["left_model"] if x["vote"]=="A" else r["right_model"])
            winner_id=None if x["vote"]=="tie" else (r["left_id"] if x["vote"]=="A" else r["right_id"])
            loser_id=None if x["vote"]=="tie" else (r["right_id"] if x["vote"]=="A" else r["left_id"])
            row={"pair_id":r["pair_id"],"vote":x["vote"],"winner_id":winner_id,"loser_id":loser_id,"winner_model_internal":winner,"left_model_internal":r["left_model"],"right_model_internal":r["right_model"],"left_sha256":r["left_hash"],"right_sha256":r["right_hash"],"preference_source":"human_pairwise","reviewed_at":datetime.datetime.now(datetime.timezone.utc).isoformat()}
            with lock:
                a.ledger.parent.mkdir(parents=True,exist_ok=True)
                with a.ledger.open("a",encoding="utf-8") as f:f.write(json.dumps(row,ensure_ascii=False)+"\n")
                votes.add(r["token"]);voted_pairs.add(r["pair_id"])
            self.out(201,{"ok":True})
        def log_message(self,*args):pass
    if a.ledger.exists():
        for l in a.ledger.read_text(encoding="utf-8").splitlines():
            if l.strip():
                try:voted_pairs.add(json.loads(l).get("pair_id"))
                except Exception:pass
    server=ThreadingHTTPServer(("127.0.0.1",a.port),H);print(f"Blind comparison: http://127.0.0.1:{a.port}")
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=="__main__":main()
