"""November re-judge (GreMi, 30 Nov 2026): every November race judged again by the AI steward, staged, not live.

GreMi: go over every November race like a new one (contacts AND no-contact incidents), expected lines where
needed, judge every touch; every November incident in the incident viewer comes from the AI, nothing from the
engine; all drivers linked right. Publish NOTHING until all of November is done and GreMi saw the SR/PR
before/after. Runbook: grading/ai-steward/REJUDGE.md.

    python3 scripts/ai_steward/rejudge.py prepare 2026-11-04      # sessions, recordings, roster, facts, scan
    python3 scripts/ai_steward/rejudge.py status                  # what every November race still needs

prepare, per race file of that day (the published one from the live server: aliases + screen names in it):
  1. its race recording (same rule as fault_engine.py: same day, started <= 60 min before the save, same track);
     a race without a recording is dropped (GreMi 30 Nov) and listed as such;
  2. the offset (race-file clock - recording clock) from the contacts both saw (incident_replays.offset);
  3. roster.py -> grading/ai-steward/roster/<race file>.json (checked slot table; NOT OK = stop and fix);
  4. cache.py + facts.py (labels "<name> [S<slot>]") -> grading/ai-steward/rejudge/<date>/<rec>.facts.json
     and scan.py (no-contact candidates) -> .../<rec>.scan.json;
  5. a line in grading/ai-steward/rejudge/map.json {race file: {rec, date, offset}} (live-map.json's shape).
"""
import json, os, re, sys, glob, datetime, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
os.environ.setdefault('STEWARD_WORK', '/tmp/ai-steward/')
WORK = os.environ['STEWARD_WORK']
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'telemetry'))
OUT = os.path.join(ROOT, 'grading', 'ai-steward', 'rejudge')
LIVE = 'https://replays.gremigaming.com/league/'
REL = 'https://api.github.com/repos/gremigaming/race-stats/releases/tags/telemetry'
DL = 'https://github.com/gremigaming/race-stats/releases/download/telemetry/'
NO_RECORDING = {}   # filled by prepare


def get(url, path=None):
    req = urllib.request.Request(url, headers={'User-Agent': 'race-stats-ai-steward'})
    with urllib.request.urlopen(req, timeout=600) as r:
        data = r.read()
    if path:
        open(path + '.tmp', 'wb').write(data); os.replace(path + '.tmp', path)
    return data


def stamp(f):
    m = re.search(r'(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)_(\d\d)', f)
    return datetime.datetime(*map(int, m.groups()))


def rtime(n):
    return datetime.datetime.strptime(n[:19], '%Y-%m-%d_%H-%M-%S')


def trk_file(f):
    return re.sub(r'^Race_(2_)?|_Just_in_case|_Reverse|_\d{4}_.*$', '', os.path.basename(f)).lower().replace('sakhir', 'bahrain')


def trk_rec(n):
    return re.sub(r'_Reverse|_Race\d*\.gmtel\.gz$', '', n[20:]).lower()


def sessions(day):
    """The published race files of one day (live server), saved to WORK/sessions."""
    idx = json.loads(get(LIVE + 'index.json'))
    d = os.path.join(WORK, 'sessions'); os.makedirs(d, exist_ok=True)
    out = []
    key = '_' + day.replace('-', '_') + '_'
    for f, p in idx['sessionFiles'].items():
        if f.startswith('Race_') and key in f:
            path = os.path.join(d, f)
            if not os.path.exists(path):
                get(LIVE + p, path)
            out.append(path)
    # all sessions too (nationalities for roster.py's one-driver-one-car check), once
    if not os.path.exists(os.path.join(d, '.all')):
        for f, p in idx['sessionFiles'].items():
            if not os.path.exists(os.path.join(d, f)):
                try: get(LIVE + p, os.path.join(d, f))
                except Exception: pass
        open(os.path.join(d, '.all'), 'w').write('1')
    return sorted(out, key=stamp)


def prepare(day):
    import gmtel, roster, cache, facts, scan
    import incident_replays as ir
    rel = json.loads(get(REL))
    recs = sorted(a['name'] for a in rel['assets'] if re.search(r'_Race\d*\.gmtel\.gz$', a['name']))
    mp = os.path.join(OUT, 'map.json')
    M = json.load(open(mp)) if os.path.exists(mp) else {}
    used = {v['rec_file'] for v in M.values() if v.get('rec_file')}
    outdir = os.path.join(OUT, day); os.makedirs(outdir, exist_ok=True)
    os.makedirs(os.path.join(WORK, 'rec'), exist_ok=True)
    for path in sessions(day):
        file = os.path.basename(path)
        if file in M and M[file].get('rec_file'):
            n = M[file]['rec_file']
        else:
            saved = stamp(file)
            c = [n for n in recs if n not in used and saved - datetime.timedelta(minutes=60) <= rtime(n) <= saved and trk_rec(n) == trk_file(file)]
            if not c:
                M[file] = {'date': day, 'rec': None, 'dropped': 'no race recording (GreMi 30 Nov: drop its incidents)'}
                print(file, ': NO RECORDING, dropped'); continue
            n = max(c, key=rtime)
        used.add(n)
        rec = n[:-len('_Race.gmtel.gz')] if n.endswith('_Race.gmtel.gz') else n[:-len('.gmtel.gz')]
        local = os.path.join(WORK, 'rec', rec + '_Race.gmtel.gz')   # scene.py reads '<rec>_Race' (Race2 too)
        if not os.path.exists(local):
            get(DL + n, local)
        png = json.load(open(path))
        off = (M.get(file) or {}).get('offset')
        if off is None:
            off, share = ir.offset(png, gmtel.Session(local))
            if off is None or share < 0.5:
                M[file] = {'date': day, 'rec': rec, 'rec_file': n, 'dropped': f'recording does not match the race file ({share:.0%} of contacts)'}
                print(file, ': recording does not match, NOT prepared'); continue
            off = round(off, 2)
        r = roster.build(png, roster.timeline(local), off, roster.known_nationality(os.path.join(WORK, 'sessions')))
        r = dict(race_file=file, recording=n, offset=off, **r)
        os.makedirs(roster.OUT, exist_ok=True)
        json.dump(r, open(os.path.join(roster.OUT, file), 'w'), indent=1, ensure_ascii=False)
        M[file] = {'date': day, 'rec': rec, 'rec_file': n, 'offset': off, 'roster_ok': r['ok'], 'roster_problems': r['problems']}
        json.dump(M, open(mp, 'w'), indent=1, sort_keys=True)
        if not r['ok']:
            print(file, ': ROSTER NOT OK, fix before judging:', *r['problems'], sep='\n  '); continue
        cache.cache(local, WORK)
        fp = os.path.join(outdir, rec + '.facts.json')
        if not os.path.exists(fp):
            res = facts.run(rec)
            json.dump(res, open(fp, 'w'), ensure_ascii=False, separators=(',', ':'), default=float)
        sp = os.path.join(outdir, rec + '.scan.json')
        if not os.path.exists(sp):
            res = scan.Scan(rec, None).run()
            json.dump(res, open(sp, 'w'), indent=0, default=float)
        nf = len(json.load(open(fp))['incidents']); ns = len(json.load(open(sp)).get('candidates') or [])
        print(file, '<-', n, f'offset {off}', f'{nf} contact incidents, {ns} scan candidates',
              *(['roster notes:'] + r['problems'] if r['problems'] else []), sep='\n  ' if r['problems'] else ' ')
    json.dump(M, open(mp, 'w'), indent=1, sort_keys=True)


def status():
    mp = os.path.join(OUT, 'map.json')
    M = json.load(open(mp)) if os.path.exists(mp) else {}
    for f, v in sorted(M.items(), key=lambda kv: stamp(kv[0])):
        if v.get('dropped'):
            print(f, ': dropped,', v['dropped']); continue
        vd = os.path.join(OUT, v['date'], v['rec'] + '.verdicts.json')
        print(f, ':', 'judged' if os.path.exists(vd) else 'TO JUDGE', '' if v.get('roster_ok') else '(roster NOT OK)')


if __name__ == '__main__':
    if sys.argv[1:2] == ['prepare']:
        prepare(sys.argv[2])
    elif sys.argv[1:2] == ['status']:
        status()
    else:
        print(__doc__)
