"""AI steward, last step (no AI): the steward's verdicts become the live calls (GreMi, 29 Nov 2026).

    python3 scripts/ai_steward/to_live.py            # every race in grading/ai-steward/live-map.json

For each race file in live-map.json ({race file: {rec, date, offset}}; offset = race-file clock minus the
recording clock) whose <rec>.verdicts.json exists, the race's entry in grading/frozen-calls.json is replaced
by the AI steward's calls (the frozen restore then gives them to the site and the live server). Incidents
GreMi or staff graded on the staff page (precedent "own") stay as they are and win over an AI call at the
same moment. The engine's old entry is kept in grading/ai-steward/engine-calls-before.json (to go back).

Per at-fault driver one contact carries his own total severity (worst touch + half of each other, see
STEWARD.md), so the SR charges each driver his own severity: scripts/sr_v24.py sev_points.
"""
import json, os, re, sys, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(ROOT, 'grading', 'ai-steward')
FROZEN = os.path.join(ROOT, 'grading', 'frozen-calls.json')
BEFORE = os.path.join(SRC, 'engine-calls-before.json')


def clock(s):
    m = re.match(r'(?:(\d+):)?(\d+(?:\.\d+)?)$', str(s).strip())
    return (int(m.group(1) or 0) * 60 + float(m.group(2))) if m else None


def tokens(text, D, roster=None):
    """Names in a steward text -> {S<slot>} tokens; safety_rating.py puts the driver's current name back at build
    time, so a later rename (screen name, merge, alias, unmerge) never leaves a wrong name in an incident."""
    if not text:
        return text
    for label, car in sorted(D.items(), key=lambda kv: -len(kv[0])):
        text = text.replace(label, '{S%d}' % car)
    text = re.sub(r'\[S(\d+)\]', r'{S\1}', text)
    for s, v in sorted(((roster or {}).get('slots') or {}).items(), key=lambda kv: -len(kv[1]['name'])):
        n = v['name']
        if len(n) >= 4 and not n.startswith('Car #') and int(s) in D.values():
            text = re.sub(r'(?<![\w{])' + re.escape(n) + r'(?![\w}])', '{S%s}' % s, text)
    return re.sub(r'#\d+ (\{S\d+\})', r'\1', text)


def own(inc):
    return bool((inc.get('precedent') or {}).get('own'))


def _harm(t, drv):
    """How much a touch cost the other car(s): slip/3, speed lost (km/h), 20 per second off track."""
    o = [w for k, w in (t.get('after') or {}).items() if k != drv]
    return max([max((w.get('max_slip_deg') or 0) / 3, w.get('speed_drop_kmh') or 0, (w.get('off_track_s') or 0) * 20) for w in o] or [0])


def harmful_touch(near, mine, drv, v):
    """The steward sometimes writes the time of a harmless brush while its reasoning is about this driver's
    later touch that spun the other car (#1125-MEX-02: Ethan's call sat on a 0:22.7 brush, the rejoin that spun
    ItzH was at 0:27.2). Then the call goes on the harmful touch, unless another fault call already covers it."""
    if near is None or _harm(near, drv) >= 10:
        return near
    blamed = [clock(q.get('time')) for a in v.get('at_fault') or [] for q in a.get('touches') or []]
    cand = [t for t in mine if t is not near and 0.8 < abs(t['t'] - near['t']) <= 8 and _harm(t, drv) >= 30
            and not any(b is not None and abs(b - t['t']) < 0.8 for b in blamed)]
    return max(cand, key=lambda t: _harm(t, drv)) if cand else near


def convert(file, m, V, F, roster=None):
    D = F['drivers']; off = m['offset']
    left = {int(k): v['ai_from'] for k, v in ((roster or {}).get('slots') or {}).items() if v.get('ai_from') is not None}
    FI = {x['n']: x for x in F['incidents']}
    out, problems = [], []
    for v in V['incidents']:
        call = v.get('call')
        x = FI.get(v.get('n'))
        if x is None:
            problems.append(f"incident {v.get('n')} not in the facts"); continue
        if call not in ('ri', 'fault', 'both'):
            continue                                   # none: not an incident (no row, like the engine's R1)
        cars = list(x['car_ids'])
        tch = [t for t in x['touches'] if t.get('cars')]
        t0 = min([t['t'] for t in tch] or [x['t_start']]); t1 = max([t.get('t_end', t['t']) for t in tch] or [t0])
        contacts = []
        for t in tch:
            a, b = D.get(t['cars'][0]), D.get(t['cars'][1])
            if a is None or b is None: continue
            contacts.append(dict(a=a, b=b, t=round(t['t'] + off, 2), rule='AI', severity=0, at_fault=[],
                                 verdict='racing incident' if call == 'ri' else 'no blame in this touch', why=''))
        faults = []
        for af in (v.get('at_fault') or []) if call in ('fault', 'both') else []:
            car = D.get(af.get('driver'))
            if car is None:
                problems.append(f"incident {v['n']}: driver {af.get('driver')!r} not in the facts"); continue
            sev = int(af.get('sev') or v.get('sev') or 1)
            ts = [clock(q.get('time')) for q in af.get('touches') or [] if clock(q.get('time')) is not None]
            tt = min(ts) if ts else t0
            # the touch of this driver closest to his first fault touch: the other car there
            mine = [t for t in tch if af['driver'] in t['cars']]
            near = min(mine or tch, key=lambda t: abs(t['t'] - tt)) if (mine or tch) else None
            near = harmful_touch(near, mine, af['driver'], v)
            other = D.get(next((n for n in (near or {}).get('cars', []) if n != af['driver']), ''), next((c for c in cars if c != car), car))
            t_live = round((near or {}).get('t', tt) + off, 2)
            if car in left and t_live >= left[car]:
                problems.append(f"incident {v['n']}: {af['driver']} was the game's AI by then (driver left): not charged"); continue
            faults.append(car)
            contacts.append(dict(a=car, b=other, t=t_live, rule='AI', severity=sev, at_fault=[car],
                                 verdict='{S%d} at fault' % car if roster else f"{af['driver']} at fault", why=af.get('type') or v.get('type') or ''))
        # a touch with a fault call shows that call only, not also a 'no blame' row at the same moment (GreMi, 1 Dec 2026)
        blamed = {c['t'] for c in contacts if c['at_fault']}
        contacts = [c for c in contacts if c['at_fault'] or c['t'] not in blamed]
        contacts.sort(key=lambda c: c['t'])
        names = {c: ('{S%d}' % c if roster else n) for n, c in D.items()}
        fault_names = [names[c] for c in faults]
        verdict = ('racing incident' if not faults else ' + '.join(fault_names) + ' at fault')
        why = (v.get('why') or '').strip()
        if v.get('lines_note'): why += f" Expected lines: {v['lines_note']}"
        if roster: why = tokens(why, D, roster)
        rule = 'AG' if v.get('source') == 'gremi' else 'AI'
        for c in contacts: c['rule'] = rule
        out.append(dict(t0=round(t0 + off, 2), t1=round(t1 + off, 2), lap=x.get('lap'), kind='incident', cars=cars,
                        roles={str(c): 'contact' for c in cars}, rule=rule, severity=int(v.get('sev') or 0) if faults else 0,
                        verdict=verdict, why=why, at_fault=faults, contacts=contacts,
                        ai=dict(type=v.get('type'), call=call, confidence=v.get('confidence'), source=v.get('source') or 'ai',
                                lines_at_fault=v.get('lines_at_fault'), lines_agree=v.get('lines_agree'),
                                points={a.get('driver'): a.get('points') for a in v.get('at_fault') or []})))
    return out, problems


def main():
    lm = json.load(open(os.path.join(SRC, 'live-map.json')))
    store = json.load(open(FROZEN))
    races = store['races']
    try: before = json.load(open(BEFORE))
    except (OSError, ValueError): before = {}
    today = datetime.date.today().isoformat(); n_done = 0
    for file, m in sorted(lm.items()):
        vp = os.path.join(SRC, m['date'], m['rec'] + '.verdicts.json')
        fp = os.path.join(SRC, m['date'], m['rec'] + '.facts.json')
        if not (os.path.exists(vp) and os.path.exists(fp)):
            print(file, ': no AI verdicts yet'); continue
        V, F = json.load(open(vp)), json.load(open(fp))
        rp = os.path.join(SRC, 'roster', file)
        roster = json.load(open(rp)) if os.path.exists(rp) else None
        incs, problems = convert(file, m, V, F, roster)
        old = races.get(file)
        if old is not None and file not in before and old.get('source') != 'ai-steward':
            before[file] = old
        # an AI incident at the same moment as one of the old calls keeps the old start time, so staff-page
        # changes and protests on that contact (races/corrections.json, keyed by race-file time) still find it
        prev = (before.get(file) or old or {}).get('incidents', [])
        for i in incs:
            o = min((k for k in prev if set(k.get('cars') or []) & set(i['cars']) and abs(k['t0'] - i['t0']) < 3),
                    key=lambda k: abs(k['t0'] - i['t0']), default=None)
            if o is not None and all(abs(o['t0'] - j['t0']) > 0.05 for j in incs if j is not i):
                i['t0'] = o['t0']; i['t1'] = max(i['t1'], o['t0'])
        keep = [i for i in (old or {}).get('incidents', []) if own(i)]
        incs = [i for i in incs if not any(i['t0'] - 1 <= k['t1'] + 1 and k['t0'] - 1 <= i['t1'] + 1 and set(i['cars']) & set(k.get('cars') or []) for k in keep)]
        races[file] = {'v': (old or {}).get('v', 1) + 1, 'frozen': today, 'source': 'ai-steward',
                       'recording': (m['rec'] + ('.gmtel.gz' if m['rec'].endswith('Race2') else '_Race.gmtel.gz')),
                       'incidents': sorted(keep + incs, key=lambda i: i['t0'])}
        n_done += 1
        print(file, ':', len(incs), 'AI incidents', f'(+{len(keep)} staff-graded kept)' if keep else '', '; '.join(problems))
    with open(FROZEN, 'w', encoding='utf-8') as fh:
        fh.write('{"races":{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v, separators=(',', ':'), sort_keys=True)
                                             for k, v in sorted(races.items())) + '\n}}\n')
    json.dump(before, open(BEFORE, 'w'), separators=(',', ':'), sort_keys=True)
    print(n_done, 'races now on AI steward calls')


if __name__ == '__main__':
    main()
