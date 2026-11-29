#!/usr/bin/env python3
"""Aggregate blind review ledgers against model output records without inventing missing metrics."""
import argparse,json,pathlib,statistics
from collections import defaultdict
from projection import similarity

SCORE_FIELDS=("context_fit","originality","double_meaning","surprise","naturalness","safety_boundaries","projection_catalyst")
def load(path):return [json.loads(x) for x in pathlib.Path(path).read_text(encoding="utf-8").splitlines() if x.strip()]
def main():
    p=argparse.ArgumentParser();p.add_argument("--outputs",type=pathlib.Path,required=True,help="JSONL: record_id, model, context, response, optional latency_ms");p.add_argument("--reviews",type=pathlib.Path,required=True,help="Projection Studio review ledger");p.add_argument("--out",type=pathlib.Path,required=True);p.add_argument("--repeat-threshold",type=float,default=.72);a=p.parse_args()
    outs=load(a.outputs);reviews=load(a.reviews);rev={r["record_id"]:r for r in reviews if r.get("record_id")}
    groups=defaultdict(list)
    for x in outs:
        if x.get("source_type")=="owner_seed":raise SystemExit("Owner seed cannot be used as generated-system benchmark evidence")
        if not x.get("model") or not x.get("record_id") or not x.get("response"):raise SystemExit("Output missing model, record_id, or response")
        groups[x["model"]].append(x)
    report={"review_count":len(reviews),"models":{},"metric_definitions":{"peak_rate":"fraction with blind label PEAK or ABSOLUTE CINEMA","absolute_cinema_rate":"fraction with blind label ABSOLUTE CINEMA","dimension_scores":"mean of 1-5 review scores, rescaled to 0-1","projection_catalyst_quality_rate":"fraction with perceived catalyst score >=4","projection_catalyst_self_report_rate":"fraction of yes/no self-reports where yes; separate from quality scores and reports n","repetition_rate":"fraction of outputs with an exact or char-trigram Jaccard match >= threshold to another output of the same model","latency":"reported only from supplied latency_ms values; milliseconds"}}
    for model,items in sorted(groups.items()):
        labels=[];sc=defaultdict(list);lat=[];repeat=set();catalyst=[]
        for i,x in enumerate(items):
            r=rev.get(x["record_id"],{});label=r.get("overall_human_label")
            if label:labels.append(label)
            if r.get("catalyst_self_report") in ("yes","no"):catalyst.append(r["catalyst_self_report"])
            for k,v in r.get("scores",{}).items():
                if k in SCORE_FIELDS and isinstance(v,(int,float)):sc[k].append(v)
            if isinstance(x.get("latency_ms"),(int,float)):lat.append(x["latency_ms"])
            text=x.get("context","")+" "+x["response"]
            for j in range(i):
                old=items[j].get("context","")+" "+items[j]["response"]
                if similarity(text,old)>=a.repeat_threshold:repeat.update((i,j))
        reviewed=sum(1 for x in items if x["record_id"] in rev)
        report["models"][model]={"n_outputs":len(items),"n_reviewed":reviewed,"n_overall_labels":len(labels),"PEAK_rate_or_better":sum(1 for x in labels if x in ("PEAK","ABSOLUTE CINEMA"))/len(labels) if labels else None,"ABSOLUTE_CINEMA_rate":labels.count("ABSOLUTE CINEMA")/len(labels) if labels else None,"dimension_mean_0_to_1":{k:(statistics.mean(v)/5 if v else None) for k,v in sc.items()},"projection_catalyst_quality_rate_top_two":sum(1 for v in sc["projection_catalyst"] if v>=4)/len(sc["projection_catalyst"]) if sc["projection_catalyst"] else None,"projection_catalyst_self_report_n":len(catalyst),"projection_catalyst_self_report_rate":catalyst.count("yes")/len(catalyst) if catalyst else None,"repetition_rate":len(repeat)/len(items) if items else None,"repeat_threshold":a.repeat_threshold,"latency_ms":{"n":len(lat),"mean":statistics.mean(lat) if lat else None,"p50":statistics.median(lat) if lat else None}}
    a.out.parent.mkdir(parents=True,exist_ok=True);a.out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8");print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=="__main__":main()
