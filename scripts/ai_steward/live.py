"""Live AI steward client: what the steward routine runs during a race (see LIVE.md).

    python3 scripts/ai_steward/live.py sessions                 races on the live server now
    python3 scripts/ai_steward/live.py follow <uid>             follow one race until it is over: keeps the
          recording up to date, scans it every SCAN_EVERY s (scan.py) and prints one line per new candidate
          ("NEW <id> ...", its facts in <work>/live/<uid>/todo/<id>.json); ends with "SCAN COMPLETE".
          Run it in the background and wait on its output.
    python3 scripts/ai_steward/live.py post <uid> <calls.json>  send calls ({id: call}) to the server
    python3 scripts/ai_steward/live.py done <uid>               all judged: the server runs its fail-safe and
          prints what is still missing (nothing missing = the race goes on the site with its incidents)
    python3 scripts/ai_steward/live.py status <uid>             the server's fail-safe check for that race

Env: STEWARD_TOKEN (required), STEWARD_SERVER (default https://live.gremigaming.com),
STEWARD_WORK (default /tmp/ai-steward/).
"""
import base64, json, os, sys, time, urllib.request, zlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
SERVER = os.environ.get('STEWARD_SERVER', 'https://live.gremigaming.com').rstrip('/')
TOKEN = os.environ.get('STEWARD_TOKEN', '')
os.environ.setdefault('STEWARD_WORK', '/tmp/ai-steward/')
WORK = os.environ['STEWARD_WORK']
SCAN_EVERY = float(os.environ.get('SCAN_EVERY', '15'))
LINE_READY = 0.8        # share of the lap the field line must cover before candidates go out
CONTACT_SETTLE = 8.0     # s after an incident's last touch before it is handed over (aftermath recorded)


def http(path):
    req = urllib.request.Request(SERVER + path, headers={'Authorization': f'Bearer {TOKEN}', 'User-Agent': 'race-stats-ai-steward'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read(), r.headers


def _send1(msg):
    d = base64.urlsafe_b64encode(zlib.compress(json.dumps(msg, separators=(',', ':'), default=float).encode(), 9)).decode().rstrip('=')
    if len(d) > 7000:
        raise ValueError('message too big for one request')
    return json.loads(http('/steward/send?d=' + d)[0])


def send(msg):
    """The server takes GET only (URL <= 8 KB): big messages go as several, calls split over them."""
    try:
        return _send1(msg)
    except ValueError:
        pass
    calls = msg.get('calls') or {}
    rest = {k: v for k, v in msg.items() if k != 'calls'}
    if not calls:   # a long candidate list: send it in parts (the server merges them)
        c = rest.get('candidates') or []
        if len(c) < 2:
            raise ValueError('one candidate id is too long to send')
        h = len(c) // 2
        send(dict(rest, candidates=c[:h], done=False) if 'done' in rest else dict(rest, candidates=c[:h]))
        return send(dict(rest, candidates=c[h:]))
    out = None
    items = list(calls.items())
    for i, (k, v) in enumerate(items):
        last = i == len(items) - 1
        out = _send1(dict({'uid': msg['uid'], 'calls': {k: v}}, **(rest if last else {})))
    return out


def find(uid):
    for s in json.loads(http('/steward/sessions')[0])['sessions']:
        if s['uid'] == uid:
            return s
    return None


def rec_name(info):
    # scene.py reads <work>/npz/<rec>_Race.npz (the track comes from the recording itself)
    return f"live-{info['uid']}"


def follow(uid):
    import cache, scan as SC, facts
    info = find(uid)
    if info is None:
        sys.exit(f'no race {uid} on the server')
    rec = rec_name(info)
    d = os.path.join(WORK, 'live', uid)
    os.makedirs(os.path.join(d, 'todo'), exist_ok=True)
    os.makedirs(os.path.join(WORK, 'rec'), exist_ok=True)
    path = os.path.join(WORK, 'rec', rec + '_Race.gmtel.gz')
    seen_p = os.path.join(d, 'seen.json')
    seen = set(json.load(open(seen_p))) if os.path.exists(seen_p) else set()
    have = os.path.getsize(path) if os.path.exists(path) else 0
    print(f"FOLLOW {uid} {info['track']} {info['laps']} laps", flush=True)
    last_scan, finished, last_size, prev_ids = 0.0, False, -1, set()
    while True:
        try:
            body, h = http(f'/steward/rec/{uid}?from={have}')
        except Exception as ex:          # a dropout or a server restart: keep trying
            print('server not reachable:', str(ex)[:80], flush=True)
            time.sleep(5); continue
        if body:
            with open(path, 'ab') as f:
                f.write(body)
            have += len(body)
        total = int(h.get('X-Total-Size') or have)
        finished = h.get('X-Finished') == '1' and have >= total
        if have > total:      # the server's file restarted (should not happen): start over
            os.remove(path); have = 0; continue
        if (time.time() - last_scan >= SCAN_EVERY or finished) and have != last_size:
            last_scan, last_size = time.time(), have
            try:
                for ext in ('.json', '.npz'):
                    p = os.path.join(WORK, 'npz', rec + '_Race' + ext)
                    if os.path.exists(p): os.remove(p)
                cache.cache(path, WORK)
                SC.scene._RC.clear()
                res = SC.Scan(rec).run()
            except Exception as ex:   # lap 1 has no field line yet, a half-written tail: try again next round
                print(f'scan not ready ({str(ex)[:80]})', flush=True)
                if finished:
                    time.sleep(5); continue
                time.sleep(3); continue
            until = res['scanned_until']
            F = None
            new = []
            # The field line (what 'normal' is) needs lap 2+ of the whole field; before that the measures are
            # noise. So nothing goes out before the line covers the lap, and a candidate must show up in two scans
            # in a row (a half-written tail can make one up), except in the final scan.
            ready = finished or res.get('field_line_cover', 1) >= LINE_READY
            if os.environ.get('STEWARD_DEBUG'): print('scan', facts.mmss(until), 'line cover', res.get('field_line_cover'), len(res['candidates']), flush=True)
            now_ids = {c['id'] for c in res['candidates']}
            for c in res['candidates']:
                if c['id'] in seen:
                    continue
                if not finished and (not ready or c['id'] not in prev_ids):
                    continue
                if c['kind'] == 'contact' and not finished and c['te'] + CONTACT_SETTLE > until:
                    continue          # wait for the aftermath
                if F is None:
                    try:
                        F = json.load(open(os.path.join(WORK, 'facts', rec + '.json')))
                    except (OSError, ValueError):
                        F = {'incidents': []}
                if c['kind'] == 'contact':
                    c['facts'] = next((x for x in F['incidents'] if x['n'] == c.get('facts_n')), None)
                json.dump(c, open(os.path.join(d, 'todo', c['id'] + '.json'), 'w'), indent=1, default=float)
                seen.add(c['id']); new.append(c)
                print(f"NEW {c['id']} {c['kind']} {c['time']} lap {c['lap']} {' vs '.join(c['cars'])} (race now at {facts.mmss(until)})", flush=True)
            prev_ids = now_ids
            json.dump(sorted(seen), open(seen_p, 'w'))
            # tell the server what was found and how far the scan got (its fail-safe checks both)
            try:
                send({'uid': uid, 'candidates': sorted(seen), 'checked_until': until if finished else max(0, until - CONTACT_SETTLE)})
            except Exception as ex:
                print('server not told:', str(ex)[:80], flush=True)
            if finished:
                print(f"SCAN COMPLETE {uid} until {until:.0f} s, {len(seen)} candidates", flush=True)
                return
        time.sleep(2)


def main():
    if not TOKEN:
        sys.exit('STEWARD_TOKEN is not set')
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'sessions'
    if cmd == 'sessions':
        for s in json.loads(http('/steward/sessions')[0])['sessions']:
            print(s['uid'], s['track'], s['started'], 'finished' if s['finished'] else 'RUNNING', s['bytes'], 'bytes',
                  'judged' if s['check']['judged'] else f"{len(s['check']['missing'])} missing")
    elif cmd == 'follow':
        follow(sys.argv[2])
    elif cmd == 'post':
        calls = json.load(open(sys.argv[3]))
        print(json.dumps(send({'uid': sys.argv[2], 'calls': calls}), indent=1))
    elif cmd == 'done':
        print(json.dumps(send({'uid': sys.argv[2], 'done': True, 'routine': os.environ.get('CLAUDE_CODE_REMOTE_SESSION_ID', '')}), indent=1))
    elif cmd == 'status':
        s = find(sys.argv[2])
        print(json.dumps(s and s['check'], indent=1))


if __name__ == '__main__':
    main()
