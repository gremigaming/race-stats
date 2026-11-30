"""Measurable versions of GreMi's judging words, for the November re-judge (grading/ai-steward/rejudge/metrics.md).

Every batch thread uses THIS file, so 2 Nov and 29 Nov are judged with the same yardstick.

    python3 scripts/ai_steward/rejudge_metrics.py calibrate            # agreement with GreMi's graded touches
    python3 scripts/ai_steward/rejudge_metrics.py apply <facts.json>   # metric flags + draft call per incident

The metrics give a DRAFT (who moved, who could have avoided it, how big). The steward still reads every felt
incident and decides; a metric never overrules a clear story in the numbers. See metrics.md for the numbers.
"""
import json, os, sys, glob, re, collections

ALONG = 2.5      # M2: front wheels level with the other car's rear wheels (overlap metres)
MOVE = 0.5       # M3/M4: moved towards the other car beyond its own expected line in the last 1 s
GRADINGS = '/mnt/project-files/rulebook-v17/gradings/all-gradings.json'


def _g(d, k, default=None):
    v = d.get(k) if d else None
    return default if v is None else v


def touch_metrics(tc):
    F = tc['per_car'].get(tc['front'], {}); B = tc['per_car'].get(tc['behind'], {})
    oh = tc.get('overlap_history_m') or {}
    ov = _g(tc, 'overlap_m', 0); ov05 = _g(oh, '0.5', ov); ov1 = _g(oh, '1.0', ov05)
    hl = tc.get('hold_line_sim_min_gap_m') or {}
    where = tc.get('where', '')
    m = dict(
        ov=ov, ov_turnin=max(ov05, ov1), cl=_g(tc, 'closing_kmh', 0),
        Fx=_g(F, 'moved_vs_expected_line_toward_other_1s_m', _g(F, 'moved_toward_other_last_1s_m', 0) * 0.5),
        Bx=_g(B, 'moved_vs_expected_line_toward_other_1s_m', _g(B, 'moved_toward_other_last_1s_m', 0) * 0.5),
        Fmv=_g(F, 'moved_toward_other_last_1s_m', 0), Bmv=_g(B, 'moved_toward_other_last_1s_m', 0),
        Froom=_g(F, 'room_left_on_far_side_m', 9), Broom=_g(B, 'room_left_on_far_side_m', 9),
        Fbp=_g(F, 'brake_point_later_than_own_pct', 0), Bbp=_g(B, 'brake_point_later_than_own_pct', 0),
        Fbrk=_g(F, 'brake_now', 0), Fbrk_norm=max(_g(F, 'brake_normal_own', 0), _g(F, 'brake_normal_field', 0)),
        Foff=_g(F, 'off_track_before_s', 0), Boff=_g(B, 'off_track_before_s', 0),
        Fslip=_g(F, 'slip_before_deg', 0), Bslip=_g(B, 'slip_before_deg', 0),
        hlF=_g(hl, 'front_car_holds_line'), hlB=_g(hl, 'behind_car_holds_line'),
        straight=('straight' in where or 'run to' in where), exit='exit' in where,
        inside='F' if tc.get('inside_car') == tc['front'] else 'B')
    return m


def classify(tc):
    """-> (set of roles at fault {'F','B'}, [metric flags], metrics)"""
    m = touch_metrics(tc); fl = []; bad = set()
    ins = m['inside']; out = 'B' if ins == 'F' else 'F'
    x = {'F': m['Fx'], 'B': m['Bx']}
    ov, ovT = m['ov'], m['ov_turnin']; best = max(ov, ovT); corner = not m['straight']
    # M7 rejoin: came back from off track (>0.3 s off) and moved toward the other car
    if m['Foff'] > 0.3 and m['Fx'] > 0: bad.add('F'); fl.append('M7 front car rejoined into the other car')
    if m['Boff'] > 0.3 and m['Bx'] > 0: bad.add('B'); fl.append('M7 car behind rejoined into the other car')
    # M1 rear-end / braked too late: never alongside (<1 m overlap) and closing >= 3 km/h
    if best < 1.0 and m['cl'] >= 3:
        bad.add('B'); fl.append('M1 ran into the car ahead (best overlap %.1f m, closing %d km/h%s)' % (
            best, m['cl'], ', braked %d%% later than own laps' % m['Bbp'] if m['Bbp'] >= 20 else ''))
    # M2 not alongside enough: inside attacker under 2.5 m overlap at turn-in, in a corner
    elif corner and ins == 'B' and ovT < ALONG and not m['exit']:
        bad.add('B'); fl.append('M2 not alongside enough (%.1f m overlap at turn-in, needs 2.5)' % ovT)
    if best >= ALONG and corner:
        # M3 turned in too early: OUTSIDE car moves >= 0.5 m beyond its expected line toward a car alongside
        if not m['exit'] and x[out] >= MOVE:
            bad.add(out); fl.append('M3 turned in too early on a car alongside (%.1f m beyond its line)' % x[out])
        # M4 exit squeeze: INSIDE car runs wide >= 0.5 m into the outside car on the exit
        if m['exit'] and x[ins] >= MOVE:
            bad.add(ins); fl.append('M4 ran wide on the exit into the car alongside (%.1f m)' % x[ins])
        # M4b inside car moves across into the outside car before the apex (>= 1 m, more than the other)
        if not m['exit'] and x[ins] >= MOVE + 0.5 and x[ins] > x[out]:
            bad.add(ins); fl.append('M4 inside car moved across into the car alongside (%.1f m)' % x[ins])
    if m['straight'] and best >= 1.0:
        # M8 both drift together side by side
        if m['Fx'] >= MOVE and m['Bx'] >= MOVE:
            bad |= {'F', 'B'}; fl.append('M8 both moved toward each other side by side (%.1f / %.1f m)' % (m['Fx'], m['Bx']))
        elif m['Fx'] >= 1.0 and m['Fx'] > m['Bx']:
            bad.add('F'); fl.append('M6 moved across on a straight into a car alongside (%.1f m)' % m['Fx'])
        elif m['Bx'] >= 1.0:
            bad.add('B'); fl.append('M6 moved across on a straight into a car alongside (%.1f m)' % m['Bx'])
    # M6b late defending: straight, front moves >= 1 m while a car closes >= 10 km/h, not yet alongside
    if m['straight'] and best < 1.0 and m['Fmv'] >= 1.0 and m['cl'] >= 10:
        fl.append('M6b possible late block (front moved %.1f m, closing %d km/h): check' % (m['Fmv'], m['cl']))
    # M5 brake check: front brakes >= 25 % earlier than own laps, harder than normal, car right behind
    if m['Fbp'] <= -25 and m['Fbrk'] > m['Fbrk_norm'] + 0.2 and best < 1.5:
        bad.add('F'); fl.append('M5 braked %d%% earlier than own laps with a car right behind' % -m['Fbp'])
    return bad, fl, m


def victim_harm(inc, at_fault_labels):
    worst = 0; spun = False; pl = 0; ret = False
    for c in inc.get('consequences', []):
        if c['car'] in at_fault_labels:
            continue
        worst = max(worst, c.get('lost_s') or 0)
        spun |= bool(c.get('spun')) or (c.get('off_track_s') or 0) > 0.5
        ret |= bool(c.get('retired'))
        if c.get('from_pos') and c.get('to_pos'):
            pl = max(pl, c['to_pos'] - c['from_pos'])
    return worst, spun, pl, ret


def felt(inc, lap):
    """M0 harm gate: somebody lost >= 0.5 s (lap 1: 1 s), spun, went off > 0.5 s, retired or lost a place."""
    w, s, p, r = victim_harm(inc, [])
    return w >= (1.0 if lap == 1 else 0.5) or s or r or p >= 1


def severity(inc, tc, at_fault_labels):
    """M9 severity (option D scale) from what it cost the OTHER car(s)."""
    m = touch_metrics(tc)
    worst, spun, pl, ret = victim_harm(inc, at_fault_labels)
    cl = max(m['cl'], 0)
    if worst < (1.0 if tc['lap'] == 1 else 0.5) and not spun and not ret and pl < 1:
        return 2 if cl >= 10 else 1
    s = 3 if (worst < 1.5 and not spun and pl <= 1) else 4
    if spun or worst >= 3.0 or pl >= 3 or ret: s = 5
    if worst >= 8 or ret or cl >= 45: s = 6
    if (ret and cl >= 45) or cl >= 80 or worst >= 20: s = 7
    return s


def draft(inc):
    """Draft call for one facts incident: per touch flags, at-fault labels, severity."""
    out = []
    for tc in inc['touches']:
        bad, fl, m = classify(tc)
        labs = [tc['front'] if r == 'F' else tc['behind'] for r in sorted(bad)]
        out.append(dict(time=tc['time'], cars=tc['cars'], flags=fl, at_fault=labs,
                        sev=severity(inc, tc, labs) if labs else 0))
    return dict(n=inc['n'], felt=felt(inc, inc['lap']), touches=out)


# ---------------------------------------------------------------- calibration against GreMi's graded touches
def _role(who, tc):
    w = (who or '').lower()
    if 'both' in w or 'all' in w: return 'both'
    if not w: return '-'
    toks = [t.strip() for t in re.split(r'[,/]| and ', w) if t.strip()]; res = []
    for r in ('front', 'behind'):
        lab = tc[r].lower()
        for t in toks:
            t2 = re.sub(r'\(.*?\)', '', t).replace(' player', '').strip(); mm = re.match(r'#(\d+)', t2)
            if (mm and lab.startswith('#' + mm.group(1) + ' ')) or (not mm and len(t2) >= 2 and t2 in lab):
                res.append(r); break
    return 'both' if len(res) == 2 else res[0] if res else 'other'


def calibrate():
    G = json.load(open(GRADINGS))['items']
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'grading', 'ai-steward')
    facts = {os.path.basename(p)[:-11]: json.load(open(p)) for p in glob.glob(os.path.join(root, '2026-11-*', '*.facts.json'))}
    conf = collections.Counter(); fam = collections.defaultdict(collections.Counter); sevd = []; gate = collections.Counter()
    for g in G:
        if g['type'] in ('No answer', 'Not visible in the viewer') or g['rec'] not in facts: continue
        best = None
        for inc in facts[g['rec']]['incidents']:
            for tc in inc['touches']:
                d = abs(tc['t'] - g['t'])
                if best is None or d < best[0]: best = (d, inc, tc)
        if not best or best[0] > 3: continue
        _, inc, tc = best; who = _role(g['who'], tc)
        if who == 'other': continue
        bad, fl, m = classify(tc)
        p = 'both' if bad == {'F', 'B'} else 'front' if bad == {'F'} else 'behind' if bad == {'B'} else '-'
        conf[(who, p)] += 1
        for f in fl: fam[f.split()[0]]['agree' if p == who else 'differs'] += 1
        if not felt(inc, inc['lap']): gate[who != '-'] += 1
        if who not in ('-',) and g.get('sev'):
            labs = [tc['front']] if who == 'front' else [tc['behind']] if who == 'behind' else [tc['front'], tc['behind']]
            gd = g['sev'] + 1 if g['sev'] >= 3 else g['sev']        # option D shift
            sevd.append(severity(inc, tc, labs) - gd)
    n = sum(conf.values()); blamed = {k: v for k, v in conf.items() if k[0] != '-'}
    print('graded touches matched:', n)
    print('who-at-fault when GreMi blamed someone: %d / %d agree' % (
        sum(v for k, v in blamed.items() if k[0] == k[1]), sum(blamed.values())))
    print('harm gate (not felt): GreMi gave no fault %d, gave a fault %d' % (gate[False], gate[True]))
    print('severity: mean diff %.2f, within 1 step %d / %d' % (
        sum(sevd) / max(len(sevd), 1), sum(abs(d) <= 1 for d in sevd), len(sevd)))
    for k in sorted(fam): print('  %-3s fired %2d, agreed %2d' % (k, sum(fam[k].values()), fam[k]['agree']))
    print('confusion (GreMi, metric):', dict(sorted(conf.items())))


if __name__ == '__main__':
    if sys.argv[1:2] == ['calibrate']:
        calibrate()
    elif sys.argv[1:2] == ['apply']:
        f = json.load(open(sys.argv[2]))
        for inc in f['incidents']:
            print(json.dumps(draft(inc)))
    else:
        print(__doc__)
