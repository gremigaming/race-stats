"""November re-judge, batch 11-15 Nov: first pass + steward overrides -> <rec>.verdicts.json (staged, not live).

    python3 grading/ai-steward/rejudge/batch-11-15/judge.py draft  2026-11-11   # first pass from the shared metrics
    python3 grading/ai-steward/rejudge/batch-11-15/judge.py review 2026-11-11   # digest of every felt / flagged item
    python3 grading/ai-steward/rejudge/batch-11-15/judge.py write  2026-11-11   # draft + overrides -> verdicts.json

The first pass applies scripts/ai_steward/rejudge_metrics.py (M0-M9, the same yardstick every batch uses) plus the
STEWARD.md rules the metrics leave out (after the finish, the game's AI driving a car, aftermath of a spin, chains,
lap-1 packs, wet races, no-contact candidates). Every felt incident and every non-`none` no-contact candidate is then
read by the steward; where the call differs, overrides-<date>.json holds the steward's own call (call, at-fault per
touch, type, severity, why). Nothing here is read by the site.
"""
import json, os, sys, glob, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'ai_steward'))
import rejudge_metrics as RM

PTS = {0: 0, 1: 0, 2: -0.5, 3: -1, 4: -3, 5: -5, 6: -8, 7: -12, 8: -18, 9: -25, 10: -35}
TYPE = {'M1': 'Ran into the back of the car ahead', 'M1L': 'Braked too late into the car ahead',
        'M2': 'Dived in without being alongside enough', 'M3': 'Turned in on a car alongside',
        'M4': 'Left no room on the exit', 'M4b': 'Moved across into the car alongside',
        'M5': 'Brake test', 'M6': 'Moved across on a straight', 'M7': 'Unsafe rejoin into a car',
        'M8': 'Both drifted together on a straight', 'LATE': 'Late move across into the car behind', 'HL': 'Left the line into the car alongside'}


def short(lab):
    """'#8 Stepino81 [S2]' -> 'Stepino81'"""
    s = lab.rsplit(' [S', 1)[0]
    return s.split(' ', 1)[1] if s.startswith('#') and ' ' in s else s


def combine(sevs):
    """worst + half of each other, extras at most +2, round down, max 10"""
    s = sorted(sevs, reverse=True)
    return min(10, int(s[0] + min(2, sum(x / 2 for x in s[1:])))) if s else 0


def ai_from(facts):
    out = {}
    for lab, txt in (facts.get('ai_took_over') or {}).items():
        try:
            m, s = txt.split('from ')[1].split(' ')[0].split(':'); out[lab] = int(m) * 60 + float(s)
        except Exception:
            out[lab] = 0
    return out


def conseq_text(inc, labs):
    bits = []
    for c in inc.get('consequences', []):
        if c['car'] in labs: continue
        b = []
        if c.get('retired'): b.append('retired')
        if c.get('spun'): b.append('spun')
        if (c.get('off_track_s') or 0) > 0.5: b.append('went off')
        if (c.get('lost_s') or 0) >= 0.5: b.append('lost %.1f s' % c['lost_s'])
        if c.get('from_pos') and c.get('to_pos') and c['to_pos'] > c['from_pos']:
            b.append('dropped P%d to P%d' % (c['from_pos'], c['to_pos']))
        if b: bits.append('%s %s' % (short(c['car']), ', '.join(b)))
    return '; '.join(bits) or 'nobody else lost real time'


def judge_touch(inc, tc, facts, ai, prev):
    """-> dict(at_fault=[labels], codes=[..], flags=[..], note)"""
    bad, fl, m = RM.classify(tc)
    codes = [f.split()[0] for f in fl if not f.startswith('M6b')]
    labs = {tc['front'] if r == 'F' else tc['behind'] for r in bad}
    F, B = tc['front'], tc['behind']
    note = []
    # no metric: use the hold-line sim (the car whose own expected line would have missed, left it)
    if not labs:
        hlF, hlB = m['hlF'], m['hlB']
        if hlF is not None and hlB is not None:
            if hlF > 0.2 and hlB <= 0 and m['Fx'] >= 0.3: labs.add(F); codes.append('HL')
            elif hlB > 0.2 and hlF <= 0 and m['Bx'] >= 0.3: labs.add(B); codes.append('HL')
            elif hlF > 0.2 and hlB > 0.2 and m['Fx'] >= 0.3 and m['Bx'] >= 0.3: labs |= {F, B}; codes.append('HL')
    # M1 into a car that was already sliding / rejoining: not a plain rear-end
    if 'M1' in codes and (m['Fslip'] >= 20 or m['Foff'] > 0.3):
        labs.discard(B); codes.remove('M1'); note.append('car ahead already sliding or rejoining')
    # M1 but the car ahead moved across beyond its own line into the car behind (its own line would have missed):
    # a late move across (GreMi ABU-20 / rule 6), not a rear-end
    if 'M1' in codes and m['Fx'] >= 1.0 and (m['hlF'] or 0) > 0 and (m['hlB'] if m['hlB'] is not None else 0) <= 0:
        labs.discard(B); labs.add(F); codes[codes.index('M1')] = 'LATE'
    if 'M1' in codes and m['Bbp'] >= 20:
        codes[codes.index('M1')] = 'M1L'
    # aftermath: a car already spinning from an earlier touch of this incident
    for lab in list(labs):
        if prev and tc['per_car'].get(lab, {}).get('slip_before_deg', 0) >= 40:
            labs.discard(lab); note.append('%s already spinning from the first touch' % short(lab))
    # the game's AI drove the car, or the car had finished
    for lab in list(labs):
        if lab in ai and tc['t'] >= ai[lab]: labs.discard(lab); note.append('%s: game AI driving' % short(lab))
        if tc['per_car'].get(lab, {}).get('status') not in (None, 'racing'): labs.discard(lab)
    return dict(at_fault=sorted(labs), codes=codes, flags=fl, note=note, m=m)



def judge_incident(inc, facts, wet, ai):
    lap = inc['lap']
    if inc.get('after_finish'):
        return dict(call='none', type='After the finish line', why='Touch after the chequered flag.', touches=[], conf='high')
    felt = RM.felt(inc, lap)
    tj = []; drv = {}
    for i, tc in enumerate(inc['touches']):
        j = judge_touch(inc, tc, facts, ai, i > 0)
        sub = dict(inc, consequences=[c for c in inc.get('consequences', []) if c['car'] in tc['cars']])
        # one at fault: what it cost the other car; both at fault: what it cost either (same severity, BRA-08)
        sev = RM.severity(sub, tc, j['at_fault'] if len(j['at_fault']) == 1 else []) if j['at_fault'] else 0
        if j['at_fault'] and not felt and not ({'M1', 'M1L'} & set(j['codes'])):
            j['note'].append('not felt'); j['at_fault'] = []; sev = 0     # M0: only a clear rear-end keeps sev 2
        if j['at_fault'] and felt and ({'M1', 'M1L'} & set(j['codes'])) and j['m']['cl'] >= 25 and sev == 3:
            sev = 4                                                         # ABU-15: rear-end at 25+ km/h closing
        if wet and sev > 1: sev -= 1
        if j['at_fault'] and sev <= 1:          # nobody in this touch felt it: no fault for this touch (M0)
            j['note'].append('not felt (%s)' % ','.join(short(x) for x in j['at_fault'])); j['at_fault'] = []; sev = 0
        code = j['codes'][0] if j['codes'] else ''
        if code == 'M4' and 'exit' not in (tc.get('where') or ''): code = 'M4b'
        t = dict(time=tc['time'], cars=tc['cars'], where=tc.get('where'), at_fault=j['at_fault'],
                 type=TYPE.get(code, 'Contact, nobody left their line'), sev=sev if j['at_fault'] else 0,
                 flags=j['flags'], note=j['note'])
        tj.append(t)
        for lab in j['at_fault']:
            drv.setdefault(lab, []).append((tc['time'], sev))
    harm = RM.victim_harm(inc, list(drv))
    if not drv:
        if not felt:
            return dict(call='none', type='Light touch, no effect', touches=tj, conf='high',
                        why='Light touch: %s.' % conseq_text(inc, []))
        return dict(call='ri', type='Racing incident', touches=tj, conf='low',
                    why='Nobody left their line by a clear margin (no metric fires); %s.' % conseq_text(inc, []))
    # harm gate: nobody felt it -> none, unless a clear metric (then the touch keeps sev 1-2)
    if not felt and max(max(s for _, s in v) for v in drv.values()) <= 1:
        return dict(call='none', type='Light touch, no effect', touches=tj, conf='high',
                    why='Light touch: %s.' % conseq_text(inc, []))
    at = []
    for lab, ts in drv.items():
        tot = combine([s for _, s in ts])
        at.append(dict(driver=lab, touches=[dict(time=a, sev=b) for a, b in ts], sev=tot, points=PTS[tot]))
    call = 'both' if len(at) > 1 else 'fault'
    first = next(t for t in tj if t['at_fault'])
    return dict(call=call, at_fault=at, type=first['type'], touches=tj, conf='medium',
                why=auto_why(inc, tj, at))


def auto_why(inc, tj, at):
    parts = []
    for t in tj:
        if not t['at_fault']: continue
        fl = '; '.join(f.split(' ', 1)[1] for f in t['flags'] if not f.startswith('M6b')) or 'left the line into the other car (hold-line check)'
        parts.append('%s %s: %s (%s).' % (t['time'], t['where'] or '', ' and '.join(short(x) for x in t['at_fault']), fl))
        if len(parts) >= 2: break
    parts.append('Effect: %s.' % conseq_text(inc, [a['driver'] for a in at]))
    return ' '.join(parts)


def judge_scan(c):
    k = c['kind']
    if k in ('contact', 'contact_other'):
        return None if k == 'contact' else dict(call='none', type='Contact outside the race (pit lane / grouped)', why='Game contact not part of a race battle (%s).' % c.get('why_listed', ''))
    rc = c.get('other_reaction') or c.get('behind_reaction') or {}
    forced = (rc.get('extra_brake') or 0) >= 0.3 or (rc.get('steer_away') or 0) >= 0.5 or (rc.get('wheels_off') or 0) > 0
    mv, ot = (c['cars'] + [None])[:2]
    gap = c.get('min_gap_m', 9)
    if gap is not None and gap < -0.05:
        return dict(call='none', type='Cars passed through each other (ghosted), no contact',
                    why='The car bodies overlapped (%.2f m) without a game contact: at least one car was ghosted.' % gap)
    if k == 'near_miss':
        real = (rc.get('extra_brake') or 0) >= 0.3 or (rc.get('steer_away') or 0) >= 0.5 or (rc.get('wheels_off') or 0) > 0
        if c.get('moved_toward_m', 0) >= 1.5 and real and gap < 0.6 and c.get('overlap_m', 0) >= 1.0 and (forced or c.get('min_gap_m', 9) < 0.3):
            sev = 5 if (rc.get('wheels_off') or 0) > 0 or (rc.get('slower_than_normal_kmh') or 0) >= 30 else 4
            return dict(call='fault', at=[mv], sev=sev, type='Failed take-out (moved into a car alongside, no contact)',
                        why='%s moved %.1f m towards %s with %.1f m overlap; %s had to avoid (brake %+.2f, steer %.2f, wheels off %s, gap %.2f m).' % (
                            short(mv), c['moved_toward_m'], short(ot), c['overlap_m'], short(ot), rc.get('extra_brake') or 0,
                            rc.get('steer_away') or 0, rc.get('wheels_off') or 0, c.get('min_gap_m', 9)))
        return dict(call='none', type='Close move, no effect', why='%s moved %.1f m towards %s (overlap %.1f m, gap %.2f m) but the other car did not have to react.' % (
            short(mv), c.get('moved_toward_m', 0), short(ot), c.get('overlap_m', 0), c.get('min_gap_m', 9)))
    if k == 'unsafe_rejoin':
        spd = (c.get('other_speed') or 0) / 3.6
        if (c.get('other_behind_m') or 99) < spd * 2 and forced and (c.get('min_gap_m') or 9) < 3:
            sev = 5 if (rc.get('wheels_off') or 0) > 0 or (c.get('min_gap_m') or 9) < 0.5 else 4
            return dict(call='fault', at=[mv], sev=sev, type='Unsafe rejoin (no contact)',
                        why='%s rejoined at %d km/h with %s %d m behind at %d km/h; %s had to avoid (brake %+.2f, steer %.2f, gap %.1f m).' % (
                            short(mv), c['rejoin_speed'], short(ot), c['other_behind_m'], c['other_speed'], short(ot),
                            rc.get('extra_brake') or 0, rc.get('steer_away') or 0, c.get('min_gap_m') or 9))
        return dict(call='none', type='Rejoin with room', why='%s rejoined with %s %d m behind; it did not have to react enough.' % (short(mv), short(ot), c.get('other_behind_m') or 0))
    if k in ('brakecheck', 'lift'):
        if forced:
            return dict(call='fault', at=[mv], sev=4, type='Brake test' if k == 'brakecheck' else 'Lifted on a straight in front of a close car',
                        why='%s %s on a straight with %s %.1f m behind, who had to brake (%+.2f).' % (
                            short(mv), 'braked' if k == 'brakecheck' else 'lifted', short(ot), c.get('gap_m', 0), rc.get('extra_brake') or 0))
        return dict(call='none', type='Slowed on a straight, no effect', why='The car behind did not have to react.')
    if k == 'weave':
        return dict(call='fault', at=[mv], sev=4, type='Weaving in front of a close car',
                    why='%s changed direction %d times on a straight with %s %.1f m behind.' % (short(mv), c['moves'], short(ot), c['gap_m']))
    if k == 'corner_cut':
        if c.get('gained_s', 0) > 1 and c.get('cars_passed'):
            return dict(call='fault', at=[mv], sev=3, type='Cut the track to get ahead',
                        why='%s cut %.1f m beyond the line, gained %.1f s and passed %s.' % (short(mv), c['beyond_line_m'], c['gained_s'], ', '.join(short(x) for x in c['cars_passed'])))
        return dict(call='none', type='Track limits, no car gained on', why='%s gained %.1f s but passed nobody; the game handles track limits.' % (short(mv), c.get('gained_s', 0)))
    if k == 'wrong_way':
        if c.get('cars_close') and (c.get('max_speed') or 0) > 60:
            return dict(call='review', type='Wrong way with cars close', why='%s drove %.1f s the wrong way (max %d km/h) with %s close.' % (
                short(mv), c.get('seconds', 0), c.get('max_speed', 0), ', '.join(short(x) for x in c['cars_close'])))
        return dict(call='none', type='Turned around, nobody near', why='Spin / turn-around with nobody close.')
    if k == 'slow_block':
        return dict(call='review', type='Slow driving', why='Game flagged slow driving for %s.' % short(mv))
    return dict(call='review', type=k, why='unknown kind')


def day_files(date):
    return sorted(glob.glob(os.path.join(ROOT, 'grading', 'ai-steward', 'rejudge', date, '*.facts.json')))


def draft(date):
    out = {}
    for p in day_files(date):
        f = json.load(open(p)); rec = os.path.basename(p)[:-11]
        sc = json.load(open(p.replace('.facts.json', '.scan.json')))
        wet = (f.get('info') or {}).get('weather', 0) >= 3; ai = ai_from(f)
        incs = []
        for inc in f['incidents']:
            v = judge_incident(inc, f, wet, ai)
            v.update(n=inc['n'], time=inc['start'], lap=inc['lap'], cars=inc['cars'])
            incs.append(v)
        scs = []
        for c in sc['candidates']:
            v = judge_scan(c)
            if v is None: continue
            v.update(id=c['id'], kind=c['kind'], time=c['time'], lap=c['lap'], cars=c['cars'])
            if v.get('at') and any(x in ai and c['t'] >= ai[x] for x in v['at']):
                v.update(call='none', why=v['why'] + ' The game AI was driving that car.')
            scs.append(v)
        out[rec] = dict(track=f['track'], wet=wet, incidents=incs, scan=scs)
    json.dump(out, open(os.path.join(HERE, 'draft-%s.json' % date), 'w'), indent=0)
    import collections
    for rec, d in out.items():
        print(rec, dict(collections.Counter(i['call'] for i in d['incidents'])),
              dict(collections.Counter(s['call'] for s in d['scan'])))


def review(date, only=None):
    D = json.load(open(os.path.join(HERE, 'draft-%s.json' % date)))
    for rec, d in D.items():
        if only and only not in rec: continue
        f = {i['n']: i for i in json.load(open(os.path.join(ROOT, 'grading', 'ai-steward', 'rejudge', date, rec + '.facts.json')))['incidents']}
        print('=====', rec, 'WET' if d['wet'] else '')
        for v in d['incidents']:
            inc = f[v['n']]
            if v['call'] == 'none' and not RM.felt(inc, inc['lap']): continue
            print('#%d %s L%d %s | %s %s' % (v['n'], v['time'], v['lap'], v['call'].upper(), v['type'],
                  ' '.join('%s=%d' % (short(a['driver']), a['sev']) for a in v.get('at_fault', []))))
            for t, tc in zip(v['touches'], inc['touches']):
                m = RM.touch_metrics(tc); pc = tc['per_car']
                print('   %s %-18s F=%s B=%s ov=%.1f/%.1f cl=%d Fx=%.1f Bx=%.1f ins=%s hl=%s/%s Fbp=%s Bbp=%s slip=%.0f/%.0f off=%.1f/%.1f -> %s %s %s' % (
                    t['time'], (t['where'] or '')[:18], short(tc['front']), short(tc['behind']), m['ov'], m['ov_turnin'], m['cl'],
                    m['Fx'], m['Bx'], m['inside'], m['hlF'], m['hlB'], m['Fbp'], m['Bbp'], m['Fslip'], m['Bslip'], m['Foff'], m['Boff'],
                    ','.join(short(x) for x in t['at_fault']) or '-', (str(t['sev']) + ' ' + '/'.join(f.split()[0] for f in t['flags'])) if t['at_fault'] else '/'.join(f.split()[0] for f in t['flags']), ('[' + '; '.join(t['note']) + ']') if t['note'] else ''))
            print('   =>', conseq_text(inc, []))
        for s in d['scan']:
            if s['call'] != 'none':
                print('S %s %s L%d %s | %s | %s' % (s['id'], s['time'], s['lap'], s['call'].upper(), s['type'], s['why']))


def write(date):
    D = json.load(open(os.path.join(HERE, 'draft-%s.json' % date)))
    op = os.path.join(HERE, 'overrides-%s.json' % date)
    O = json.load(open(op)) if os.path.exists(op) else {}
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).replace(microsecond=0).isoformat() + 'Z'
    for rec, d in D.items():
        ov = dict(O.get(rec, {}))
        pr = os.path.join(HERE, 'ov', rec + '.json')
        if os.path.exists(pr): ov.update(json.load(open(pr)))
        f = json.load(open(os.path.join(ROOT, 'grading', 'ai-steward', 'rejudge', date, rec + '.facts.json')))
        labs = set(f['drivers'])
        incs = []; pts = {}
        for v in d['incidents']:
            o = ov.get(str(v['n']))
            e = dict(n=v['n'], time=v['time'], lap=v['lap'], cars=v['cars'], call=v['call'], at_fault=v.get('at_fault', []),
                     type=v['type'], sev=max([a['sev'] for a in v.get('at_fault', [])] or [0]), confidence=v['conf'], why=v['why'],
                     touches=[dict(time=t['time'], cars=t['cars'], at_fault=t['at_fault'], type=t['type'], sev=t['sev'])
                              for t in v['touches']], source='ai', steward_checked=o is not None)
            if o:
                apply_override(e, o, labs)
            for a in e['at_fault']:
                pts[a['driver']] = pts.get(a['driver'], 0) + a['points']
            incs.append(e)
        nc = []
        for s in d['scan']:
            o = ov.get(s['id'])
            e = dict(id=s['id'], kind=s['kind'], time=s['time'], lap=s['lap'], cars=s['cars'], call=s['call'], type=s['type'], why=s['why'])
            if s.get('at'):
                e['at_fault'] = [dict(driver=x, sev=s['sev'], points=PTS[s['sev']]) for x in s['at']]
            if o:
                apply_override(e, o, labs)
            if e['call'] == 'review':
                raise SystemExit('unreviewed candidate %s %s' % (rec, s['id']))
            if e['call'] in ('fault', 'both'):
                e['sev'] = max(a['sev'] for a in e['at_fault'])
                for a in e['at_fault']:
                    pts[a['driver']] = pts.get(a['driver'], 0) + a['points']
            else:
                e.pop('at_fault', None)
            nc.append(e)
        import collections
        cc = collections.Counter(i['call'] for i in incs)
        out = dict(recording=rec, track=d['track'], judged_at=now, steward='AI steward, November re-judge (batch 11-15 Nov)',
                   rules='REJUDGE.md + rejudge/metrics.md (M0-M9), severity option D', incidents=incs, no_contact=nc,
                   summary=dict(incidents=len(incs), faults=cc['fault'], both=cc['both'], ri=cc['ri'], none=cc['none'],
                                no_contact_faults=sum(1 for x in nc if x['call'] in ('fault', 'both')),
                                points={k: v for k, v in sorted(pts.items(), key=lambda x: x[1]) if v}))
        json.dump(out, open(os.path.join(ROOT, 'grading', 'ai-steward', 'rejudge', date, rec + '.verdicts.json'), 'w'), indent=1)
        print(rec, out['summary'])


def apply_override(e, o, labs):
    """o: {call, type, why, conf, at: {label: sev} or {label: [[time, sev], ...]}, touches: {time: {at, type}}}"""
    for k in ('call', 'type', 'why'):
        if k in o: e[k] = o[k]
    if 'conf' in o: e['confidence'] = o['conf']
    if e['call'] in ('none', 'ri'):
        e['at_fault'] = []; e['sev'] = 0
        for t in e.get('touches', []): t.update(at_fault=[], sev=0)
    def res(lab):
        if lab in labs: return lab
        hit = [x for x in labs if short(x) == lab]
        assert len(hit) == 1, 'unknown driver %r' % lab
        return hit[0]
    if 'at' in o:
        at = []
        for lab, s in o['at'].items():
            lab = res(lab)
            if isinstance(s, list):
                tot = combine([x[1] for x in s]); tl = [dict(time=a, sev=b) for a, b in s]
            else:
                tot = s; tl = [dict(time=t['time'], sev=s) for t in e.get('touches', []) if lab in t['cars']][:1]
            at.append(dict(driver=lab, touches=tl, sev=tot, points=PTS[tot]))
        e['at_fault'] = at; e['sev'] = max(a['sev'] for a in at)
        for t in e.get('touches', []):
            if 'touches' in o: continue
            hit = [a['driver'] for a in at if any(x['time'] == t['time'] for x in a['touches'])]
            t.update(at_fault=hit, sev=max([x['sev'] for a in at for x in a['touches'] if x['time'] == t['time']] or [0]))
    for tm, td in (o.get('touches') or {}).items():
        for t in e.get('touches', []):
            if t['time'] == tm:
                if 'at' in td: t['at_fault'] = [res(x) for x in td['at']]
                if 'type' in td: t['type'] = td['type']
                if 'sev' in td: t['sev'] = td['sev']
    e['steward_checked'] = True


if __name__ == '__main__':
    cmd, date = sys.argv[1], sys.argv[2]
    {'draft': draft, 'write': write}.get(cmd, lambda d: review(d, sys.argv[3] if len(sys.argv) > 3 else None))(date)
