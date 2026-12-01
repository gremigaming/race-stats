"""Repeat-habit multiplier for the safety rating (GreMi, 1 Dec 2026).

An at-fault incident that one of the driver's top driving tips already warned about costs extra:

- The tip must be one of the first three shown open on the driver's SR page (scripts/driving_tips.py,
  the same tips as src/league/tips.ts), and it must have been on the page for at least `habit_hours`
  (24) before the race. "Less aggressive" (A1) and "Your incidents are often big ones" (A2) cover every
  incident, the dirty streak already does that, so they don't count; neither do tips without incidents.
- The count is the number of the driver's last `habit_races` (40) counted races, this one included, in
  which the habit happened. `habit_step1` (3) to `habit_step2` - 1 races: x`habit_x1` (1.25);
  `habit_step2` (6) or more: x`habit_x2` (1.5). One incident matching two tips takes the higher one.
- It stacks with the SR tier and the dirty streak, no cap (GreMi: "that is the risk").
- Habit fixed: a habit that got the multiplier, then `habit_fixed_races` (10) races in a row without it,
  over at least `habit_fixed_streams` (2) streams and without a dirty race in between: every habit
  extra of that habit in the races that still count is refunded, the driver gets +`habit_fixed_bonus`
  (2) SR once, and the habit's count starts again from zero. Max one per stream.
- The incident viewer keeps the base penalty; only the SR page shows the extra. Kick alerts use the
  base points.

plan(data, settings, when, laps, perf, dirty) -> {"items": {item id: [habit, races, tip id, tip title]},
"fixed": [[name, league race, habit, tip id, tip title]]}: worked out from the race data alone (no SR
values), published as safety.json "habitPlan"; sr_v24.simulate_window (habit_inputs) applies it.
"""
import collections
import datetime
import re

import driving_tips as T

SINCE = datetime.datetime(2026, 11, 30, 11, 0)   # driving tips went live (30 Nov 2026, ~11:00 local time)
GENERAL = {"A1", "A2"}


def tip_key(t):
    """The habit a tip warns about, as a key incidents are matched on (None: not a single habit)."""
    if t["id"] in GENERAL: return None
    tag = {"B1": "rearBrake", "B2": "lap1Brake", "B3": "rear", "B4": "rear", "B5": "towRear", "B6": "brakeCheck",
           "B7": "slow", "B8": "wet", "S1": "sideStraight", "S2": "sideCorner", "S3": "exit", "S4": "sideBraking",
           "S5": "side", "S6": "defend", "S7": "cutBack", "O1": "notAlong", "O2": "dive", "O3": "backOut",
           "O4": "attack", "L1": "lap1", "L2": "lap1Side", "C1": "control", "C2": "control", "C3": "rejoin",
           "A4": "retaliation"}.get(t["id"])
    if tag: return "tag:" + tag
    if t["id"] == "A3": return "again"
    if t["id"] == "A5": return "rival:" + T.driver_key(t["rival"])
    if t["id"] == "A6": return "corner:" + "|".join(t["chips"])
    if t["id"] == "C5": return "cut"
    if t["id"] == "C6": return "back"
    return None


def keys_of(it, earlier):
    """Every habit this penalty item belongs to. earlier: cars already touched (at fault) in this race."""
    ks = set()
    if it["cat"] == "penalty":
        if re.search(r"corner cutting", it["text"], re.I): ks.add("cut")
        if re.search(r"overtake", it["text"], re.I): ks.add("back")
        return ks
    if it["cat"] not in ("contact", "staff") or not it["pts"] < 0: return ks
    sev = T.sev_of(it["text"])
    if sev is not None and sev <= 1: return ks
    ks.update("tag:" + t for t in T.tags_of(it.get("type") or "", it["text"], it.get("lap")))
    if re.search(r"rain|storm|wet", it.get("weather") or "", re.I): ks.add("tag:wet")
    where, vs = T.split_item(it["text"])
    for v in vs:
        k = T.driver_key(v)
        ks.add("rival:" + k)
        if k in earlier: ks.add("again")
    if where: ks.add(f"corner:{T.track_of(it.get('_file', ''))}|{where}")
    return ks


def _with_weights(drivers, upto, step, weights):
    """The drivers as the SR page saw them after stream `upto`: later sessions dropped, window weights redone."""
    out = []
    for d in drivers:
        ss = [dict(s) for s in d["sessions"] if s["stream"] <= upto]
        races = [s for s in ss if s["race"]]
        L = len(races)
        for j, s in enumerate(races):
            st = (L - 1 - j) // step
            s["weight"] = weights[st] if st < len(weights) else 0.0
        pend = []
        for s in ss:
            if not s["race"]: pend.append(s); continue
            for q in pend: q["weight"] = s["weight"]
            pend = []
        for q in pend: q["weight"] = 1.0
        out.append(dict(d, sessions=ss))
    return out


def snapshots(data, settings, laps, perf):
    """Per stream: {driver: [the first three tips on the page after that stream's build]}."""
    pmap = {T.driver_key(p["name"]): p for p in (perf or {}).get("drivers", [])}
    snaps = []
    for c in range(len(data["streams"])):
        ds = _with_weights(data["drivers"], c, settings["window_step"], settings["window_weights"])
        rates = T.league_rates(ds)
        snaps.append({d["name"]: T.driver_tips(d, rates, pmap.get(T.driver_key(d["name"])), perf, laps)[:3]
                      for d in ds if d["sessions"]})
    return snaps


def plan(data, settings, when, laps=None, perf=None, dirty=frozenset()):
    """when(file) -> datetime of a session file (race-file time). dirty: {(name, k)} races that were dirty."""
    S = settings
    league = [f for st in data["streams"] for f in st["files"] if f.startswith("Race_")]
    kof = {f: k for k, f in enumerate(league)}
    snaps = snapshots(data, S, laps or {}, perf)
    # a stream's tips are on the page from its build on (shortly after its last race), never before SINCE
    since = datetime.datetime.min if S.get("habit_past") else SINCE
    shown_at = [max(since, max(when(f) for f in st["files"]) + datetime.timedelta(minutes=30)) for st in data["streams"]]
    hours = datetime.timedelta(hours=S["habit_hours"])

    def visible(race_time):
        ok = [c for c in range(len(snaps)) if race_time - shown_at[c] >= hours]
        return snaps[max(ok)] if ok else {}

    items, fixed = {}, []
    for d in data["drivers"]:
        n = d["name"]
        races = []   # (file, stream, items in race order) - qualifying joins the next race
        pend = []
        for s in d["sessions"]:
            its = [dict(i, _file=s["file"]) for i in s["items"] if i["pts"] < 0]
            if not s["race"]: pend += [(0, i) for i in its]; continue
            its = pend + [(1, i) for i in its]; pend = []
            its.sort(key=lambda r: (r[0], r[1].get("lap") if isinstance(r[1].get("lap"), int) else 999, (r[1].get("inc") or {}).get("t") or 0))
            if s["file"] in kof: races.append((s["file"], s["stream"], [i for _, i in its]))
        hits = []
        start = collections.defaultdict(int)
        armed, dry, drys, watched, fixed_in = set(), collections.defaultdict(int), collections.defaultdict(set), {}, set()
        for i, (file, stream, its) in enumerate(races):
            vis = {}
            for t in visible(when(file)).get(n, []):
                k = tip_key(t)
                if k: vis[k] = t; watched.setdefault(k, t)
            earlier, hit = set(), set()
            for it in its:
                ks = keys_of(it, earlier); hit |= ks
                best = None   # the visible tip with the most races of this habit
                for k in sorted(ks & set(vis)):
                    lo = max(i - int(S["habit_races"]) + 1, start[k])
                    cnt = sum(1 for j in range(lo, i) if k in hits[j]) + 1
                    if best is None or cnt > best[1]: best = (k, cnt, vis[k]["id"], vis[k]["title"])
                if best and it.get("id"):
                    items[it["id"]] = list(best)
                    if best[1] >= S["habit_step1"]: armed.add(best[0])
                if it["cat"] in ("contact", "staff") and (T.sev_of(it["text"]) or 0) >= 2:
                    earlier |= {T.driver_key(v) for v in T.split_item(it["text"])[1]}
            hits.append(hit)
            for k in sorted(armed):
                if k in hit or (n, kof[file]) in dirty:
                    dry[k] = 0; drys[k] = set(); continue
                dry[k] += 1; drys[k].add(stream)
                if k.startswith(("rival:", "corner:")): continue   # those go away by themselves
                if (dry[k] >= S["habit_fixed_races"] and len(drys[k]) >= S["habit_fixed_streams"]
                        and stream not in fixed_in):
                    t = watched[k]
                    fixed.append([n, kof[file], k, t["id"], t["title"]]); fixed_in.add(stream)
                    armed.discard(k); start[k] = i + 1; dry[k] = 0; drys[k] = set()
    return dict(items=items, fixed=fixed)
