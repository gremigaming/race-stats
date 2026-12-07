#!/usr/bin/env python3
"""Driver inputs around a touch (GreMi, 7 Dec 2026): "look at the full picture of the inputs, not one number".

1204-BRA2-28 was judged wrong: the steward had one averaged steering number per touch and missed #9 steering
0 -> 31 % right into #6 in the last 0.2 s before the line. So every touch now gets the whole input story of
both cars, 4 s before to 1 s after, at 10 Hz, next to the same driver's inputs at the same spot on his other
laps, plus a picture of it (SVG) for the steward and the staff page.

    python3 scripts/ai_steward/inputs.py <recording.gmtel.gz> <t> <car a> <car b> [out.svg]

`story(R, a, b, t)` is what the steward reads (incident.py / live facts): per car a 10 Hz table
(steer toward the other car, brake, throttle, speed, sideways speed toward the other car) and the
derived flags below. Steering sign: + = right. "toward" = steering/moving toward the other car.
"""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'telemetry'))

BEFORE, AFTER, HZ = 4.0, 1.0, 10
SUDDEN = 0.10      # steering jump toward the other car (fraction of full lock) within 0.3 s ...
FAST = 150         # ... at this speed (km/h) or more = "sudden steer"
COLS = ('steer', 'brake', 'throttle', 'speed', 'x', 'z', 'fx', 'fz', 'rx', 'rz', 'lap', 'lap_distance')


class Rec:
    """Per-car arrays (t + COLS) from a .gmtel.gz recording, merged packet rows, sorted by time."""
    def __init__(self, path):
        import gmtel
        s = gmtel.Session(path)
        self.collisions = s.collisions
        last, rows = {}, {}
        for t in sorted(s.field):
            for c, r in s.field[t].items():
                lc = last.setdefault(c, {})
                lc.update(r)
                if 'x' in r and all(k in lc for k in ('steer', 'speed', 'fx', 'rx')):
                    rows.setdefault(c, []).append([t] + [float(lc.get(k, np.nan)) for k in COLS])
        self.cars = {c: np.array(v) for c, v in rows.items()}

    @classmethod
    def from_scene(cls, R):
        """Same arrays from the steward's cached race (scene.race(rec)), so facts.py needs no second read."""
        import scene
        self = cls.__new__(cls)
        self.collisions = R.m['coll']
        idx = [0] + [scene.I[k] for k in COLS]
        self.cars = {}
        for c, a in R.raw.items():
            A = a[:, idx]; A = A[np.isfinite(A[:, 1 + COLS.index('steer')])]
            if len(A) > 50:
                self.cars[int(c)] = A[np.argsort(A[:, 0])]
        return self

    def at(self, c, ts, k):
        A = self.cars[c]; return np.interp(ts, A[:, 0], A[:, 1 + COLS.index(k)])


def _side(R, a, b, ts):
    """+1 where b is to a's right, -1 to its left (a's own right vector), and the sideways gap (m)."""
    dx = R.at(b, ts, 'x') - R.at(a, ts, 'x'); dz = R.at(b, ts, 'z') - R.at(a, ts, 'z')
    rx, rz = R.at(a, ts, 'rx'), R.at(a, ts, 'rz'); m = np.hypot(rx, rz)
    lat = (dx * rx + dz * rz) / m
    fx, fz = R.at(a, ts, 'fx'), R.at(a, ts, 'fz')
    lon = (dx * fx + dz * fz) / np.hypot(fx, fz)                 # + = b is ahead of a (m)
    return np.sign(lat) + (lat == 0), np.abs(lat), lon


def own_laps(R, c, ts, k):
    """The same driver's value of k at the same lap distance on his other laps (median, 25-75 % band)."""
    A = R.cars[c]; ld = A[:, 1 + COLS.index('lap_distance')]; lap = A[:, 1 + COLS.index('lap')]
    here_lap = R.at(c, ts[len(ts) // 2], 'lap'); here_d = R.at(c, ts, 'lap_distance')
    vals = []
    for L in sorted(set(lap[np.isfinite(lap)].astype(int))):
        if abs(L - here_lap) < 0.5 or L < 2:
            continue
        m = (lap == L) & np.isfinite(ld)
        if m.sum() < 50:
            continue
        o = np.argsort(ld[m]); x = ld[m][o]; y = A[m, 1 + COLS.index(k)][o]
        if here_d.min() < x[0] or here_d.max() > x[-1]:
            continue
        vals.append(np.interp(here_d, x, y))
    if not vals:
        return None
    V = np.array(vals)
    return np.median(V, 0), np.percentile(V, 25, 0), np.percentile(V, 75, 0), len(vals)


def story(R, a, b, t):
    ts = np.round(np.arange(t - BEFORE, t + AFTER + 1e-6, 1 / HZ), 2)
    out = {'t': float(t), 'ts': ts.tolist(), 'cars': {}}
    for me, other in ((a, b), (b, a)):
        sgn, gapm, lon = _side(R, me, other, ts)
        steer = R.at(me, ts, 'steer'); tow = steer * sgn
        # sideways movement toward the other car on the pair's common direction of travel (not the car's own
        # heading, which only shows a slide): lateral position of me on the mean right vector of both cars
        rx = R.at(me, ts, 'rx') + R.at(other, ts, 'rx'); rz = R.at(me, ts, 'rz') + R.at(other, ts, 'rz'); m = np.hypot(rx, rz)
        rx, rz = rx / m, rz / m
        dx = R.at(other, ts, 'x') - R.at(me, ts, 'x'); dz = R.at(other, ts, 'z') - R.at(me, ts, 'z')
        tw = np.sign(dx * rx + dz * rz); tw[tw == 0] = 1
        vx = np.gradient(R.at(me, ts, 'x'), ts); vz = np.gradient(R.at(me, ts, 'z'), ts)
        latv = (vx * rx + vz * rz) * tw                               # sideways speed toward the other car (m/s)
        kk = (ts >= t - 1.0) & (ts <= t - 0.05)
        moved = float(np.sum(latv[kk]) / HZ)                          # metres moved toward the other car in the last 1 s
        spd = R.at(me, ts, 'speed'); brk = R.at(me, ts, 'brake'); thr = R.at(me, ts, 'throttle')
        own_s = own_laps(R, me, ts, 'steer'); own_b = own_laps(R, me, ts, 'brake')
        k = ts <= t + 0.05; kl = (ts >= t - 1.0) & k
        # sudden steer: the biggest rise of steering toward the other car within 0.3 s, last second before the touch
        jump, jt = 0.0, None
        for i in np.where(kl)[0]:
            j0 = max(0, i - 3); d = tow[i] - tow[j0:i + 1].min()
            if d > jump and spd[i] >= FAST:
                jump, jt = float(d), float(ts[i])
        dev = None
        if own_s:
            dev = float(np.max((steer[kl] - own_s[0][kl]) * sgn[kl]))      # steering toward vs his own laps here
        bdev = float(np.max(brk[kl] - own_b[0][kl])) if own_b else None   # brake above his own laps (brake check?)
        out['cars'][int(me)] = dict(
            table=[[round(float(x), 2) for x in r] for r in zip(ts, tow, brk, thr, spd, latv, gapm, lon)],
            table_cols=['t', 'steer_toward', 'brake', 'throttle', 'speed', 'side_speed_toward_ms', 'side_gap_m', 'other_ahead_m'],
            own=dict(steer=own_s[0].round(3).tolist() if own_s else None, brake=own_b[0].round(3).tolist() if own_b else None,
                     laps=own_s[3] if own_s else 0),
            steer_toward_max=round(float(tow[kl].max()), 2), sudden_steer=round(jump, 2), sudden_at=jt,
            sudden=bool(jump >= SUDDEN), steer_vs_own=round(dev, 2) if dev is not None else None,
            brake_vs_own=round(bdev, 2) if bdev is not None else None,
            side_speed_toward_max=round(float(latv[kl & (ts <= t - 0.05)].max()), 1), moved_toward_1s=round(moved, 2),
            sgn=sgn.tolist(), steer=steer.round(3).tolist(), brake=brk.round(3).tolist(), throttle=thr.round(3).tolist(),
            speed=spd.round(1).tolist(), gap=gapm.round(2).tolist(), other_ahead=lon.round(2).tolist(),
            own_brake_curve=own_b[0].round(3).tolist() if own_b else None)
    return out


def for_facts(st, names=None):
    """What goes into the steward's fact sheet per touch: the flags plus the full 10 Hz input table of both cars
    (GreMi 7 Dec: always read the whole input story, never one number)."""
    out = {'note': ('10 Hz, 4 s before to 1 s after the touch (t = session time). steer_toward = steering toward the '
                    'other car (fraction of full lock, + = toward); own_* = the same driver at the same spot on his other '
                    'laps (median); side_gap_m = sideways gap, other_ahead_m = + other car ahead. sudden_steer_toward also fires on a '
                    'normal turn-in: it only counts when the driver steers toward the other car MORE than on his own laps '
                    '(steer_toward vs own_steer_toward). Read this before judging.')}
    for c, d in st['cars'].items():
        own_s = d['own']['steer']; own_b = d['own']['brake']
        rows = []
        for i, r in enumerate(d['table']):
            ost = round(own_s[i] * d['sgn'][i], 2) if own_s else None
            ob = round(own_b[i], 2) if own_b else None
            rows.append([r[0], r[1], ost, r[2], ob, r[3], round(r[4]), r[6], r[7]])
        out[(names or {}).get(c, f'car {c}')] = dict(
            car=c, sudden_steer_toward=d['sudden'], sudden_steer_size=d['sudden_steer'], sudden_at=d['sudden_at'],
            steer_toward_max_last_1s=d['steer_toward_max'], steer_toward_vs_own_laps=d['steer_vs_own'],
            brake_vs_own_laps=d['brake_vs_own'], own_laps_compared=d['own']['laps'], moved_toward_last_1s_m=d['moved_toward_1s'],
            cols=['t', 'steer_toward', 'own_steer_toward', 'brake', 'own_brake', 'throttle', 'speed', 'side_gap_m', 'other_ahead_m'],
            table=rows)
    return out


def svg(st, names, title, marks=()):
    """The picture: steering (toward the other car), brake, throttle, speed, side gap; own-lap median dotted."""
    ts = np.array(st['ts']); T0, T1 = ts[0], ts[-1]
    W, L, R_, PH, G, TOP = 1000, 80, 20, 100, 30, 64
    cols = ['#e4572e', '#2e86de']
    cars = list(st['cars'])
    X = lambda t: L + (t - T0) / (T1 - T0) * (W - L - R_)
    P = [('Steering toward the other car', 'tow', -0.5, 0.5, '%'), ('Brake', 'brake', 0, 1, '%'),
         ('Throttle', 'throttle', 0, 1, '%'), ('Speed km/h', 'speed', 0, 350, ''), ('Side gap (m)', 'gap', 0, 6, '')]
    H = TOP + len(P) * (PH + G) + 30
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Arial" font-size="12">'
         f'<rect width="100%" height="100%" fill="#fff"/><text x="{L}" y="22" font-size="15" font-weight="bold">{title}</text>'
         f'<text x="{L}" y="42">' + '   '.join(f'<tspan fill="{cols[i]}" font-weight="bold">━ {names.get(c, c)}</tspan>' for i, c in enumerate(cars))
         + '   dotted = his own other laps here · dashed = touch</text>']
    for n, (lab, key, lo, hi, u) in enumerate(P):
        y0 = TOP + n * (PH + G) + 14
        Y = lambda v: y0 + PH - (min(hi, max(lo, v)) - lo) / (hi - lo) * PH
        o.append(f'<text x="{L}" y="{y0 - 4}" font-weight="bold">{lab}</text><rect x="{L}" y="{y0}" width="{W - L - R_}" height="{PH}" fill="#f6f6f6" stroke="#ccc"/>')
        for v in (lo, (lo + hi) / 2, hi):
            o.append(f'<line x1="{L}" x2="{W - R_}" y1="{Y(v):.1f}" y2="{Y(v):.1f}" stroke="#ddd"/><text x="{L - 5}" y="{Y(v) + 4:.1f}" text-anchor="end" fill="#666">{(f"{v * 100:.0f}%" if u else f"{v:g}")}</text>')
        for tt in [st['t'], *marks]:
            if T0 <= tt <= T1:
                o.append(f'<line x1="{X(tt):.1f}" x2="{X(tt):.1f}" y1="{y0}" y2="{y0 + PH}" stroke="#222" stroke-dasharray="4 3"/>')
        for i, c in enumerate(cars):
            d = st['cars'][c]
            if key == 'tow':
                ys = np.array(d['steer']) * np.array(d['sgn']); own = d['own']['steer']
                own = (np.array(own) * np.array(d['sgn'])) if own else None
            elif key == 'gap':
                if i: continue
                ys, own = np.array(d['gap']), None
            else:
                ys = np.array(d[key]); own = np.array(d['own'][key]) if key == 'brake' and d['own']['brake'] else None
            if own is not None:
                o.append(f'<polyline points="{" ".join(f"{X(t):.1f},{Y(v):.1f}" for t, v in zip(ts, own))}" fill="none" stroke="{cols[i]}" stroke-width="1.5" stroke-dasharray="2 3" opacity=".8"/>')
            o.append(f'<polyline points="{" ".join(f"{X(t):.1f},{Y(v):.1f}" for t, v in zip(ts, ys))}" fill="none" stroke="{cols[i] if key != "gap" else "#555"}" stroke-width="2"/>')
    for rel in np.arange(math.ceil(T0 - st['t'] - 1e-6), T1 - st['t'] + 0.01, 1):
        o.append(f'<text x="{X(st["t"] + rel):.1f}" y="{H - 8}" text-anchor="middle" fill="#666">{rel:+.0f} s</text>')
    return '\n'.join(o) + '</svg>'


if __name__ == '__main__':
    p, t, a, b = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
    st = story(Rec(p), a, b, t)
    if len(sys.argv) > 5:
        open(sys.argv[5], 'w').write(svg(st, {}, os.path.basename(p)))
    print(json.dumps({c: {k: v for k, v in d.items() if k in ('steer_toward_max', 'sudden_steer', 'sudden_at', 'sudden', 'steer_vs_own', 'brake_vs_own', 'side_speed_toward_max')} for c, d in st['cars'].items()}, indent=1))
