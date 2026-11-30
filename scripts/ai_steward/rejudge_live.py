"""November re-judge, final step (GreMi 30 Nov 2026): the re-judge verdicts become the November calls.

    python3 scripts/ai_steward/rejudge_live.py                 # writes grading/frozen-calls.json
    python3 scripts/ai_steward/rejudge_live.py --out X.json    # writes a copy (preview), repo untouched

For every race file in grading/ai-steward/rejudge/map.json:
  - a race without a recording (GreMi: drop it) gets no entry: no incidents, shown as not judged (no recording);
  - otherwise its frozen entry is REPLACED by the re-judge calls: every contact incident of the facts sheet
    (to_live.convert) plus every no-contact scan candidate called fault/both/ri (failed take-outs, unsafe
    rejoins, brake tests, ...). Nothing of the engine or of the old staff-page grades is kept (GreMi's answer 2:
    the AI judges everything itself; his grades were evidence, not answers). The old entry goes to
    grading/ai-steward/engine-calls-before.json (to go back).
  - the entry is marked "rejudged": "<day>". freeze_calls.py then never puts an older staff grade back in, and
    safety_rating.py ignores staff-page incident changes made before that day; changes made after it (a protest
    on the new call) still apply.
Drivers are written as {S<slot>} tokens (roster.py), so a later name change never leaves a wrong name.
"""
import json, os, sys, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from to_live import convert, tokens, clock, FROZEN, BEFORE, ROOT   # noqa: E402

SRC = os.path.join(ROOT, 'grading', 'ai-steward')
RJ = os.path.join(SRC, 'rejudge')


def no_contact(v, cand, D, off, roster):
    """One scan-candidate call -> one verdict-file incident (same shape as live_calls.convert)."""
    call = v.get('call')
    cars = [int(x) for x in cand.get('car_ids') or []]
    if len(cars) < 2:
        return None, f"{v['id']}: one car only, no SR row"
    t0 = float(cand['t']); t1 = float(cand.get('te', t0))
    faults = []
    for af in (v.get('at_fault') or []) if call in ('fault', 'both') else []:
        car = D.get(af.get('driver'))
        if car is None:
            return None, f"{v['id']}: driver {af.get('driver')!r} not in the facts"
        faults.append((car, int(af.get('sev') or v.get('sev') or 1), af.get('type') or v.get('type') or ''))
    for car, _, _ in faults:
        if car not in cars: cars.append(car)
    contacts = []
    for car, sev, typ in faults:
        other = next((x for x in cars if x != car), car)
        contacts.append(dict(a=car, b=other, t=round(t0 + off, 2), rule='AI', severity=sev, at_fault=[car],
                             verdict='{S%d} at fault' % car, why=typ))
    if not contacts:
        contacts = [dict(a=cars[0], b=cars[1], t=round(t0 + off, 2), rule='AI', severity=0, at_fault=[],
                         verdict='racing incident', why='')]
    fl = [f[0] for f in faults]
    why = tokens((v.get('why') or '').strip(), D, roster)
    return dict(t0=round(t0 + off, 2), t1=round(t1 + off, 2), lap=v.get('lap') or cand.get('lap'), kind='incident',
                cars=cars, roles={str(x): 'contact' for x in cars}, rule='AI', severity=max([f[1] for f in faults] or [0]),
                verdict='racing incident' if not fl else ' + '.join('{S%d}' % x for x in fl) + ' at fault',
                why=why, at_fault=fl, contacts=contacts,
                ai=dict(type=v.get('type'), call=call, kind=v.get('kind') or cand.get('kind'), id=v['id'],
                        confidence=v.get('confidence'), source='ai-rejudge',
                        points={a.get('driver'): a.get('points') for a in v.get('at_fault') or []})), None


def build(file, m):
    base = os.path.join(RJ, m['date'], m['rec'])
    V = json.load(open(base + '.verdicts.json')); F = json.load(open(base + '.facts.json'))
    S = json.load(open(base + '.scan.json'))
    rp = os.path.join(SRC, 'roster', file)
    roster = json.load(open(rp)) if os.path.exists(rp) else None
    incs, problems = convert(file, m, V, F, roster)
    for i in incs:
        i['ai']['source'] = 'ai-rejudge'
    cand = {c['id']: c for c in S.get('candidates') or []}
    for v in V.get('no_contact') or []:
        if v.get('call') not in ('fault', 'both', 'ri'):
            continue
        c = cand.get(v['id'])
        if c is None:
            problems.append(f"{v['id']}: not in the scan"); continue
        inc, p = no_contact(v, c, F['drivers'], m['offset'], roster)
        if p: problems.append(p)
        if inc: incs.append(inc)
    return sorted(incs, key=lambda i: i['t0']), problems


def main():
    out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else FROZEN
    now = datetime.datetime.now(datetime.timezone.utc)
    today = now.date().isoformat()
    stamp = os.environ.get('REJUDGE_AT') or now.strftime('%Y-%m-%dT%H:%M:%SZ')
    mp = json.load(open(os.path.join(RJ, 'map.json')))
    store = json.load(open(FROZEN)); races = store['races']
    try: before = json.load(open(BEFORE))
    except (OSError, ValueError): before = {}
    total = 0; report = []
    for file, m in sorted(mp.items()):
        old = races.get(file)
        if old is not None and old.get('rejudged') is None:
            before.setdefault(file, old)
        if not m.get('rec'):
            # no recording: nothing can be judged, the race stays 'not judged (no recording)' like before
            if races.pop(file, None) is not None: report.append(f"{file}: old calls removed")
            report.append(f"{file}: dropped ({m.get('dropped')})"); continue
        incs, problems = build(file, m)
        races[file] = {'v': (old or {}).get('v', 1) + 1, 'frozen': today, 'source': 'ai-rejudge', 'rejudged': stamp,
                       'recording': m.get('rec_file') or (m['rec'] + '_Race.gmtel.gz'), 'offset': m['offset'],
                       'incidents': incs}
        total += len(incs)
        report.append(f"{file}: {len(incs)} incidents" + (' | ' + '; '.join(problems) if problems else ''))
    with open(out, 'w', encoding='utf-8') as fh:
        fh.write('{"races":{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v, separators=(',', ':'), sort_keys=True)
                                             for k, v in sorted(races.items())) + '\n}}\n')
    if out == FROZEN:
        json.dump(before, open(BEFORE, 'w'), separators=(',', ':'), sort_keys=True)
    print('\n'.join(report))
    print(len(mp), 'November races,', total, 'AI incidents ->', out)


if __name__ == '__main__':
    main()
