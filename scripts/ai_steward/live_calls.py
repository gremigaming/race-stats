"""Live AI steward calls -> the race's verdict file (GreMi 30 Nov 2026: no incident on the site before it is judged).

Runs after freeze_calls.py in the league build (live server and Pages):

    python3 scripts/ai_steward/live_calls.py CACHE

For every race file saved on or after the switch-on day (env STEWARD_LIVE_FROM or grading/ai-steward/live-from.txt,
'YYYY_MM_DD'; no day = off, nothing changes) that is not frozen yet:
  - its game session is found by session uid (the recording of its verdict file) or, without a recording, by the
    steward file's track + start time;
  - the steward file (live server: STEWARD_DIR/<uid>.json; Pages: grading/ai-steward/live/<uid>.json) holds the
    routine's calls on the recording clock. When the live fail-safe passed ("judged": true) the incidents in
    CACHE/verdicts/<race>.json become the AI calls (rule 'AI'); the engine's own incidents are kept next to them
    ("engine_incidents") for learning only;
  - not judged yet: the verdict file keeps no incidents and says "held": true, so the site shows the race as
    "being judged" (safety_rating.py lists it) instead of calls that change a few minutes later.

A call (one per scan.py candidate id, written by the steward routine, see LIVE.md):
  {"kind", "t0", "t1", "lap", "car_ids": [slots], "call": "none"|"ri"|"fault"|"both", "type", "sev",
   "why", "at_fault": [{"car": slot, "sev": n, "type": "...", "why": "..."}],
   "touches": [{"t", "a", "b", "who": [slots at fault in this touch], "type", "sev"}]}
"""
import datetime, glob, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'telemetry'))
SESSIONS = os.environ.get("LEAGUE_SESSIONS_DIR", os.path.join(ROOT, "public", "league", "sessions"))
FROZEN = os.path.join(ROOT, 'grading', 'frozen-calls.json')
REPO_CALLS = os.path.join(ROOT, 'grading', 'ai-steward', 'live')
WINDOW_MIN = 60


def live_from():
    v = os.environ.get('STEWARD_LIVE_FROM')
    if v is None:
        try:
            v = open(os.path.join(ROOT, 'grading', 'ai-steward', 'live-from.txt')).read().strip()
        except OSError:
            v = ''
    return v if re.fullmatch(r'\d{4}_\d\d_\d\d', v or '') else None


def stamp(f):
    m = re.search(r"(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)_(\d\d)", f)
    return datetime.datetime(*map(int, m.groups())) if m else None


def local(started):
    """The live server's start time (UTC) on the racing PC's clock, which names the race files."""
    from zoneinfo import ZoneInfo
    t = datetime.datetime.strptime(started[:19], '%Y-%m-%dT%H:%M:%S').replace(tzinfo=datetime.timezone.utc)
    return t.astimezone(ZoneInfo('Europe/Amsterdam')).replace(tzinfo=None)


def track_of_save(file):
    t = re.sub(r"_\d{4}(_\d\d){5}\.json$", "", file)
    return re.sub(r"^Race_(2_)?|_(Just_in_case|Manual)$", "", t).lower()


PUBLIC = os.environ.get('STEWARD_PUBLIC_URL', 'https://live.gremigaming.com/steward/judged')


def public_files():
    """Judged races straight from the live server (public once judged), so the Pages build does not
    depend on the routine pushing its copy to GitHub. Not used on the server itself (STEWARD_DIR)."""
    if os.environ.get('STEWARD_DIR') or not PUBLIC:
        return {}
    import urllib.request
    try:
        req = urllib.request.Request(PUBLIC, headers={'User-Agent': 'race-stats-build'})
        with urllib.request.urlopen(req, timeout=30) as r:
            got = json.load(r)
        return {u: x for u, x in got.items() if isinstance(x, dict) and x.get('uid') == u}
    except Exception as ex:
        print('live steward calls: live server not reachable, using the repo copies only:', ex)
        return {}


def steward_files():
    out = {}
    for d in (REPO_CALLS, os.environ.get('STEWARD_DIR')):     # the server's own copy wins (newest)
        for p in glob.glob(os.path.join(d, '*.json')) if d and os.path.isdir(d) else []:
            try:
                x = json.load(open(p))
            except (OSError, ValueError):
                continue
            if x.get('uid'):
                out[x['uid']] = x
        if d == REPO_CALLS:
            out.update(public_files())   # the live server's judged copy beats a repo copy
    return out


class _Coll:
    def __init__(self, coll):
        self.collisions = coll


def convert(calls, off, names):
    """Calls -> verdict-file incidents on the race file's clock (same shape as fault_engine.py)."""
    out = []
    for cid, c in sorted(calls.items(), key=lambda kv: kv[1].get('t0', 0)):
        call = c.get('call')
        if call not in ('ri', 'fault', 'both'):
            continue
        cars = [int(x) for x in c.get('car_ids') or []]
        if len(cars) < 2:
            continue                                   # one-car offences without a victim: noted, no SR row
        t0, t1 = float(c['t0']), float(c.get('t1', c['t0']))
        faults = []
        if call in ('fault', 'both'):
            for af in c.get('at_fault') or []:
                try:
                    faults.append((int(af['car']), int(af.get('sev') or c.get('sev') or 1), af.get('type') or c.get('type') or '', af.get('why') or ''))
                except (KeyError, TypeError, ValueError):
                    pass
        contacts = []
        for tc in c.get('touches') or []:
            try:
                who = [int(x) for x in tc.get('who') or []]
                contacts.append(dict(a=int(tc['a']), b=int(tc['b']), t=round(float(tc['t']) + off, 2), rule='AI',
                                     severity=int(tc.get('sev') or 0) if who else 0, at_fault=who,
                                     verdict=(' + '.join(names(x) for x in who) + ' at fault') if who else 'racing incident',
                                     why=tc.get('type') or ''))
            except (KeyError, TypeError, ValueError):
                pass
        # every at-fault driver carries his own total severity on one contact (to_live.py, sr_v24 sev_points)
        for car, sev, typ, why in faults:
            other = next((x for x in cars if x != car), car)
            # on this driver's own worst fault touch, not the incident's first touch (a harmless brush can come
            # first: #1125-MEX-02); the incident start only when the routine gave no touch for him
            own = [k for k in contacts if k['at_fault'] and car in k['at_fault']]
            at = max(own, key=lambda k: (k['severity'], -k['t']))['t'] if own else round(t0 + off, 2)
            other = next((x for k in own if k['t'] == at for x in (k['a'], k['b']) if x != car), other)
            # GreMi, 15 Dec 2026: ALWAYS show every touch of an incident. His other own-fault touches stay as their
            # own rows with their own severity (never above his total, so his points stay the same: safety_rating
            # takes the highest); only the worst one becomes the row with his total ('total': 1)
            for k in contacts:
                if k['at_fault'] == [car] and k['t'] != at:
                    k['severity'] = min(k['severity'], sev)
            contacts = [k for k in contacts if not (k['at_fault'] == [car] and k['t'] == at)] + [dict(
                a=car, b=other, t=at, rule='AI', severity=sev, at_fault=[car],
                verdict=f"{names(car)} at fault", why=typ, total=1)]
        # a shared touch no longer counts for a driver with his own fault row: his own severity is his
        # (3 Dec Spa: Yeetmendab's own 3 lost to the shared touch's 5, GreMi review 4 Dec 2026)
        mine_ = {f[0] for f in faults}
        for k in contacts:
            if len(k['at_fault']) > 1 and set(k['at_fault']) & mine_:
                k['at_fault'] = [x for x in k['at_fault'] if x not in mine_]
                if k['at_fault']:
                    k['verdict'] = ' + '.join(names(x) for x in k['at_fault']) + ' at fault'
                else:
                    k.update(severity=0, verdict='racing incident')
        if not contacts:
            contacts = [dict(a=cars[0], b=cars[1], t=round(t0 + off, 2), rule='AI', severity=0, at_fault=[], verdict='racing incident', why='')]
        blamed = {k['t'] for k in contacts if k['at_fault']}  # no 'racing incident' row beside a fault call (GreMi, 1 Dec 2026)
        contacts = [k for k in contacts if k['at_fault'] or k['t'] not in blamed]
        contacts.sort(key=lambda k: k['t'])
        fl = [f[0] for f in faults]
        out.append(dict(t0=round(t0 + off, 2), t1=round(t1 + off, 2), lap=c.get('lap'), kind='incident', cars=cars,
                        roles={str(x): 'contact' for x in cars}, rule='AI', severity=max([f[1] for f in faults] or [0]),
                        verdict=('racing incident' if not fl else ' + '.join(names(x) for x in fl) + ' at fault'),
                        why=(c.get('why') or '').strip(), at_fault=fl, contacts=contacts,
                        ai=dict(type=c.get('type'), call=call, kind=c.get('kind'), id=cid, source='ai-live',
                                points={str(f[0]): f[1] for f in faults})))
    return out


def main():
    cache = sys.argv[1] if len(sys.argv) > 1 else '/tmp/telemetry-cache'
    day = live_from()
    if not day:
        print('live steward calls: off (no STEWARD_LIVE_FROM / live-from.txt)')
        return
    import incident_ids, incident_replays as ir
    try:
        frozen = json.load(open(FROZEN, encoding='utf-8'))['races']
    except (OSError, ValueError, KeyError):
        frozen = {}
    st = steward_files()
    taken = {e['code'] for e in frozen.values() if e.get('code')}   # the same race code freeze_calls.py gives
    held, applied = [], []
    for f in sorted(glob.glob(os.path.join(SESSIONS, 'Race_*.json')), key=lambda f: stamp(f) or datetime.datetime.min):
        file = os.path.basename(f)
        saved = stamp(file)
        if saved is None or saved.strftime('%Y_%m_%d') < day or file in frozen:
            continue
        vf = os.path.join(cache, 'verdicts', file)
        v = json.load(open(vf)) if os.path.exists(vf) else None
        png = json.load(open(f))
        uid, off = None, None
        if v and v.get('recording'):
            p = os.path.join(cache, v['recording'])
            if os.path.exists(p):
                uid = incident_ids.session_uid(p)
            off = v.get('offset')
        if uid is None:   # no recording from the PC: the live session with the same track that started before the save
            c = [x for x in st.values() if (x.get('track') or '').lower().replace(' ', '_') == track_of_save(file)
                 and x.get('started') and saved - datetime.timedelta(minutes=WINDOW_MIN) <= local(x['started']) <= saved]
            if c:
                uid = max(c, key=lambda x: x['started'])['uid']
        d = st.get(uid) if uid else None
        if off is None and d and d.get('coll'):
            o, share = ir.offset(png, _Coll(d['coll']))
            off = o if o is not None and share >= 0.5 else None
        names_ = {x['index']: re.sub(r'\s+', ' ', x['driver-name']).strip() for x in png.get('classification-data') or []}
        name = lambda i: names_.get(i, f'car {i}')  # noqa: E731
        if v is None:
            v = {'rules': 'ai-live', 'recording': None, 'offset': off, 'incidents': []}
        engine = v.get('engine_incidents', v.get('incidents', []) if v.get('source') != 'ai-live' and not v.get('held') else [])
        if d and d.get('judged') and off is not None:
            ai = convert(d.get('calls') or {}, off, name)
            # the incident ids (1209-MEL-01, incident_ids.py) right here: on the live server freeze_calls.py runs
            # before this script (and not at all on a quick steward publish), so without this the site showed
            # recent races without ids until they were frozen (9 Dec 2026)
            code = incident_ids.race_code(file, taken)
            if code:
                incident_ids.number(ai, code, keep=False)
                v['race_code'] = code
            # freeze_calls.py freezes `fresh_incidents` when the verdict file carries an old freeze mark:
            # without this, a cached engine copy got frozen instead of the AI calls (4 Dec 2026)
            v.pop('frozen', None)
            v.update(incidents=ai, fresh_incidents=json.loads(json.dumps(ai)), engine_incidents=engine,
                     source='ai-live', held=False, steward_uid=uid, offset=off)
            applied.append(file)
        else:
            v.pop('frozen', None)
            v.update(incidents=[], fresh_incidents=[], engine_incidents=engine, held=True, steward_uid=uid,
                     held_why=('no steward calls yet' if not d else 'steward still judging' if not d.get('judged') else 'race file and live race clocks did not match'))
            held.append(file)
        os.makedirs(os.path.dirname(vf), exist_ok=True)
        json.dump(v, open(vf + '.tmp', 'w'), separators=(',', ':'))
        os.replace(vf + '.tmp', vf)
    json.dump({'held': held, 'applied': applied}, open(os.path.join(cache, 'steward-held.json'), 'w'))
    print(f'live steward calls: {len(applied)} races on live AI calls, {len(held)} being judged', held)


if __name__ == '__main__':
    main()
