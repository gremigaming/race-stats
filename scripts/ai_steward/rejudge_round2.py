"""Apply round 2 of the November re-judge (grading/ai-steward/rejudge/round2/overrides.py) to the verdicts files.
Keeps the first-round files in round2/orig/. Usage: rejudge_round2.py [--weave-scan DIR]"""
import json, glob, os, sys, shutil, statistics, importlib.util
R = os.path.join(os.path.dirname(__file__), '..', '..', 'grading', 'ai-steward', 'rejudge') + '/'
PTS = {0: 0, 1: 0, 2: -0.5, 3: -1, 4: -3, 5: -5, 6: -8, 7: -12, 8: -18, 9: -25, 10: -35}
spec = importlib.util.spec_from_file_location('ov', R + 'round2/overrides.py'); ov = importlib.util.module_from_spec(spec); spec.loader.exec_module(ov)
ORIG = R + 'round2/orig/'
os.makedirs(ORIG, exist_ok=True)


def path(date, trk):
    ps = [p for p in sorted(glob.glob(f'{R}{date}/*.verdicts.json')) if json.load(open(p))['track'] == trk]
    if len(ps) != 1: raise SystemExit(f'{date} {trk}: {len(ps)} files')
    return ps[0]


def fresh(p):
    o = ORIG + os.path.basename(p)
    if not os.path.exists(o): shutil.copy(p, o)
    return json.load(open(o))


cache = {}
def get(p):
    if p not in cache: cache[p] = (fresh(p), json.load(open(p.replace('verdicts', 'facts'))))
    return cache[p]


done = 0
for date, trk, key, call, drivers, typ, why in ov.O:
    p = path(date, trk); V, F = get(p)
    x = next(x for x in V['incidents'] + V['no_contact'] if x.get('n', x.get('id')) == key)
    fi = next((i for i in F['incidents'] if i['n'] == key), None) if 'n' in x else None
    def label(part):
        ls = [d for d in F['drivers'] if part in d]
        if len(ls) != 1: raise SystemExit(f'{date} {trk} {key}: driver {part!r} -> {ls}')
        return ls[0]
    if call == 'keep':
        for part, sev, t, ti in drivers:
            a = next(a for a in x['at_fault'] if part in a['driver'])
            a['sev'] = sev; a['points'] = PTS[sev]
            for q in a.get('touches') or []: q['sev'] = min(q.get('sev') or sev, sev)
    else:
        af = []
        for part, sev, t, ti in drivers:
            lab = label(part); old = next((a for a in x.get('at_fault') or [] if a['driver'] == lab), None)
            t = t or (old or {}).get('type') or x.get('type')
            tch = []
            if fi:
                if ti is not None: tm = fi['touches'][ti]['time']
                elif old and old.get('touches'): tm = old['touches'][0]['time']
                else: tm = next((q['time'] for q in fi['touches'] if lab in q['cars']), fi['touches'][0]['time'])
                tch = [dict(time=tm, sev=sev, type=t)]
            af.append(dict(driver=lab, touches=tch, sev=sev, points=PTS[sev], type=t))
        x['at_fault'] = af; x['call'] = call
        x['sev'] = max([a['sev'] for a in af] or [0])
    if call != 'keep':
        x['type'] = typ or (af[0]['type'] if call in ('fault', 'both') and af else x.get('type'))
    else:
        x['sev'] = max(a['sev'] for a in x['at_fault'])
    if why: x['why'] = why
    x['round2'] = True
    done += 1

# weaving: only big swings count
wdir = sys.argv[sys.argv.index('--weave-scan') + 1] if '--weave-scan' in sys.argv else '/tmp/ai-steward/scan/'
sw = {}
for p in sorted(glob.glob(f'{R}2026-11-*/*.verdicts.json')):
    V, F = get(p); rec = os.path.basename(p).replace('.verdicts.json', '')
    for x in V['no_contact']:
        if not x['id'].startswith('weave') or x.get('call') not in ('fault', 'both') or x.get('round2'): continue
        S = json.load(open(wdir + rec + '.json'))
        c = next((c for c in S['candidates'] if c['id'] == x['id']), None)
        if c is None or 'swing_m' not in c: raise SystemExit(f'no swings for {rec} {x["id"]}')
        med = statistics.median(c['swing_m']); sw[f'{rec}|{x["id"]}'] = c['swing_m']
        if med < ov.WEAVE_MIN_MEDIAN_M:
            x.update(call='none', at_fault=[], sev=0, type='Not weaving', round2=True,
                     why=f"Small steering corrections (direction changes of {', '.join(f'{v:.1f}' for v in c['swing_m'])} m), not weaving. Weaving means big direction changes.")
            done += 1
json.dump(sw, open(R + 'round2/weave-swings.json', 'w'), indent=1)
for p, (V, F) in cache.items():
    json.dump(V, open(p, 'w'), indent=1, ensure_ascii=False)
print('changed', done)
