"""rejudge_build.py <facts.json> <decisions/<rec>.txt> [v12 lines dir]
November re-judge: turns the steward's decision lines into <rec>.verdicts.json (STEWARD.md format + no_contact list).
Non-felt contacts and below-threshold scan candidates are decided by metrics.md (M0 and the no-contact table).
 -> <rec>.verdicts.json next to facts (STEWARD.md format)
dec.txt lines:  n|call|Name:sev,Name:sev|type|conf|why|lines_note      (contact incident n)
                id|call|Name:sev|type|conf|why                          (scan candidate id)
'#' comments. Felt incidents and flagged scan candidates MUST have a line."""
import json,sys,os,re,datetime,glob
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from rejudge_metrics import *; from rejudge_scanpol import check
PTS={0:0,1:0,2:-0.5,3:-1,4:-3,5:-5,6:-8,7:-12,8:-18,9:-25,10:-35}
fp,dp=sys.argv[1],sys.argv[2]; LD=sys.argv[3] if len(sys.argv)>3 else None
f=json.load(open(fp)); s=json.load(open(fp.replace('.facts.json','.scan.json')))
D={}
for ln in open(dp):
    ln=ln.strip()
    if not ln or ln.startswith('#'): continue
    p=[x.strip() for x in ln.split('|')]
    while len(p)<7: p.append('')
    D[p[0]]=p
labels=list(f['drivers'])
def lab(name, pool):
    c=[l for l in pool if name.lower() in l.lower()]
    if len(c)!=1:
        c2=[l for l in c if re.sub(r' \[S\d+\]$','',l).lower().endswith(name.lower()) or l.lower().startswith(name.lower())]
        if len(c2)==1: return c2[0]
        raise SystemExit(f'driver {name!r} -> {c} in {fp}')
    return c[0]
def faults(spec,pool):
    out=[]
    for x in [y for y in spec.split(',') if y.strip()]:
        nm,sv=x.rsplit(':',1); sv=int(sv); L=lab(nm.strip(),pool)
        out.append(dict(driver=L,sev=sv,points=PTS[sv]))
    return out
def lines_for(n):
    if not LD: return 'not run',None
    p=os.path.join(LD,f"{f['recording']}_{n}.json")
    if not os.path.exists(p): return 'not run',None
    try: L=json.load(open(p))
    except Exception: return 'not run',None
    if not L: return 'not run',None
    bl=sorted({b for it in L for t in it['touches'] for b in t['blame']})
    notes=[w for it in L for w in it.get('giveway',[])]
    return bl or ['nobody'], notes
def auto_note(base,inc):
    la=base.get('lines_at_fault')
    if la in ('not run',None) or base.get('lines_note'): return
    mine={a['driver'] for a in base['at_fault']}; ln={x for x in la if x!='nobody'}
    base['lines_agree']= mine==ln
    if mine==ln: return
    p=os.path.join(LD,f"{f['recording']}_{inc['n']}.json"); L=json.load(open(p))
    ws=[w for it in L for t in it['touches'] for w in t['why']]
    base['lines_note']='Lines: '+'; '.join(ws)[:300]+'. Kept: '+base['type'].lower()+(' (the lines have no harm gate, so a light touch stays light).' if base['call'] in ('none','ri') else ' (see why; the lines do not know rejoins, slow or sliding cars, and blame moves of 0.45-0.6 m that are inside normal line drift).')
AI0=f.get('ai_took_over') or {}
def _ts(x):
    m=re.search(r'(\d+):(\d+(?:\.\d+)?)',x); return int(m.group(1))*60+float(m.group(2))
AI={k:_ts(v) for k,v in AI0.items()}
def ai_at(lab,t): return lab in AI and t>=AI[lab]
incs=[]; missing=[]
for inc in f['incidents']:
    n=str(inc['n']); fe=felt(inc,inc['lap']); dr=draft(inc)
    la,ln=lines_for(inc['n'])
    base=dict(n=inc['n'],time=inc['start'],lap=inc['lap'],cars=inc['cars'],touches=len(inc['touches']),lines_at_fault=la,source='ai',
              metric_flags=[x for t in dr['touches'] for x in t['flags']])
    if ln: base['expected_lines_notes']=ln
    if n in D:
        p=D[n]; af=faults(p[2],inc['cars']) if p[1] in('fault','both') else []
        base.update(call=p[1],at_fault=af,type=p[3],sev=max([a['sev'] for a in af],default=0),confidence=p[4] or 'medium',why=p[5])
        if p[6]: base['lines_note']=p[6]
        auto_note(base,inc)
    elif inc.get('after_finish'):
        base.update(call='none',at_fault=[],type='After the finish line',sev=0,confidence='high',why='Touch after the chequered flag: ignored.')
    elif not fe:
        # metrics.md M0: not felt -> none, unless a clear fault metric fires (then sev 1-2)
        best=None
        for t in dr['touches']:
            strong=[x for x in t['flags'] if x[:2] in ('M3','M4','M5','M6','M7','M8') or (x.startswith('M1') and 'closing' in x and int(re.search(r'closing (-?\d+)',x).group(1))>=10)]
            if t['at_fault'] and strong and not any(ai_at(a,_ts(t['time'])) for a in t['at_fault']): best=(t,strong); break
        if best:
            t,strong=best; af=[dict(driver=a,sev=t['sev'],points=PTS[t['sev']]) for a in t['at_fault']]
            base.update(call='both' if len(af)>1 else 'fault',at_fault=af,type='Light touch: '+strong[0][3:].split(' (')[0],sev=t['sev'],confidence='medium',
                        why=f"Light touch at {t['time']}, nobody lost real time or a place ({strong[0][3:]}). Tiny fault, sev {t['sev']}.")
        else:
            base.update(call='none',at_fault=[],type='Light touch, no effect',sev=0,confidence='high',why='Barely-felt touch: nobody lost real time, spun, went off or lost a place.')
    else:
        missing.append(n); continue
    for a in base['at_fault']:
        if ai_at(a['driver'],_ts(base['time'])): print('WARN AI-driven car charged',n,a['driver'])
    incs.append(base)
cands=[]
for c in s['candidates']:
    if c['kind']=='contact': continue
    ok,why=check(c)
    e=dict(id=c['id'],kind=c['kind'],time=c['time'],lap=c['lap'],cars=c['cars'],measured=why,source='ai')
    if c['id'] in D:
        p=D[c['id']]; af=faults(p[2],c['cars']) if p[1] in('fault','both') else []
        e.update(call=p[1],at_fault=af,type=p[3],sev=max([a['sev'] for a in af],default=0),confidence=p[4] or 'medium',why=p[5])
    elif not ok:
        e.update(call='none',at_fault=[],type='No incident',sev=0,confidence='high',why='Below the metrics.md thresholds: the other car did not have to react / no real danger.')
    else:
        missing.append(c['id']); continue
    cands.append(e)
if missing:
    print('MISSING',len(missing),' '.join(missing)); sys.exit(1)
pts={}
for x in incs+cands:
    for a in x['at_fault']: pts[a['driver']]=pts.get(a['driver'],0)+a['points']
out=dict(recording=f['recording'],track=f['track'],judged_at=datetime.datetime.now(datetime.UTC).replace(tzinfo=None).isoformat(timespec='seconds')+'Z',steward='AI steward, November re-judge',
         metrics='grading/ai-steward/rejudge/metrics.md',incidents=incs,no_contact=cands,
         summary=dict(incidents=len(incs),faults=sum(x['call']=='fault' for x in incs),both=sum(x['call']=='both' for x in incs),ri=sum(x['call']=='ri' for x in incs),none=sum(x['call']=='none' for x in incs),
                      no_contact_faults=sum(x['call'] in('fault','both') for x in cands),points={k:v for k,v in sorted(pts.items(),key=lambda kv:kv[1])}))
json.dump(out,open(fp.replace('.facts.json','.verdicts.json'),'w'),indent=1)
print('OK',f['recording'],out['summary'])
