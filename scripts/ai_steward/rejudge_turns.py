"""Renumber the turn numbers in the November re-judge texts from braking corners to official turns (turns.py).
Writes the mapping to rejudge/round2/turns.json and marks each file ('turns': 'official') so it runs once."""
import json, glob, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import scene, turns
R = os.path.join(HERE, '..', '..', 'grading', 'ai-steward', 'rejudge') + '/'
TOK = re.compile(r'\bT(\d{1,2})\b')
out = json.load(open(R + 'round2/turns.json')) if os.path.exists(R + 'round2/turns.json') else {}


def fix(s, m):
    return TOK.sub(lambda g: f"T{m.get(int(g.group(1)), int(g.group(1)))}", s) if isinstance(s, str) else s


def walk(o, m, keys=('why', 'type', 'lines_note', 'where', 'phase_text', 'text', 'summary')):
    if isinstance(o, dict):
        for k, v in o.items():
            if k in keys and isinstance(v, str): o[k] = fix(v, m)
            else: walk(v, m, keys)
    elif isinstance(o, list):
        for v in o: walk(v, m, keys)


for p in sorted(glob.glob(R + '2026-11-*/*.verdicts.json')):
    rec = os.path.basename(p).replace('.verdicts.json', '')
    V = json.load(open(p))
    if V.get('turns') == 'official': continue
    Rc = scene.race(rec)
    m = turns.apex_to_turn(Rc.apex, Rc.curv, scene.BIN, Rc.track)
    out[rec] = {str(k): v for k, v in m.items()}
    walk(V['incidents'], m); walk(V['no_contact'], m); V['turns'] = 'official'
    json.dump(V, open(p, 'w'), indent=1, ensure_ascii=False)
    fp = p.replace('verdicts', 'facts'); F = json.load(open(fp))
    if F.get('turns') != 'official':
        walk(F['incidents'], m); F['turns'] = 'official'
        json.dump(F, open(fp, 'w'), separators=(',', ':'), ensure_ascii=False)
    print(rec, Rc.track, m)
json.dump(out, open(R + 'round2/turns.json', 'w'), indent=1)
