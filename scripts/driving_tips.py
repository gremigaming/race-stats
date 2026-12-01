"""Driving tips, worked out at build time: a Python copy of src/league/tips.ts (driverTips, leagueRates).

The SR page works the tips out in the browser; the repeat-habit multiplier (scripts/sr_habit.py, GreMi
1 Dec 2026) needs the same tips while the SR is built, so this file follows tips.ts rule for rule: the
same tags, the same tip catalogue, the same order and the same "shown" list. Only what decides which
tips a driver sees (id, title, chips, events, cost, count) is kept; the texts stay in tips.ts.
Change both files together.
"""
import re

MIN_RACES = 5
RATE_X = 1.5
RECENT_RACES = 10

RULE = re.compile(r"to blame \((R\d+|V\d+)\)")


def display_name(name):
    return re.sub(r"[\s ]+", " ", name).strip()


def driver_key(name):
    return display_name(name).lower()


def sev_of(text):
    m = re.search(r"severity (\d+)/10", text)
    return int(m.group(1)) if m else None


def split_item(text):
    """"Turn 3, with Bob, Ann: severity ..." -> where, other drivers."""
    m = re.match(r"^(.*?), with (.*?): ", text, re.S)
    if not m:
        return "", []
    return m.group(1), [v for v in re.split(r", (?=\S)", m.group(2)) if v]


def track_of(file):
    base = file.split("/")[-1]
    base = re.sub(r"_Just_in_case", "", base)
    base = re.sub(r"_\d{4}_\d{2}_\d{2}_.*$", "", base)
    return re.sub(r"^(One_Shot_)?Qualifying_|^Race_", "", base).replace("_", " ")


def tags_of(type_, text, lap):
    t = f"{type_} | {text}".lower()
    m = RULE.search(text)
    rule = m.group(1) if m else ""
    tags = set()
    has = lambda rx: re.search(rx, t) is not None
    rear = (rule in ("R3", "R10") or (rule == "V16" and "% later" in t) or
            has(r"rear-end|rear end|ran into the (back|rear)|into the car ahead|hit the car ahead|tap from behind|tapped the car ahead|braked too (late|softly)|late braking into|bump from behind|clipped the car ahead|rear-ended|into a slow car|hit a slow car|too fast into|closed into the car ahead"))
    straight = has(r"straight|slipstream|\btow\b")
    side = (rule in ("R2", "R8", "V17") or
            has(r"moved .{0,24}(across|toward|towards|into a car|into cars)|squeez|left no room|turned in (on|a little early on|too early)|cut across|cut off|pushed (a|the) car.{0,20}(off|wide)|pushed a car|drifted|wheelbang|ran wide (on the exit )?into|neither left room|both (drove|moving|squeezed)|three wide|into cars|slid off his line into|cut across"))
    braking = has(r"under braking|braking|braked")
    exit_ = has(r"exit")
    not_along = has(r"not alongside|barely alongside|without being alongside|not far enough alongside|never far enough|dive not alongside")
    dive = has(r"divebomb|lunge|\bdive\b|never braked")
    if rear: tags.add("rear")
    if rear and not straight: tags.add("rearBrake")
    if rear and straight: tags.add("towRear")
    if lap == 1 and (rear or braking): tags.add("lap1Brake")
    if has(r"brake[- ]?check|braked far earlier|braked too early in front|braked for no reason|brake-and-release|slowing ahead"): tags.add("brakeCheck")
    if has(r"slow car|sliding car|spinning car"): tags.add("slow")
    if side: tags.add("side")
    if side and straight: tags.add("sideStraight")
    if side and not exit_ and has(r"apex|turned in|turn-in|turn in|cut across|hairpin|corner|esses"): tags.add("sideCorner")
    if exit_ and (side or has(r"pushed|ran wide")): tags.add("exit")
    if side and braking: tags.add("sideBraking")
    if has(r"block|defensive|defending|swept|late move"): tags.add("defend")
    if has(r"cut off a car still|before clear|moved back to the racing line"): tags.add("cutBack")
    if not_along: tags.add("notAlong")
    if dive: tags.add("dive")
    if has(r"backed out|back out|stayed on the outside without"): tags.add("backOut")
    if not_along or dive or has(r"backed out|outbraking"): tags.add("attack")
    if lap == 1: tags.add("lap1")
    if lap == 1 and side: tags.add("lap1Side")
    if rule == "R4" or has(r"lost control|lost the car|slid (into|across|off)|sliding into|rejoined sliding|own mistake"): tags.add("control")
    if rule == "R5" or has(r"rejoin|came back onto the track"): tags.add("rejoin")
    if rule == "R9" or has(r"retaliat"): tags.add("retaliation")
    return tags


def collect(d):
    """The driver's counted races (oldest first) and their own-fault incidents (tips.ts collect)."""
    races, faults, contacts, penalties, retirements = [], [], [], [], []
    pending = []
    for s in d["sessions"]:
        if not s["race"]:
            pending.append(s); continue
        group = pending + [s]; pending = []
        if not (s.get("weight") or 0) > 0:
            continue
        ri = len(races); races.append(s)
        for q in group:
            for it in q["items"]:
                cost = max(0.0, -it["pts"]) * (q.get("weight") or s.get("weight") or 0)
                cat = it["cat"]
                if cat in ("contact", "staff"):
                    where, vs = split_item(it["text"])
                    fault = it["pts"] < 0
                    if vs: contacts.append(dict(vs=vs, fault=fault, race=ri))
                    if not fault: continue
                    sev = sev_of(it["text"])
                    if sev is not None and sev <= 1: continue
                    lap = it.get("lap")
                    cm = re.search(r"closing at (\d+) km/h", it["text"])
                    faults.append(dict(ev=dict(file=q["file"], track=track_of(q["file"]), lap=lap, where=where, vs=vs,
                                               type=it.get("type") or "", sev=sev, cost=cost, stream=q.get("stream"),
                                               race=ri, item=it),
                                       tags=tags_of(it.get("type") or "", it["text"], lap),
                                       closing=int(cm.group(1)) if cm else None,
                                       wet=re.search(r"rain|storm|wet", it.get("weather") or "", re.I) is not None))
                elif cat == "penalty":
                    penalties.append(dict(item=it, cost=cost, race=ri))
                elif cat == "retirement":
                    retirements.append(dict(item=it, cost=cost))
    return dict(races=races, faults=faults, contacts=contacts, penalties=penalties, retirements=retirements)


TAGS = ["rear", "rearBrake", "towRear", "lap1Brake", "brakeCheck", "slow", "side", "sideStraight", "sideCorner", "exit",
        "sideBraking", "defend", "cutBack", "notAlong", "dive", "backOut", "attack", "lap1", "lap1Side", "control",
        "rejoin", "retaliation", "wet", "all"]


def count_tag(c, tag):
    if tag == "all": return len(c["faults"])
    if tag == "wet": return sum(1 for f in c["faults"] if f["wet"])
    return sum(1 for f in c["faults"] if tag in f["tags"])


def league_rates(drivers):
    tot = {t: 0 for t in TAGS}; races = 0; per = []
    for d in drivers:
        c = collect(d)
        n = len(c["races"])
        if n < MIN_RACES: continue
        races += n
        for t in TAGS: tot[t] += count_tag(c, t)
        per.append(len(c["faults"]) / n)
    per.sort()
    return dict(rate={t: (tot[t] / races if races else 0.0) for t in TAGS}, median_all=per[len(per) // 2] if per else 0.0)


# (id, title, tag, minimum) - the incident tips of tips.ts DEFS, in catalogue order
DEFS = [
    ("B1", "Brake a bit earlier", "rearBrake", 3), ("B2", "Brake earlier on lap 1", "lap1Brake", 2),
    ("B5", "Out of the slipstream, move early", "towRear", 2), ("B6", "Brake at your normal point in front", "brakeCheck", 1),
    ("B7", "Look out for slow cars", "slow", 2), ("S1", "Leave room on the straight", "sideStraight", 2),
    ("S2", "Leave room in the corner", "sideCorner", 2), ("S3", "Leave room on the exit", "exit", 2),
    ("S4", "Hold your line under braking", "sideBraking", 2), ("S5", "Know where the other car is", "side", 4),
    ("S6", "One defensive move, made early", "defend", 2), ("S7", "Wait until you're clear before moving back", "cutBack", 2),
    ("O1", "Only go for it when you're alongside", "notAlong", 2), ("O2", "No divebombs", "dive", 2),
    ("O3", "Back out when the gap closes", "backOut", 2), ("L1", "Survive the first lap", "lap1", 3),
    ("L2", "Leave space in the lap-1 pack", "lap1Side", 2), ("C1", "Stay inside the car's limits in a battle", "control", 2),
    ("C3", "Rejoin safely", "rejoin", 1), ("A4", "No retaliation", "retaliation", 1),
]


def js_median(xs):
    s = sorted(xs)
    return s[len(s) // 2] if s else 0


def better_of(c, events, mn):
    n = len(c["races"])
    if n < RECENT_RACES + MIN_RACES: return False
    cut = n - RECENT_RACES
    old = sum(1 for e in events if e["race"] < cut)
    recent = len(events) - old
    if old < mn: return False
    return recent / RECENT_RACES <= (0.5 * old) / cut


def driver_tips(d, rates, perf=None, perf_data=None, race_laps=None):
    """The tips the SR page shows this driver, in order (tips.ts driverTips -> tips). Each tip:
    {id, title, chips, events, cost, count, better, top}."""
    race_laps = race_laps or {}
    c = collect(d)
    n = len(c["races"])
    if n < MIN_RACES: return []
    tips = []
    league_for = lambda tag: rates["rate"][tag] * n

    def chips_of(events, mx=2):
        by = {}
        for e in events:
            if not e["where"] or re.match(r"^lap \d+$", e["where"], re.I): continue
            k = f"{e['track']} · {e['where']}"
            by[k] = by.get(k, 0) + 1
        return [f"{k} ×{v}" for k, v in sorted([x for x in by.items() if x[1] >= 2], key=lambda x: -x[1])[:mx]]

    def base(id_, title, events, **extra):
        t = dict(id=id_, title=title, cost=sum(e["cost"] for e in events), count=len(events), chips=chips_of(events),
                 events=events, better=False, top=False)
        t.update(extra)
        return t

    for id_, title, tag, mn in DEFS:
        fs = [f for f in c["faults"] if tag in f["tags"]]
        events = [f["ev"] for f in fs]
        lg = league_for(tag)
        if len(events) < mn or len(events) < RATE_X * lg: continue
        tips.append(base(id_, title, events, better=better_of(c, events, mn)))
    if not any(t["id"] == "O2" for t in tips):
        big = [f["ev"] for f in c["faults"] if "dive" in f["tags"] and (f["ev"]["sev"] or 0) >= 5]
        if big: tips.append(base("O2", "No divebombs", big))
    # B4: closing speed in own rear-ends
    fs = [f for f in c["faults"] if "rear" in f["tags"] and f["closing"] is not None]
    if len(fs) >= 2 and js_median([f["closing"] for f in fs]) >= 30:
        tips.append(base("B4", "Watch your closing speed", [f["ev"] for f in fs]))
    # B3: late braker who rear-ends people
    rear_n = [f for f in c["faults"] if "rear" in f["tags"]]
    if perf and perf.get("brake") is not None and perf["brake"] <= -8 and len(rear_n) >= 2:
        tips.append(base("B3", "Expect the car ahead to brake earlier", [f["ev"] for f in rear_n]))
    # B8: wet races
    wet = [f for f in c["faults"] if f["wet"]]
    dry = len(c["faults"]) - len(wet)
    wet_races = len({f["ev"]["race"] for f in wet})
    if len(wet) >= 2 and len(wet) >= 2 * max(1, dry) * (wet_races / max(1, n)) and len(wet) >= RATE_X * league_for("wet"):
        tips.append(base("B8", "Brake earlier in the wet", [f["ev"] for f in wet]))
    # O4: lots of failing attacks
    if perf and (perf.get("att_n") or 0) >= 5 and (perf.get("att_won") or 0) < (perf.get("att_exp") or 0) - 1:
        ev = [f["ev"] for f in c["faults"] if "attack" in f["tags"]]
        if len(ev) >= 3: tips.append(base("O4", "Set the pass up over a lap", ev))
    field = (perf_data or {}).get("field") or {}
    # C2 / C4: telemetry
    if perf and perf.get("steer") is not None and field.get("steer_rev_km"):
        rel = perf["steer"] / field["steer_rev_km"] - 1
        ctrl = [f["ev"] for f in c["faults"] if "control" in f["tags"]]
        if rel >= 0.25 and len(ctrl) >= 1: tips.append(base("C2", "Smoother inputs", ctrl))
    if perf and perf.get("offs") is not None and field.get("offs_per_10km") and perf["offs"] >= 0.5 and perf["offs"] >= RATE_X * field["offs_per_10km"]:
        tips.append(base("C4", "Fewer trips off the track", []))
    # C5 / C6: penalties and track limits
    cuts = [p for p in c["penalties"] if re.search(r"corner cutting", p["item"]["text"], re.I)]
    warn = (perf or {}).get("cuts") or 0
    if len(cuts) >= 2 or (warn >= 1.5 and warn >= RATE_X * (field.get("cuts") or 0)):
        tips.append(base("C5", "Keep it inside the white lines", [], cost=sum(p["cost"] for p in cuts), count=len(cuts)))
    back = [p for p in c["penalties"] if re.search(r"overtake", p["item"]["text"], re.I)]
    if back:
        tips.append(base("C6", "Give the place back", [], cost=sum(p["cost"] for p in back), count=len(back)))
    # A1: overall rate
    if len(c["faults"]) >= 5 and len(c["faults"]) / n >= 2 * rates["median_all"]:
        tips.append(base("A1", "Less aggressive", [f["ev"] for f in c["faults"]], top=True))
    # A2: heavy ones
    big = [f["ev"] for f in c["faults"] if (f["ev"]["sev"] or 0) >= 7]
    if len(big) >= 2: tips.append(base("A2", "Your incidents are often big ones", big))
    # A3: touching the same car again in one race
    by_race_vs = {}
    for f in c["faults"]:
        for v in f["ev"]["vs"]:
            by_race_vs.setdefault(f"{f['ev']['race']}|{driver_key(v)}", []).append(f["ev"])
    repeat = [e for e in by_race_vs.values() if len(e) >= 2]
    if len(repeat) >= 2:
        seen, flat = set(), []
        for grp in repeat:
            for e in grp:
                if id(e) not in seen: seen.add(id(e)); flat.append(e)
        tips.append(base("A3", "After a touch, reset", flat))
    # A5: same rival
    allr = {}
    for x in c["contacts"]:
        for v in x["vs"]:
            if re.search(r"'\d\d #\d+|^car #", v, re.I): continue
            k = driver_key(v)
            o = allr.setdefault(k, dict(name=v, n=0, fault=0))
            o["n"] += 1
            if x["fault"]: o["fault"] += 1
    riv = sorted([o for o in allr.values() if o["n"] >= 3 and o["fault"] >= 2], key=lambda o: (-o["fault"], -o["n"]))
    if riv:
        rk = driver_key(riv[0]["name"])
        ev = [f["ev"] for f in c["faults"] if any(driver_key(v) == rk for v in f["ev"]["vs"])]
        tips.append(base("A5", f"Give {riv[0]['name']} a bit more room", ev, rival=riv[0]["name"]))
    # A6: trouble corner
    by = {}
    for f in c["faults"]:
        w = f["ev"]["where"]
        if not w or re.match(r"^lap \d+$", w, re.I): continue
        by.setdefault(f"{f['ev']['track']}|{w}", []).append(f["ev"])
    worst = sorted([e for e in by.values() if len(e) >= 2], key=lambda e: (-len(e), -sum(x["cost"] for x in e)))
    if worst:
        w0 = worst[0]; track, where = w0[0]["track"], w0[0]["where"]
        corner = f"{track} {where}" if re.match(r"^turn \d+$", where, re.I) else where
        tips.append(base("A6", f"Take care at {corner}", w0, chips=[track, where]))
    # A7: late in the race
    late = []
    for f in c["faults"]:
        tot = race_laps.get(f["ev"]["file"].split("/")[-1])
        if tot and f["ev"]["lap"] is not None and f["ev"]["lap"] > 0.8 * tot and tot >= 5: late.append(f)
    if len(late) >= 3 and len(late) >= 0.4 * len(c["faults"]):
        tips.append(base("A7", "Stay focused late in the race", [f["ev"] for f in late]))
    # A8: retirements
    ret = [r for r in c["retirements"] if re.search(r"terminal damage|black flag", r["item"]["text"], re.I)]
    if len(ret) >= 2:
        tips.append(base("A8", "Bring the car home", [], cost=sum(r["cost"] for r in ret), count=len(ret)))

    # order: "less aggressive" first, then by SR cost; drop tips that repeat incidents already shown
    tips.sort(key=lambda t: (-int(t["top"]), -t["cost"], -t["count"]))
    shown, seen = [], set()
    for t in tips:
        if t["better"]: continue
        if not t["top"] and t["events"] and sum(1 for e in t["events"] if id(e["item"]) in seen) >= 0.8 * len(t["events"]): continue
        shown.append(t)
        if not t["top"]:
            for e in t["events"]: seen.add(id(e["item"]))
    return shown
