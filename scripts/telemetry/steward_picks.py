#!/usr/bin/env python3
"""The 5 AI steward calls it is least sure about, for the staff to grade after every stream (GreMi, 1 Dec 2026).

Since November every stream race is judged by the AI steward (grading/frozen-calls.json, source 'ai...'),
so the engine-based picks of grading_batch.py no longer show staff what matters. For a stream whose races
all carry AI calls this picks the five with the lowest confidence ('low' before 'medium'), most SR points
at stake first, at most two per race, never a call that only blames GreMi (host, no SR) and never one GreMi
already graded (grading/steward-skip.json). Each pick keeps the incident's fixed id (1129-AUT-07) and the
race's session uid, so the staff page opens exactly that incident in the incident viewer, and one part per
touch, so staff judge every touch on its own (driver, type, severity and a note per at-fault driver).

The Race Control bot posts every steward batch in MOD-CHAT and, 24 h later, the staff answers in
MOD-TRACKER for the review (race-control-stats bot/steward_grading.py).
"""
import json
import os
import re

FROZEN = os.path.join("grading", "frozen-calls.json")
ROSTER = os.path.join("grading", "ai-steward", "roster")
SKIP = os.path.join("grading", "steward-skip.json")
SITE = "https://gremigaming.github.io/race-stats/all/race/"
PICKS = 5
PER_RACE = 2
CONF = {"low": 0, "medium": 1}
HOST = re.compile(r"gremi", re.I)


def frozen():
    try:
        return json.load(open(FROZEN, encoding="utf-8")).get("races", {})
    except (OSError, ValueError):
        return {}


def judged(files, races=None):
    """True when every race of the stream has AI steward calls."""
    races = frozen() if races is None else races
    return bool(files) and all(str((races.get(f) or {}).get("source") or "").startswith("ai") for f in files)


def roster(file):
    try:
        slots = json.load(open(os.path.join(ROSTER, file), encoding="utf-8")).get("slots", {})
    except (OSError, ValueError):
        slots = {}
    return {int(k): v for k, v in slots.items()}


def name_of(slots, car):
    s = slots.get(int(car)) or {}
    if s.get("name"):
        return f"#{s['number']} {s['name']}" if s.get("number") is not None else s["name"]
    return f"car {car}"


def fill(text, slots):
    return re.sub(r"\{S(\d+)\}", lambda m: name_of(slots, m.group(1)), text or "")


def bare(label):
    """'#25 Yeetmendab [S14]' -> '#25 Yeetmendab'."""
    return re.sub(r"\s*\[S\d+\]$", "", label)


def touches(inc, offset):
    """One touch per pair of cars, contacts of the same pair within 1 s joined (replay clock)."""
    out = []
    for c in sorted(inc.get("contacts") or [], key=lambda c: c["t"]):
        pair, t = {c["a"], c["b"]}, round(c["t"] - offset, 1)
        if out and out[-1]["pair"] == pair and t - out[-1]["t1"] <= 1.0:
            out[-1]["t1"] = t
            continue
        out.append({"pair": pair, "t0": t, "t1": t})
    return [{"t0": x["t0"], "t1": round(max(x["t1"], x["t0"]) + 1.0, 1), "cars": sorted(x["pair"])} for x in out]


def doubts(inc, ai, nm, weather_wet):
    out = []
    if ai.get("lines_agree") is False and isinstance(ai.get("lines_at_fault"), list):
        lf = [bare(x) for x in ai["lines_at_fault"]]
        out.append("the expected-line check blames " + (", ".join(lf) if lf else "nobody") + ", not the same as my call")
    if ai.get("call") == "both":
        out.append("I blame both drivers; splitting it is a judgement call")
    if ai.get("kind") in ("near_miss", "weave", "brake_test", "corner_cut") or "near_miss" in str(ai.get("id", "")):
        out.append("there was no contact, so it rests on how much the other driver had to avoid")
    if len(inc.get("cars") or []) >= 3:
        out.append(f"{len(inc['cars'])} cars, so the first move is hard to pick out")
    if inc.get("lap") == 1:
        out.append("lap 1 pack")
    if weather_wet:
        out.append("wet track: losing grip may not be a fault")
    return out or ["my confidence in this call is " + ai.get("confidence", "low")]


def candidates(files, races):
    try:
        skip = set(json.load(open(SKIP, encoding="utf-8")).get("ids", []))
    except (OSError, ValueError):
        skip = set()
    out = []
    for f in files:
        r = races.get(f) or {}
        slots = roster(f)
        nm = lambda c, slots=slots: name_of(slots, c)  # noqa: E731
        for inc in r.get("incidents") or []:
            ai = inc.get("ai") or {}
            if not str(ai.get("source") or "").startswith("ai") or ai.get("confidence") not in CONF:
                continue
            if inc.get("id") in skip or len(inc.get("cars") or []) < 2:
                continue
            blamed = [nm(c) for c in inc.get("at_fault") or []]
            if blamed and all(HOST.search(b) for b in blamed):
                continue   # GreMi hosts and has no SR
            stake = sum(abs(v) for v in (ai.get("points") or {}).values())
            out.append({"file": f, "race": r, "inc": inc, "ai": ai, "nm": nm, "slots": slots,
                        "key": (CONF[ai["confidence"]], -stake, -(inc.get("severity") or 0))})
    return sorted(out, key=lambda c: c["key"])


def entry(c, n):
    inc, ai, r, nm, slots = c["inc"], c["ai"], c["race"], c["nm"], c["slots"]
    off = r.get("offset") or 0
    rt = inc["t0"] - off
    rec = r.get("recording") or ""
    track = re.sub(r"^Race_|_(Just_in_case|Manual)$", "", re.sub(r"_\d{4}_\d\d_\d\d_.*$", "", c["file"])).replace("_", " ")
    m = re.search(r"_(\d{4})_(\d\d)_(\d\d)_", c["file"])
    day = f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else ""
    why = fill(inc.get("why"), slots)
    blame = " + ".join(nm(x) for x in inc.get("at_fault") or []) or "nobody (racing incident)"
    pts = ", ".join(f"{bare(k)} {v:g}" for k, v in (ai.get("points") or {}).items())
    sev = {nm(ct["at_fault"][0]): ct["severity"] for ct in inc.get("contacts") or [] if ct.get("at_fault")}
    take = (f"Picked as one of the {PICKS} steward calls I'm least sure about ({ai.get('confidence')} confidence). "
            f"My call: {blame}" + (" at fault, severity " + ", ".join(f"{k} {v}" for k, v in sev.items()) if sev else "")
            + (f" (SR {pts})" if pts else "") + f". Type: {ai.get('type', '')}. What I saw: {why} "
            f"Why I'm not sure: {'; '.join(doubts(inc, ai, nm, 'wet' in why.lower()))}.")
    return {"id": inc["id"], "sid": r.get("sid"), "pick": "unsure", "track": track, "date": day,
            "lap": inc.get("lap"), "race_time": f"{int(rt // 60)}:{int(rt % 60):02d}",
            "replay": f"{SITE}{rec.replace('.gmtel.gz', '')}?inc={rt:.1f}&car=" + ",".join(map(str, inc["cars"])),
            "race_file": c["file"], "recording": rec, "t0": round(rt, 1), "t1": round(inc["t1"] - off + 1, 1),
            "contacts": [{"t": round(x["t"] - off, 1), "a": x["a"], "b": x["b"]} for x in inc.get("contacts") or []],
            "touches": touches(inc, off),
            "drivers": [{"car": x, "name": nm(x)} for x in inc["cars"]],
            "engine": {"rules": "AI", "verdict": fill(inc.get("verdict"), slots), "rule": "AI",
                       "severity": inc.get("severity"), "why": why,
                       "at_fault": [nm(x) for x in inc.get("at_fault") or []], "contacts": len(inc.get("contacts") or []),
                       "confidence": ai.get("confidence")},
            "claude": take, "order": n}


def batch(key, files, day_label):
    races = frozen()
    if not judged(files, races):
        return None
    chosen, per = [], {}
    for c in candidates(files, races):
        if per.get(c["file"], 0) >= PER_RACE:
            continue
        per[c["file"]] = per.get(c["file"], 0) + 1
        chosen.append(c)
        if len(chosen) >= PICKS:
            break
    if not chosen:
        return None
    chosen.sort(key=lambda c: (c["file"].split("_")[-4:], c["inc"]["t0"]))
    import datetime
    return {"title": f"Stream {day_label} · 5 steward calls I'm least sure about", "stream": key, "steward": True,
            "made": datetime.date.today().isoformat(), "rules": "AI",
            "incidents": [entry(c, n) for n, c in enumerate(chosen, 1)]}


if __name__ == "__main__":   # preview: python3 scripts/telemetry/steward_picks.py Race_A.json Race_B.json ...
    import sys
    b = batch("preview", sys.argv[1:], "preview")
    print(json.dumps(b, indent=1, ensure_ascii=False) if b else "no steward batch (races not AI-judged?)")
