#!/usr/bin/env python3
"""Staff grading page for one stream (GreMi, 1 Dec 2026): the 5 AI steward calls it is least sure about,
in GreMi's per-touch grading format, shown on the staff page (/steward, Discord login, answers per staff
member) and posted in MOD-CHAT by Race Control only once "approved" is true (GreMi sees it first).

    python3 scripts/ai_steward/staff_page.py suggest <date>      # print the least-sure picks (steward_picks.py)
    python3 scripts/ai_steward/staff_page.py build <date>        # grading/steward/<date>.picks.json -> <date>.json

<date>.picks.json: [{id, group, ask, unsure}] with Claude's question and doubt per incident (frozen-calls ids).
Facts come from grading/ai-steward/rejudge/<date>/ or grading/ai-steward/<date>/ (live routine).
"""
import json, os, re, sys
RS = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIR = os.path.join(RS, 'grading', 'steward')
PTS = {0:0,1:0,2:-0.5,3:-1,4:-3,5:-5,6:-8,7:-12,8:-18,9:-25,10:-35}
SITE = 'https://gremigaming.github.io/race-stats/all/incidents'
def combine(s):
    s = sorted(s, reverse=True); return min(10, int(s[0] + min(2, sum(v/2 for v in s[1:])))) if s else 0
def tsec(m): a, b = m.split(':'); return int(a)*60 + float(b)
def disp(l): return re.sub(r'\s*\[S\d+\]$', '', l) if isinstance(l, str) else l
def suggest(date):
    sys.path.insert(0, os.path.join(RS, 'scripts', 'telemetry'))
    import steward_picks as SP
    races = SP.frozen(); key = date.replace('-', '_')
    files = sorted((f for f in races if key in f), key=lambda f: f.split('_')[-3:])
    for c in SP.candidates(files, races)[:12]:
        i = c['inc']; print(i['id'], c['ai'].get('confidence'), c['ai'].get('points'), SP.fill(i.get('why'), c['slots'])[:160])


def _live(date):
    """Live steward calls (3 Dec 2026 on) of one stream: {(sid, call id): (race file, frozen race, frozen incident, call, slots)}."""
    sys.path.insert(0, os.path.join(RS, 'scripts', 'telemetry')); sys.path.insert(0, os.path.join(RS, 'scripts', 'ai_steward'))
    import steward_picks as SP, live_calls as LC
    files = LC.steward_files()
    fc = json.load(open(f'{RS}/grading/frozen-calls.json'))['races']; key = date.replace('-', '_'); out = {}
    for f, r in fc.items():
        if key not in f or r['sid'] not in files:
            continue
        calls = files[r['sid']].get('calls') or {}
        for inc in r['incidents']:
            cid = (inc.get('ai') or {}).get('id')
            if cid in calls and 'GreMi review' not in json.dumps(inc):   # GreMi already ruled on it: not a staff question, and the live copy is stale
                out[inc['id']] = (f, r, inc, calls[cid], SP.roster(f))
    return out


def _mmss(t): return f"{int(t // 60)}:{t % 60:04.1f}"


def suggest_live(date):
    order = {'low': 0, 'medium': 1, 'high': 2}
    rows = [(order.get(c.get('confidence'), 3), -(c.get('sev') or 0), iid, c) for iid, (_, _, _, c, _) in _live(date).items()
            if c.get('call') in ('fault', 'both', 'ri')]
    for o, s, iid, c in sorted(rows)[:15]:
        print(iid, c.get('confidence'), c.get('call'), c.get('sev'), (c.get('why') or '')[:160])


_VN = {}


def _viewer_names():
    """{session_uid: {slot: name}} from the built site (league/viewer-names.json)."""
    if not _VN:
        import urllib.request
        try:
            _VN.update(json.load(urllib.request.urlopen('https://gremigaming.github.io/race-stats/league/viewer-names.json', timeout=30))['sessions'])
        except Exception as ex:
            print('viewer-names not loaded:', ex)
    return _VN


def live_item(pk, f, r, inc, c, slots, date):
    sess = os.path.join(RS, 'races', date.replace('-', '_'), f)
    try:
        cls = {x['index']: re.sub(r'\s+', ' ', x['driver-name']).strip() for x in json.load(open(sess)).get('classification-data') or []}
    except (OSError, ValueError):
        cls = {}
    real = _viewer_names().get(str(json.load(open(os.path.join(RS, 'grading', 'frozen-calls.json')))['races'].get(f, {}).get('sid')), {})
    def nm(car):
        # real names everywhere (GreMi): league/viewer-names.json (screen-read / lobby names) before the race file
        n = real.get(str(int(car))) or cls.get(int(car)) or disp(__import__('steward_picks').name_of(slots, car))
        n = re.sub(r"^.*'\d\d (#\d+)$", r'Car \1', n)          # hidden name: "Alpine '26 #91" -> "Car #91"
        return n.removeprefix('TTV/')
    # race number -> slot for hidden cars ("Alpine '26 #91" at index 4 -> "#91": 4), to put real names in the texts
    num = {m.group(1): i for i, n0 in cls.items() for m in [re.search(r"'\d\d #(\d+)$", n0)] if m}
    def real_txt(t):
        t = re.sub(r'\{S(\d+)\}', lambda m: nm(m.group(1)), t or '')
        t = re.sub(r'Car #\d+ \(slot (\d+)\)', lambda m: nm(m.group(1)), t)
        t = re.sub(r'\bslot (\d+)\b', lambda m: nm(m.group(1)), t)
        return re.sub(r'Car #(\d+)', lambda m: nm(num[m.group(1)]) if m.group(1) in num else m.group(0), t)
    d = int(date[8:]); mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][int(date[5:7]) - 1]
    track = re.sub(r'_\d{4}(_\d\d){5}\.json$', '', f).replace('Race_', '').replace('_', ' ')
    race = f"{d} {mon} {track}"
    call = c['call']; af = c.get('at_fault') or []
    per = {a['car']: a for a in af}
    touches = []
    for tc in c.get('touches') or [{'t': c['t0'], 'a': c['car_ids'][0], 'b': c['car_ids'][1], 'who': [a['car'] for a in af], 'sev': c.get('sev')}]:
        who = [w for w in tc.get('who') or [] if w in per] if call in ('fault', 'both') else []
        pair = [nm(tc['a']), nm(tc['b'])]
        if who:
            v = 'fault'; label = 'At fault: ' + ', '.join(f"{nm(w)} sev {per[w].get('sev')}" for w in who)
        else:
            v = {'ri': 'ri'}.get(call, 'light'); label = {'ri': 'Racing incident'}.get(call, 'Light touch')
        if c.get('kind') != 'contact' and not c.get('touches'):   # weave, brake on a straight, ...: no touch
            txt = f"{_mmss(tc['t'])}: {pair[0]} and {pair[1]}, no contact. " + real_txt(c.get('why', ''))
        else:
            txt = f"{_mmss(tc['t'])}: {pair[0]} and {pair[1]} touch." + (f" {tc['type']}." if tc.get('type') else '')
        touches.append(dict(v=v, who=[nm(w) for w in who], sev=max((per[w].get('sev') or 0) for w in who) if who else None,
                            persev={nm(w): per[w].get('sev') for w in who}, pertype={nm(w): per[w].get('type', '') for w in who},
                            label=label, type=per[who[0]].get('type', '') if who else '', txt=txt, pair=pair))
    drv = [dict(name=nm(a['car']), sevs=[a.get('sev') or 0], total=a.get('sev') or 0, pts=PTS.get(a.get('sev') or 0, 0)) for a in af]
    why = real_txt(c.get('why', ''))
    notes = [f"{nm(a['car'])}: {real_txt(a.get('why', ''))}" for a in af if a.get('why')]
    item = dict(id=inc['id'], race=race, kind='noncontact' if c.get('kind') != 'contact' else call if call != 'both' else 'fault', call=call, atfault=[nm(a['car']) for a in af],
                drivers=[nm(x) for x in c.get('car_ids') or []], start=_mmss(c['t0']), end=_mmss(c.get('t1', c['t0'])),
                ntouch=len(touches), type=c.get('type') or {'ri': 'Racing incident'}.get(call, ''),
                conf=(c.get('confidence') or '') + ' confidence', reason=why, touches=touches, results=notes,
                engine='', engdiff=False, link=f"{SITE}?id={inc['id']}&sid={r['sid']}", drv=drv, isev=c.get('sev') or 0,
                ipts=sum(q['pts'] for q in drv), group=pk['group'], ask=real_txt(pk['ask']), context='Why I am not sure: ' + real_txt(pk['unsure']))
    return race, item


def build(date):
  PICKS = json.load(open(os.path.join(DIR, f'{date}.picks.json')))
  fc = json.load(open(f'{RS}/grading/frozen-calls.json'))['races']
  items, races = [], []
  LIVE = _live(date)   # live steward calls (3 Dec 2026 on) have no facts/verdicts files in the repo
  for pk in PICKS:
      if pk['id'] in LIVE:
          race, it = live_item(pk, *LIVE[pk['id']], date)
          if race not in races: races.append(race)
          items.append(it); continue
      file, r, inc = next((f, r, i) for f, r in fc.items() for i in r['incidents'] if i['id'] == pk['id'])
      rec = r['recording'].replace('_Race.gmtel.gz', '').replace('.gmtel.gz', '')
      date = rec[:10]; base = next(b for b in (f"{RS}/grading/ai-steward/rejudge/{date}/{rec}", f"{RS}/grading/ai-steward/{date}/{rec}") if os.path.exists(b + '.verdicts.json'))
      V = json.load(open(base + '.verdicts.json')); F = json.load(open(base + '.facts.json'))
      rt = round(inc['t0'] - r['offset'], 1); aiid = (inc.get('ai') or {}).get('id')
      if aiid:
          x = next(x for x in V['no_contact'] if x.get('id') == aiid)
      else:
          x = min(V['incidents'], key=lambda x: abs(tsec(x['time']) - rt))
          assert abs(tsec(x['time']) - rt) < 1.5, (pk['id'], x['time'], rt)
      d = int(date[8:]); race = f"{d} Nov {V['track'].replace('_', ' ')}"
      if race not in races: races.append(race)
      call = x['call']; touches = []; res = []; ntouch = 0; start = x.get('time'); end = ''
      if 'n' in x:
          fi = next(i for i in F['incidents'] if i['n'] == x['n'])
          start = fi['start']; end = fi.get('end', ''); ntouch = fi.get('touch_count', 0)
          fault_t = {}; tts = [tsec(tc.get('time', '0:0')) for tc in fi['touches']]
          for a in x.get('at_fault') or []:
              for tt in a.get('touches') or [{'time': x['time'], 'sev': a.get('sev')}]:
                  j = min(range(len(tts)), key=lambda j: abs(tts[j] - tsec(tt['time'])))
                  fault_t.setdefault(j, []).append((disp(a['driver']), tt.get('sev'), tt.get('type') or x.get('type', '')))
          for ti, tc in enumerate(fi['touches']):
              hit = fault_t.get(ti); pc = tc.get('per_car', {})
              parts = [f"{tc.get('time','')}: {' and '.join(disp(c) for c in tc.get('cars', []))} touch {tc.get('where','')}."]
              if 'overlap_m' in tc:
                  parts.append(f"{disp(tc.get('behind'))} behind {disp(tc.get('front'))} (overlap {tc['overlap_m']} m of 5.1, side gap {tc.get('side_gap_m')} m, closing {tc.get('closing_kmh')} km/h).")
              mv = [f"{disp(n)} {v.get('moved_vs_expected_line_toward_other_1s_m'):+.1f} m" for n, v in pc.items() if v.get('moved_vs_expected_line_toward_other_1s_m') is not None]
              if mv: parts.append('Moved towards the other car vs expected line (last 1 s): ' + ', '.join(mv) + '.')
              if tc.get('game_logged_only'): parts.append('(contact logged by the game; outlines just miss)')
              if hit:
                  v = 'fault'; who = [h[0] for h in hit]; sev = max(h[1] or 0 for h in hit); label = 'At fault: ' + ', '.join(f'{h[0]} sev {h[1]}' for h in hit)
              else:
                  v = {'none': 'light', 'ri': 'ri'}.get(call, 'after'); who = []; sev = None
                  label = {'light': 'Light touch', 'ri': 'Racing incident', 'after': 'No blame'}[v]
              touches.append(dict(v=v, who=who, sev=sev, persev={h[0]: h[1] for h in (hit or [])}, pertype={h[0]: h[2] for h in (hit or [])},
                                  label=label, type=hit[0][2] if hit else '', txt=' '.join(parts), pair=[disp(c) for c in tc.get('cars', [])]))
          for c in fi.get('consequences', []):
              s = f"{disp(c['car'])}: " + (f"lost {c['lost_s']} s, " if c.get('lost_s') is not None else "") + f"P{c.get('from_pos')} → P{c.get('to_pos')}"
              if c.get('spun'): s += f", spun ({c.get('max_slip_deg')}°)"
              elif (c.get('max_slip_deg') or 0) > 15: s += f", slid ({c.get('max_slip_deg')}°)"
              if (c.get('off_track_s') or 0) >= 0.5: s += f", off track {c['off_track_s']} s"
              if c.get('retired'): s += ', retired'
              res.append(s)
          kind = call if call != 'both' else 'fault'
      else:
          who = [disp(a['driver']) for a in x.get('at_fault') or []]
          touches = [dict(v='fault' if who else 'light', who=who, sev=x.get('sev') if who else None,
                          persev={w: x.get('sev') for w in who}, pertype={w: x.get('type', '') for w in who},
                          label=('At fault: ' + ', '.join(f"{w} sev {x.get('sev')}" for w in who)) if who else 'No incident',
                          type=x.get('type', '') if who else '', txt=f"{start}: no contact. " + disp(x.get('why', '')), pair=[disp(c) for c in x['cars']])]
          kind = 'noncontact'; end = start
      drv = []
      for a in x.get('at_fault') or []:
          s = [tt.get('sev') or 0 for tt in a.get('touches') or []] or [a.get('sev') or 0]
          tot = a.get('sev') or combine(s); drv.append(dict(name=disp(a['driver']), sevs=s, total=tot, pts=PTS.get(tot, 0)))
      link = f"{SITE}?id={inc['id']}&sid={r['sid']}"
      items.append(dict(id=inc['id'], race=race, kind=kind, call=call, atfault=[disp(a['driver']) for a in x.get('at_fault') or []],
          drivers=[disp(c) for c in x['cars']], start=start, end=end, ntouch=ntouch,
          type=x.get('type') or {'none': 'Not an incident', 'ri': 'Racing incident'}.get(call, ''),
          conf=(x.get('confidence') or '') + ' confidence', reason=re.sub(r'\s*\[S\d+\]', '', x.get('why', '')), touches=touches, results=res,
          engine='', engdiff=False, link=link, drv=drv, isev=x.get('sev') or 0, ipts=sum(q['pts'] for q in drv),
          group=pk['group'], ask=real_txt(pk['ask']), context='Why I am not sure: ' + real_txt(pk['unsure'])))
  out = os.path.join(DIR, f'{date}.json')
  old = json.load(open(out)) if os.path.exists(out) else {}
  d = int(date[8:]); mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][int(date[5:7]) - 1]
  page = {'stream': date, 'title': f'Staff grading · {d} {mon} stream', 'approved': bool(old.get('approved')),
          'races': races, 'items': items}
  json.dump(page, open(out, 'w'), ensure_ascii=False, indent=1)
  idx_p = os.path.join(DIR, 'index.json')
  idx = json.load(open(idx_p)) if os.path.exists(idx_p) else []
  idx = [x for x in idx if x['stream'] != date] + [{'stream': date, 'title': page['title'], 'approved': page['approved'],
                                                       'ids': [i['id'] for i in items]}]
  json.dump(sorted(idx, key=lambda x: x['stream'], reverse=True), open(idx_p, 'w'), indent=1)
  for i in items: print(i['id'], i['race'], i['call'], i['atfault'], len(i['touches']), i['isev'], i['ipts'])


if __name__ == '__main__':
    {'suggest': lambda d: suggest(d) or suggest_live(d), 'build': build}[sys.argv[1]](sys.argv[2])
