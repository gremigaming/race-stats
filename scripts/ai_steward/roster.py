"""Who drove each car of a race: one checked roster per race, used by every AI steward step (GreMi, 30 Nov 2026).

GreMi: "figure out a good reliable system that incidents are always correctly linked to each driver". An
incident is stored by car SLOT (the game's car index, the same number in the recording and in the race file).
The name is looked up from the slot only when something is shown, so a later rename (classification screen,
merge, staff alias, unmerge) never leaves an old name in an incident. This file builds that slot table and
checks it:

    python3 scripts/ai_steward/roster.py <race file .json> <recording .gmtel.gz> [--offset S] [--sessions DIR]

writes grading/ai-steward/roster/<race file>.json:

    {"race_file", "recording", "offset", "ok", "problems": [...],
     "slots": {"14": {"ref": "S14", "name": "jayferr1269", "label": "#2 jayferr1269 [S14]", "number": 2,
                      "team": "Ferrari '26", "nationality": "South African", "hidden": true, "named_by": "screen",
                      "counted": true, "ai_from": null}}}

Checks (each failure goes into "problems"; "ok" false = a batch must not judge the race until fixed):
- same race number and team in the recording and the race file for every slot (the slot really is that car);
- one driver, one slot: the same name on two slots (25 Nov: two hidden Ferrari #2 cars both read as
  "jayferr1269", a Norwegian and a South African) keeps the slot whose nationality matches the nationality
  that driver shows with his name visible; the other car becomes "Car #2 (Ferrari '26, Norwegian)";
- hidden cars keep "Car #N (team)" unless the race file names them (classification screen / merge);
- ai_from: the race-file time a human left and the game's AI took over the car. Touches after it are the
  AI's, never charged to the driver who left (counted = false after that moment).

Labels end in " [S<slot>]" so a steward verdict can always be traced back to the slot, whatever name it shows.
"""
import argparse, collections, glob, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'telemetry'))
OUT = os.path.join(ROOT, 'grading', 'ai-steward', 'roster')

nm_ = lambda n: re.sub(r'\s+', ' ', n or '').strip()   # same as safety_rating.nm_


def team_key(t):
    t = (t or '').lower().replace("'26", '').strip()
    return {'rb': 'racing bulls'}.get(t, t)


def timeline(rec_path):
    """{slot: [[t, name, ai, race_number, team_name, shown], ...]} (a new row each time something changes)."""
    import gmtel
    from race_bundles import team_name
    tl = {}
    for h, body, kind in gmtel.records(rec_path):
        if kind == 2 or h[5] != 4 or kind == 1:
            continue
        try:
            P = gmtel.parse_participants(body)
        except Exception:
            continue
        for i, p in P.items():
            row = [p['name'], int(p['ai']), p['race_number'], team_name(p['team']), p['shown']]
            L = tl.setdefault(int(i), [])
            if not L or L[-1][1:] != row:
                L.append([round(h[7], 1)] + row)
    return tl


def known_nationality(sessions_dir):
    """Nationality each driver shows with his name visible (most races), ignoring the 'Unspecified' default."""
    seen = collections.defaultdict(collections.Counter)
    for f in glob.glob(os.path.join(sessions_dir, '*.json')):
        try:
            cls = json.load(open(f))['classification-data']
        except (OSError, ValueError, KeyError):
            continue
        for c in cls:
            p = c.get('participant-data') or {}
            if p.get('show-online-names') is not False and not p.get('ai-controlled') and p.get('nationality') not in (None, 'Unspecified'):
                seen[nm_(c['driver-name'])][p['nationality']] += 1
    return {n: c.most_common(1)[0][0] for n, c in seen.items()}


def build(race_file, tl, offset, nat=None):
    """race_file: the race file's JSON (published session: aliases + screen names applied). tl: timeline()."""
    cls = race_file['classification-data']
    nat = nat or {}
    problems, slots = [], {}
    for c in cls:
        i = c['index']; p = c.get('participant-data') or {}
        rows = tl.get(i) or []
        name = nm_(c['driver-name'])
        rec_names = [r[1] for r in rows if not r[2] and r[1] not in ('', 'Player')]
        hidden_rec = bool(rows) and all(not r[5] for r in rows if not r[2])
        named_by = 'telemetry' if name in rec_names else ('screen' if hidden_rec or p.get('show-online-names') is False else 'race file')
        if not rows:
            problems.append(f'slot {i} {name}: not in the recording (joined after it ended or left before it began)')
        else:
            if not any(r[3] == p.get('race-number') for r in rows):
                problems.append(f"slot {i} {name}: race number #{p.get('race-number')} in the race file, recording has "
                                + ', '.join(sorted({f'#{r[3]}' for r in rows})))
            if not any(r[4] is None or team_key(r[4]) == team_key(c.get('team')) for r in rows):
                problems.append(f"slot {i} {name}: team {c.get('team')} in the race file, recording has "
                                + ', '.join(sorted({str(r[4]) for r in rows})))
        human = [r for r in rows if not r[2]]
        ai_from = None
        if human and rows[-1][2] and rows[0][2] == 0:
            ai_from = round(next(r[0] for r in rows if r[0] > human[-1][0] and r[2]) + offset, 2)
        ai_car = bool(p.get('ai-controlled')) and not human
        slots[str(i)] = dict(ref=f'S{i}', name=name, number=p.get('race-number'), team=c.get('team'),
                             nationality=p.get('nationality'), hidden=hidden_rec, named_by=named_by,
                             counted=not ai_car, ai_from=ai_from, ai=ai_car)
    # one driver, one slot
    by = collections.defaultdict(list)
    for s, v in slots.items():
        if not v['ai']:
            by[v['name'].lower()].append(s)
    for n, ss in by.items():
        if len(ss) < 2:
            continue
        want = nat.get(slots[ss[0]]['name'])
        keep = [s for s in ss if want and slots[s]['nationality'] == want]
        keep = keep[:1] if len(keep) == 1 else []
        for s in ss:
            if s in keep:
                continue
            v = slots[s]
            problems.append(f"slot {s}: '{v['name']}' was on {len(ss)} slots; "
                            + (f"kept on slot {keep[0]} ({want}), this car ({v['nationality']}) is not him" if keep else 'no slot could be confirmed, all shown as hidden cars'))
            v.update(name=f"Car #{v['number']} ({v['team']}, {v['nationality']})", named_by='unconfirmed', hidden=True, wrong_name=n)
    for s, v in slots.items():
        v['label'] = (f"#{v['number']} {v['name']}" if not v['name'].startswith('Car #') else v['name']) + f' [S{s}]'
    blocking = [x for x in problems if 'race number' in x or 'team ' in x]
    return dict(ok=not blocking, problems=problems, slots=slots)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('race_file'); ap.add_argument('recording')
    ap.add_argument('--offset', type=float, default=None, help='race-file clock minus recording clock (fault_engine / live-map.json)')
    ap.add_argument('--sessions', default=os.path.join(ROOT, 'public', 'league', 'sessions'))
    a = ap.parse_args()
    rf = json.load(open(a.race_file))
    off = a.offset
    if off is None:
        lm = json.load(open(os.path.join(ROOT, 'grading', 'ai-steward', 'live-map.json')))
        off = (lm.get(os.path.basename(a.race_file)) or {}).get('offset')
    if off is None:
        sys.exit('no offset: pass --offset (race-file clock minus recording clock)')
    r = build(rf, timeline(a.recording), off, known_nationality(a.sessions))
    r = dict(race_file=os.path.basename(a.race_file), recording=os.path.basename(a.recording), offset=off, **r)
    os.makedirs(OUT, exist_ok=True)
    json.dump(r, open(os.path.join(OUT, os.path.basename(a.race_file)), 'w'), indent=1, ensure_ascii=False)
    print(r['race_file'], 'ok' if r['ok'] else 'NOT OK', *('\n  ' + p for p in r['problems']))


if __name__ == '__main__':
    main()
