"""Live incident finder: one (possibly still growing) recording -> every candidate the steward must judge.

Kinds (GreMi 30 Nov: not only crashes):
  contact        touches the game logged (facts.py groups them into incidents with every touch)
  near_miss      (clear attempt = the same penalty as if it hit) a car moves sharply at a car alongside, no contact, and the other car has to react
                 (brakes / swerves / goes off) or ends up inches away -> failed take-out attempts
  brakecheck     front car brakes hard on a straight where nobody brakes, car close behind
  lift           front car lifts on a full-throttle straight with a car close behind (slipstream games)
  weave          3+ direction changes on a straight in front of a close car (blocking)
  unsafe_rejoin  car comes back from off track into the path of a car close behind that has to react
  corner_cut     cuts that gain more than 1 s (the game handles the small ones): on purpose to get ahead?
  wrong_way      driving against the track direction at speed (or the game's wrong-way warning)
  slow_block     the game's 'blocking by slow driving' warning
Every candidate has a stable id (kind + cars + whole second), so a later scan of a longer recording
gives the same ids for the same moments and the routine only judges new ones.
Everyone is judged, the host (GreMi) too (GreMi 30 Nov).

usage: python3 scan.py <recording name>   -> <work>/scan/<rec>.json
       python3 scan.py <recording name> --upto 1234.5   (pretend the recording ends there; tests)
"""
import json, os, sys, collections
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import scene, facts

DT = 0.1
CUT_INF = {7: 'corner cutting, gained time', 8: 'corner cutting, overtook a car', 9: 'corner cutting, overtook cars',
           27: 'ran wide, gained time (minor)', 28: 'ran wide, gained time (significant)',
           29: 'ran wide, gained time (extreme)', 25: 'lap invalidated (corner cutting)', 26: 'lap invalidated (ran wide)'}
PEN = {0: 'drive through', 1: 'stop go', 2: 'grid penalty', 3: 'penalty reminder', 4: 'time penalty', 5: 'warning',
       6: 'disqualified', 7: 'pit lane penalty'}


def groups(ts, m, gap=0.5):
    idx = np.where(m)[0]; g = []
    for q in idx:
        if g and ts[q] - ts[g[-1][1]] < gap: g[-1][1] = q
        else: g.append([q, q])
    return g


class Scan:
    def __init__(self, rec, upto=None):
        self.R = R = scene.race(rec)
        self.rec = rec
        self.N = facts.names(R)
        self.cars = sorted(R.cars)
        self.host = {c for c, d in R.drivers.items() if 'gremi' in str(d.get('name', '')).lower()}
        t1 = max(R.cars[c]['t'][-1] for c in self.cars)
        self.t_end = min(t1, upto) if upto else t1
        t0 = max(min(R.cars[c]['t'][0] for c in self.cars), 0)
        self.ts = ts = np.arange(t0, self.t_end, DT)
        # the left white line smoothed over ~28 m: map edges jump a metre between 4 m bins in wide run-off areas
        self.eLs = np.convolve(np.concatenate([R.eL[-3:], R.eL, R.eL[:3]]), np.ones(7) / 7, 'valid')
        self.P = {}
        for c in self.cars:
            C = R.cars[c]
            fin = C['t'][np.argmax(C['res'] >= 3)] if (C['res'] >= 3).any() else 1e9
            g = lambda k: np.interp(ts, C['t'], C[k])
            live = (ts > C['t'][0]) & (ts < min(C['t'][-1], fin))
            P = dict(live=live, x=g('x'), z=g('z'), fx=g('fx'), fz=g('fz'), S=g('S'), d=g('d'), v=g('v'),
                     brk=g('brk'), thr=g('thr'), steer=g('steer'), slip=g('slip'), head=g('head'), pit=g('pit'),
                     j=np.interp(ts, C['t'], C['j']).astype(int) % R.nb)
            si = np.searchsorted(C['t'], ts).clip(0, len(C['t']) - 1)
            surf = C['surf'][si]
            P['offw'] = ((surf >= 3) & (surf <= 8)).sum(1)            # wheels on grass/gravel/sand...
            el, er = R.eL[P['j']], R.eR[P['j']]
            P['beyond'] = np.maximum(P['d'] - el, er - P['d'])          # car centre past the white line (m)
            # where the car is ACROSS THE TRACK: metres from the left white line. 'd' is measured from the field's
            # racing line, which sweeps from one side to the other through corners, so a car holding its place on
            # the track 'moves' several metres in d (Prijo at Austria 29 Nov, #1129-AUT-18). Moves are judged on this.
            P['w'] = P['d'] - self.eLs[P['j']] if R.has_map else P['d']
            # sideways acceleration (g) from the game's velocity: a car can't swerve harder than ~6 g, so a bigger
            # jump is the online position correction (lag), not a move the driver made (#1129-BRA-05)
            vx, vz = g('vx'), g('vz')
            ang = np.unwrap(np.arctan2(vz, vx))
            P['alat'] = np.abs(np.gradient(ang, ts) * np.hypot(vx, vz)) / 9.81
            P['ok'] = live & (P['pit'] < 0.5) & (P['v'] > 20)
            self.P[c] = P
        self.coll = [e for e in R.m['coll'] if e['t'] <= self.t_end]
        self.pena = [e for e in R.m.get('pena', []) if e['t'] <= self.t_end]
        self.out = []

    # ---------- helpers ----------
    def nm(self, c):
        return self.N.get(c, f'car {c}')

    def add(self, kind, cars, t, te, at=None, **kw):
        """t = when it starts (keeps the id stable), at = the moment to show and judge (closest approach); the
        candidate's 't' is that moment, so the incident viewer, staff page and SR rows open where the cars are
        closest, not where the move began (#1129-AUT-18 opened 0.9 s early, 5 m apart)."""
        cars = [int(c) for c in cars]
        cid = f"{kind}-{'-'.join(map(str, sorted(cars) if kind in ('contact',) else cars))}-{int(t)}"
        if at is not None:
            kw['from_t'] = round(float(t), 1)
            t = at; te = max(te, at)
        if len(cars) == 2 and kind in ('near_miss', 'brakecheck', 'lift', 'weave', 'unsafe_rejoin') and t + 1.0 <= self.t_end:
            try:   # GreMi 7 Dec: both drivers' full input story (inputs.py); contacts get it per touch from facts.py
                kw['inputs'] = facts.inputs.for_facts(facts.inputs.story(facts._inrec(self.R), cars[0], cars[1], float(t)), self.N)
            except Exception as ex:
                kw['inputs'] = {'error': str(ex)[:120]}
        self.out.append(dict(id=cid, kind=kind, t=round(float(t), 1), te=round(float(te), 1), time=facts.mmss(t),
                             lap=int(np.interp(t, self.R.cars[cars[0]]['t'], self.R.cars[cars[0]]['lap'])),
                             cars=[self.nm(c) for c in cars], car_ids=cars, host=bool(set(cars) & self.host), **kw))

    def touched(self, a, b, t0, t1):
        return any({e['a'], e['b']} == {a, b} and t0 <= e['t'] <= t1 for e in self.coll)

    def gapbox(self, a, b, q):
        A, B = self.P[a], self.P[b]
        return scene.gap(scene.box(A['x'][q], A['z'][q], A['fx'][q], A['fz'][q]),
                         scene.box(B['x'][q], B['z'][q], B['fx'][q], B['fz'][q]))

    def reaction(self, c, q0, q1):
        """how the car reacted between samples q0..q1, measured against what it normally does at that spot
        (own clean laps, else the field): braking for a corner it always brakes for is not a reaction"""
        R, P = self.R, self.P[c]; q1 = min(q1, len(self.ts) - 1)
        if q1 <= q0: q1 = q0 + 1
        j = P['j'][q0:q1]
        nB = R.own[c]['B'][j] if c in R.own else R.R[j, 5]
        nV = R.own[c]['V'][j] if c in R.own else R.R[j, 2]
        nS = R.R[j, 3]
        lap1 = P['S'][q0] < R.L    # lap 1: everyone brakes and lifts in the pack, so speed vs own laps means little
        return dict(extra_brake=round(float(np.max(P['brk'][q0:q1] - nB)), 2),
                    steer_away=round(float(np.max(np.abs(P['steer'][q0:q1] - nS))), 2),
                    wheels_off=int(P['offw'][q0:q1].max()), max_slip=int(np.abs(P['slip'][q0:q1]).max()),
                    slower_than_normal_kmh=None if lap1 else int(np.max(nV - P['v'][q0:q1])))

    @staticmethod
    def forced(rc):
        return rc['wheels_off'] >= 2 or rc['extra_brake'] >= 0.35 or rc['steer_away'] >= 0.3 or rc['max_slip'] >= 15 or \
            (rc['slower_than_normal_kmh'] or 0) >= 25

    # ---------- contacts ----------
    def contacts(self):
        try:
            F = facts.run(self.rec)
        except Exception as ex:
            print('facts failed:', ex); return
        for inc in F['incidents']:
            if not inc['touches'] or inc['touches'][0]['t'] > self.t_end: continue
            t = inc['touches'][0]['t']
            done = inc['touches'][-1].get('t_end', t) + 8 < self.t_end   # aftermath fully recorded
            self.add('contact', inc['car_ids'], t, inc['touches'][-1].get('t_end', t), complete=done,
                     touches=len(inc['touches']), facts_n=inc['n'], severity=inc['game_contact_severity_max'])
        # every contact the game logged must end in a call (the server's fail-safe checks it): the ones facts.py
        # leaves out (pit lane, first 5 s, a car not in the race) come as 'contact_other', usually 'none'
        spans = [(e['t'] - 2, e['te'] + 2, set(e['car_ids'])) for e in self.out if e['kind'] == 'contact']
        for e in self.coll:
            if not facts.moving(self.R, e) or any(a <= e['t'] <= b and {e['a'], e['b']} <= cs for a, b, cs in spans):
                continue
            cars = [c for c in (e['a'], e['b']) if c in self.R.cars] or [e['a']]
            if len(cars) < 2 or cars[0] not in self.R.cars:
                continue
            pit = any(np.interp(e['t'], self.R.cars[c]['t'], self.R.cars[c]['pit']) >= 1 for c in cars)
            self.add('contact_other', [e['a'], e['b']], e['t'], e['t'], why_listed='pit lane' if pit else 'not grouped by facts.py',
                     severity=e.get('severity'))
            spans.append((e['t'] - 2, e['t'] + 2, {e['a'], e['b']}))

    # ---------- failed take-outs ----------
    def near_misses(self):
        ts = self.ts; cars = self.cars
        self.dropped = getattr(self, 'dropped', [])
        for i, a in enumerate(cars):
            for b in cars[i + 1:]:
                A, B = self.P[a], self.P[b]
                ok = A['ok'] & B['ok'] & (ts > 8)
                dS = A['S'] - B['S']
                along = ok & (np.abs(dS) < 6.0) & (np.abs(A['w'] - B['w']) < 4.5)
                if not along.any(): continue
                for mover, other in ((a, b), (b, a)):
                    M, O = self.P[mover], self.P[other]
                    side = np.sign(O['w'] - M['w'])
                    k = 10   # 1 s
                    # a move must be toward the other car both ACROSS THE TRACK (from the white line) and against the
                    # field's racing line: the line alone made Prijo 'move' 3.5 m while he held the edge (#1129-AUT-18),
                    # the track alone would flag every normal track-out on a corner exit
                    mv = np.zeros(len(ts)); mv[k:] = np.minimum((M['w'][k:] - M['w'][:-k]) * side[k:],
                                                                (M['d'][k:] - M['d'][:-k]) * side[k:])   # toward the other car
                    omv = np.zeros(len(ts)); omv[k:] = (O['w'][k:] - O['w'][:-k]) * side[k:]   # other moving away (+)
                    # the gap closing in 1 s (the same in either frame)
                    close = np.zeros(len(ts)); close[k:] = -((O['w'][k:] - M['w'][k:]) - (O['w'][:-k] - M['w'][:-k])) * side[k:]
                    # the move must be a lunge: >=1.8 m toward the other car in 1 s, and the gap closing >=1.2 m
                    cand = along & (mv >= 1.8) & (close >= 1.2) & (np.abs(M['slip']) < 12)
                    for g0, g1 in groups(ts, cand, 1.0):
                        q = g1; t = ts[q]
                        if self.touched(a, b, t - 2.0, t + 2.0): continue
                        w = [x for x in range(max(0, g0 - 5), min(len(ts), g1 + 12)) if abs(dS[x]) < 7]
                        if not w: continue
                        gaps = [self.gapbox(mover, other, x) for x in w]
                        qc = w[int(np.argmin(gaps))]; mingap = min(gaps)     # the closest moment
                        rc = self.reaction(other, g0, g1 + 20)
                        if not (self.forced(rc) or mingap < 0.4): continue
                        if mingap > 1.5: continue
                        jump = float(M['alat'][max(0, g0 - k):g1 + 1].max())
                        if jump > 6.5:
                            self.dropped.append(dict(kind='near_miss', cars=[self.nm(mover), self.nm(other)], t=round(float(ts[qc]), 1),
                                                     why=f'lag jump: {jump:.1f} g sideways'))
                            continue
                        self.add('near_miss', [mover, other], ts[g0], t, at=ts[qc], moved_toward_m=round(float(mv[g0:g1 + 1].max()), 1),
                                 other_moved_away_m=round(float(omv[g0:g1 + 1].max()), 1), min_gap_m=round(float(mingap), 2),
                                 overlap_m=round(float(5.1 - abs(dS[qc])), 1), other_reaction=rc,
                                 speed=int(M['v'][qc]), max_sideways_g=round(jump, 1))

    # ---------- driving in front of a close car ----------
    def front_games(self):
        R, ts = self.R, self.ts
        for f in self.cars:
            F = self.P[f]
            ownB = R.own[f]['B'] if f in R.own else R.R[:, 5]
            ownV = R.own[f]['V'] if f in R.own else R.R[:, 2]
            jf = F['j']; fieldB = R.R[jf, 5]; fieldT = R.R[jf, 4]
            straight = (np.abs(R.curv[jf]) < 0.004) & (fieldB < 0.05) & (R.R[(jf + 15) % R.nb, 5] < 0.1)
            for b in self.cars:
                if b == f: continue
                B = self.P[b]; ok = F['ok'] & B['ok'] & (ts > 40)
                gap = F['S'] - B['S']
                close = ok & (gap > 3) & (gap < 25) & (np.abs(F['d'] - B['d']) < 2.5)
                if not close.any(): continue
                bt = close & straight & (ownB[jf] < 0.05) & (F['brk'] > 0.4) & (np.abs(F['slip']) < 10)
                for g0, g1 in groups(ts, bt):
                    if ts[g1] - ts[g0] < 0.2: continue
                    self.add('brakecheck', [f, b], ts[g0], ts[g1], gap_m=round(float(gap[g0]), 1),
                             brake=round(float(F['brk'][g0:g1 + 1].max()), 2), speed=int(F['v'][g0]),
                             behind_reaction=self.reaction(b, g0, g1 + 15))
                lift = close & straight & (fieldT > 0.95) & (F['thr'] < 0.3) & (F['brk'] < 0.1) & (F['v'] < ownV[jf] - 15) & (np.abs(F['slip']) < 10)
                for g0, g1 in groups(ts, lift):
                    if ts[g1] - ts[g0] < 0.4: continue
                    self.add('lift', [f, b], ts[g0], ts[g1], gap_m=round(float(gap[g0]), 1), speed=int(F['v'][g0]),
                             own_speed_here=int(ownV[jf[g0]]), behind_reaction=self.reaction(b, g0, g1 + 15))
                cs = close & straight & (gap < 15)
                for g0, g1 in groups(ts, cs, 0.3):
                    if ts[g1] - ts[g0] < 1.5: continue
                    seg = F['d'][g0:g1 + 1]; tt = ts[g0:g1 + 1]
                    ext = [seg[0]]; dirs = []
                    for v in seg[1:]:
                        if not dirs:
                            if abs(v - ext[-1]) >= 1.5: dirs.append(np.sign(v - ext[-1])); ext.append(v)
                        elif (v - ext[-1]) * dirs[-1] > 0: ext[-1] = v
                        elif abs(v - ext[-1]) >= 1.5: dirs.append(-dirs[-1]); ext.append(v)
                    if len(dirs) >= 3 and tt[-1] - tt[0] < 8:
                        self.add('weave', [f, b], tt[0], tt[-1], moves=len(dirs), gap_m=round(float(gap[g0:g1 + 1].min()), 1),
                                 swing_m=[round(float(abs(ext[i + 1] - ext[i])), 1) for i in range(len(ext) - 1)])

    # ---------- rejoins ----------
    def rejoins(self):
        ts = self.ts
        for c in self.cars:
            P = self.P[c]
            off = P['live'] & (P['pit'] < 0.5) & ((P['offw'] >= 3) | (P['beyond'] > 2.0))
            for g0, g1 in groups(ts, off, 0.6):
                if ts[g1] - ts[g0] < 0.5 or g1 + 2 >= len(ts): continue
                qr = g1 + 1   # back on track
                for o in self.cars:
                    if o == c: continue
                    O = self.P[o]
                    if not O['ok'][qr]: continue
                    lag = P['S'][qr] - O['S'][qr]           # + = other car behind
                    if not (0 < lag < 60) or O['v'][qr] - P['v'][qr] < 15: continue
                    w = range(qr, min(len(ts), qr + 30))
                    near = [x for x in w if abs(P['S'][x] - O['S'][x]) < 12]
                    gl = [self.gapbox(c, o, x) for x in near]
                    mingap = min(gl) if gl else 9
                    qc = near[int(np.argmin(gl))] if gl else qr
                    rc = self.reaction(o, qr, qr + 30)
                    hit = self.touched(c, o, ts[qr] - 0.5, ts[qr] + 3.5)
                    if hit: continue          # the contact is its own candidate; the steward sees the rejoin in its facts
                    if mingap < 0.6 or self.forced(rc):
                        self.add('unsafe_rejoin', [c, o], ts[g0], ts[qr], at=ts[qc], off_s=round(float(ts[g1] - ts[g0]), 1),
                                 rejoin_speed=int(P['v'][qr]), other_speed=int(O['v'][qr]), other_behind_m=round(float(lag)),
                                 min_gap_m=round(float(mingap), 2), contact=hit, other_reaction=rc)

    # ---------- corner cuts ----------
    def corner_cuts(self):
        """GreMi 30 Nov: the game already punishes cuts (warnings, 3 = track-limits penalty), so no extra penalty
        for normal cuts. Only cuts that gain more than 1 s go to the steward, who asks: done on purpose to get ahead?"""
        R, ts = self.R, self.ts
        for c in self.cars:
            if c not in R.own: continue
            P = self.P[c]; T = R.own[c]['T']
            cut = P['ok'] & ((P['beyond'] > 1.2) | (P['offw'] >= 3)) & (np.abs(np.convolve(R.curv, np.ones(9) / 9, 'same')[P['j']]) > 0.004)
            for g0, g1 in groups(ts, cut, 1.0):
                if ts[g1] - ts[g0] < 0.2: continue
                Sa, Sb = P['S'][g0] - 150, P['S'][g1] + 150
                qa, qb = np.searchsorted(P['S'], Sa), np.searchsorted(P['S'], Sb)
                if qa <= 0 or qa >= len(ts) or qb >= len(ts) or P['S'][qb] < Sb - 20: continue
                ja = int((Sa % R.L) // scene.BIN) % R.nb; jb = int((Sb % R.L) // scene.BIN) % R.nb
                own = T[jb] - T[ja] if jb >= ja else T[jb] + (T[-1] - T[ja]) + (T[-1] - T[-2])
                gain = own - (ts[qb] - ts[qa])
                if not (gain >= 1.0 and 0 < own < 30): continue
                game = [e for e in self.pena if e['car'] == c and ts[g0] - 3 <= e['t'] <= ts[g1] + 8 and e['infringement'] in CUT_INF]
                passed = [self.nm(o) for o in self.cars if o != c and self.P[o]['ok'][qa] and self.P[o]['ok'][qb] and
                          self.P[o]['S'][qa] > P['S'][qa] and self.P[o]['S'][qb] < P['S'][qb]]
                self.add('corner_cut', [c], ts[g0], ts[g1], beyond_line_m=round(float(P['beyond'][g0:g1 + 1].max()), 1),
                         gained_s=round(float(gain), 2), wheels_on_grass=int(P['offw'][g0:g1 + 1].max()), cars_passed=passed,
                         game=[f"{PEN.get(e['penalty'], e['penalty'])}: {CUT_INF[e['infringement']]}" for e in game])

    # ---------- wrong way / slow ----------
    def wrong_way(self):
        ts = self.ts
        for c in self.cars:
            P = self.P[c]
            ww = P['live'] & (np.abs(P['head']) > 120) & (P['v'] > 20) & (P['pit'] < 0.5)
            for g0, g1 in groups(ts, ww, 1.0):
                if ts[g1] - ts[g0] < 1.0: continue
                near = [self.nm(o) for o in self.cars if o != c and self.P[o]['ok'][g0:g1 + 1].any() and
                        (np.hypot(self.P[o]['x'][g0:g1 + 1] - P['x'][g0:g1 + 1], self.P[o]['z'][g0:g1 + 1] - P['z'][g0:g1 + 1]) < 30).any()]
                self.add('wrong_way', [c], ts[g0], ts[g1], seconds=round(float(ts[g1] - ts[g0]), 1), max_speed=int(P['v'][g0:g1 + 1].max()), cars_close=near)
        for e in self.pena:
            if e['car'] not in self.R.cars: continue
            if e['infringement'] == 1:
                self.add('wrong_way', [e['car']], e['t'], e['t'], source='game', game_penalty=PEN.get(e['penalty'], e['penalty']))
            elif e['infringement'] == 0:
                self.add('slow_block', [e['car']], e['t'], e['t'], source='game', game_penalty=PEN.get(e['penalty'], e['penalty']))

    def run(self):
        for f in (self.contacts, self.near_misses, self.front_games, self.rejoins, self.corner_cuts, self.wrong_way):
            f()
        # same id twice (e.g. game and telemetry wrong way in the same second): keep the first
        seen = set(); out = []
        for e in sorted(self.out, key=lambda e: e['t']):
            if e['id'] in seen: continue
            seen.add(e['id']); out.append(e)
        self.out = out
        return dict(recording=self.rec, track=self.R.track, scanned_until=round(float(self.t_end), 1),
                    dropped=getattr(self, 'dropped', []),
                    field_line_cover=round(self.R.ref_cover, 3),
                    laps_total=self.R.m['info'].get('total_laps'), candidates=out,
                    game_contacts=len(self.coll), game_penalties=[dict(e, car_name=self.nm(e['car'])) for e in self.pena if e['car'] in self.R.cars])


if __name__ == '__main__':
    rec = sys.argv[1]
    upto = float(sys.argv[sys.argv.index('--upto') + 1]) if '--upto' in sys.argv else None
    res = Scan(rec, upto).run()
    os.makedirs(os.path.join(scene.W, 'scan'), exist_ok=True)
    json.dump(res, open(os.path.join(scene.W, 'scan', rec + '.json'), 'w'), indent=1, default=float)
    print(res['track'], 'until', res['scanned_until'], dict(collections.Counter(e['kind'] for e in res['candidates'])))
