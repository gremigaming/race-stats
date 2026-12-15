"""Show every touch of frozen live-steward incidents again (GreMi, 15 Dec 2026: "always show all touches").

Before 15 Dec, live_calls.convert() folded a driver's other own-fault touches into one row with his total, so
the incident viewer lost them (1213-MEX-15). This rebuilds only the `contacts` of frozen AI incidents from the
steward's calls; verdicts, ids and points stay (asserts every driver keeps the same highest severity).

    python3 scripts/ai_steward/refreeze_touches.py JUDGED.json SESSIONS_DIR   # judged = live server /steward/judged
"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from live_calls import convert, FROZEN

judged, sessions = json.load(open(sys.argv[1])), sys.argv[2]
fz = json.load(open(FROZEN, encoding='utf-8'))
changed = 0
for file, race in fz['races'].items():
    calls = (judged.get(race.get('sid')) or {}).get('calls') or {}
    if not calls or not any((i.get('ai') or {}).get('source') == 'ai-live' for i in race['incidents']):
        continue
    png = json.load(open(os.path.join(sessions, file)))
    nm = {x['index']: re.sub(r'\s+', ' ', x['driver-name']).strip() for x in png.get('classification-data') or []}
    name = lambda i: nm.get(i, f'car {i}')  # noqa: E731
    for inc in race['incidents']:
        ai = inc.get('ai') or {}
        c = calls.get(ai.get('id'))
        if ai.get('source') != 'ai-live' or not c:
            continue
        off = round(inc['t0'] - float(c['t0']), 2)
        new = convert({ai['id']: c}, off, name)
        if not new:
            continue
        nc = [{k: x[k] for k in ("a", "b", "t", "rule", "severity", "verdict", "why", "at_fault", "total") if k in x} for x in new[0]['contacts']]
        top = lambda cs: {d: max(x['severity'] for x in cs if d in x['at_fault']) for x in cs for d in x['at_fault']}  # noqa: E731
        was, now = top(inc['contacts']), top(nc)
        if set(was) != set(now):   # a later re-judge or staff fix changed who is at fault: leave it
            print('skip (other drivers at fault now)', inc.get('id'), was, now)
            continue
        if was != now:   # severities lowered later (4 Dec): keep the frozen ones, per-touch rows never above them
            for x in nc:
                for d in x['at_fault']:
                    x['severity'] = was[d] if x.get('total') and x['at_fault'] == [d] else min(x['severity'], was[d])
            if top(nc) != was:
                print('skip (points would change)', inc.get('id'), was, top(nc))
                continue
        if len(nc) != len(inc['contacts']) or any(x.get('total') for x in nc):
            changed += len(nc) != len(inc['contacts'])
            if len(nc) != len(inc['contacts']):
                print(inc.get('id'), len(inc['contacts']), '->', len(nc))
            inc['contacts'] = nc
with open(FROZEN, 'w', encoding='utf-8') as fh:   # the same layout as freeze_calls.py writes
    fh.write('{"races":{\n' + ",\n".join(json.dumps(k) + ":" + json.dumps(v, separators=(",", ":"), sort_keys=True)
                                         for k, v in sorted(fz['races'].items())) + "\n}}\n")
print('incidents with more touches shown:', changed)
