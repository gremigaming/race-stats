#!/usr/bin/env python3
"""Frozen calls (GreMi, 16 Nov 2026): a race that has been judged keeps its calls.

"From now on you won't change incidents from the past, unless I made a change in the staff page
because of a protest or I found a wrong incident. You should still learn from it and check old
incidents to see if you got it wrong, but don't change them: it confuses the drivers when
incidents get judged differently after some time."

Runs after `precedents.py apply` (site build and the live server's league rebuild):

- A race file older than FREEZE_AFTER_H hours whose calls are not in grading/frozen-calls.json yet
  is frozen as it is judged now (its incidents, their drivers and every call).
- A frozen race gets its frozen incidents back in CACHE/verdicts/<race>.json, whatever a newer
  rulebook or a newer precedent would say now. The one exception: an incident GreMi or the staff
  graded on the staff page (precedents rule G, "own") takes the new grade, and that is frozen too.
  Staff point changes and accepted protests (races/corrections.json) are applied later by
  safety_rating.py, on top of the frozen calls, so they keep working as before.
- What the engine would say now is kept next to them ("fresh_incidents") and every frozen call it
  would now make differently is listed in grading/second-look.json: the engine keeps learning
  from old races and can review them, the drivers see the call they saw before.

    python3 scripts/telemetry/freeze_calls.py CACHE          # freeze + restore (writes the files)
    python3 scripts/telemetry/freeze_calls.py CACHE --read   # restore only (live server: never writes the repo)
"""
import collections
import datetime
import glob
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import incident_ids  # noqa: E402
ROOT = os.path.dirname(os.path.dirname(HERE))
FROZEN = os.path.join(ROOT, "grading", "frozen-calls.json")
REVIEW = os.path.join(ROOT, "grading", "second-look.json")
FREEZE_AFTER_H = 12   # time for the final upload and same-night staff checks before a race is frozen
FREEZE_V = 3          # bump when restore() changes: every verdict file is redone (2: incident ids, 1 Dec 2026; 3: names)

INC_KEYS = ("t0", "t1", "lap", "kind", "cars", "roles", "rule", "severity", "verdict", "why", "weather",
            "at_fault", "calls", "precedent", "rulebook", "drivers", "ai", "id")   # id: incident_ids.py   # ai: the AI steward's call (scripts/ai_steward/to_live.py)
CONTACT_KEYS = ("a", "b", "t", "rule", "severity", "verdict", "why", "at_fault", "precedent", "rulebook", "total")


def stamp(file):
    m = re.search(r"_(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)_(\d\d)\.json$", file)
    return datetime.datetime(*map(int, m.groups())) if m else None


def slim(inc):
    """The call of one incident, without the contact numbers (those stay in the cache for learning)."""
    out = {k: inc[k] for k in INC_KEYS if k in inc}
    out["contacts"] = [{k: c[k] for k in CONTACT_KEYS if k in c} for c in inc.get("contacts") or []]
    return out


def own(inc):
    return bool((inc.get("precedent") or {}).get("own"))


def overlaps(a, b):
    return a["t0"] - 1 <= b["t1"] + 1 and b["t0"] - 1 <= a["t1"] + 1 and set(a.get("cars") or []) & set(b.get("cars") or [])


def blame(inc):
    return sorted(inc.get("at_fault") or []), inc.get("rule") == "R1"


def merge(frozen, fresh):
    """The frozen incidents, with every staff-graded incident of now in place of the frozen ones it covers.
    A graded incident keeps the id of the frozen incident it replaces (one incident, one id, for good)."""
    graded = [i for i in fresh if own(i)]
    keep = [i for i in frozen if not any(overlaps(i, g) for g in graded)]
    new, used = [], set()
    for g in sorted(graded, key=lambda i: i["t0"]):
        x = slim(g)
        # the frozen incident it replaces: the closest start among the ones it covers, each id only once
        # (1 Dec 2026: two graded incidents next to each other both took the first one's id)
        was = min((i for i in frozen if overlaps(i, g) and i.get("id") and i["id"] not in used),
                  key=lambda i: abs(i["t0"] - g["t0"]), default=None)
        if was:
            x["id"] = was["id"]
            used.add(was["id"])
        new.append(x)
    return sorted(keep + new, key=lambda i: i["t0"])


def renames(file):
    """Car names that changed since the race file was saved: the game's hidden-name default ("Hitech '26 #4")
    -> the name the site build gave that car (classification screen, lobby-seat link, staff alias). A race
    frozen before its names were known keeps its calls, but its texts take the names (7 Dec 2026: the
    4 Dec Interlagos F2 race was frozen with five hidden cars that were only named afterwards)."""
    try:
        sessions = os.environ.get("LEAGUE_SESSIONS_DIR") or os.path.join(ROOT, "public", "league", "sessions")   # as fault_engine.py
        now = json.load(open(os.path.join(sessions, file), encoding="utf-8"))
        raw = json.load(open(next(iter(glob.glob(os.path.join(ROOT, "races", "*", file)))), encoding="utf-8"))
    except (OSError, ValueError, StopIteration):
        return {}
    shown = {c["index"]: re.sub(r"\s+", " ", c.get("driver-name") or "").strip() for c in now.get("classification-data") or []}
    out, seen = {}, collections.Counter()
    for c in raw.get("classification-data") or []:
        was = re.sub(r"\s+", " ", c.get("driver-name") or "").strip()
        seen[was] += 1
        # only toward a real name: an AI car the build shows as "Cadillac '26 #77" keeps "BOTTAS" in its texts
        if was and shown.get(c["index"]) and shown[c["index"]] != was and not re.search(r" #\d+$", shown[c["index"]]):
            out[was] = shown[c["index"]]
    # two cars with one default name ("Haas '26 #2" twice): the text can't tell which one it means
    return {a: b for a, b in out.items() if seen[a] == 1}


def rename_texts(incidents, names):
    """The incidents' verdict texts with the current names (whole names only: "#6" never touches "#61")."""
    if not names:
        return incidents
    swaps = [(re.compile(re.escape(a) + r"(?!\d)"), b) for a, b in sorted(names.items(), key=lambda x: -len(x[0]))]

    def swap(v):
        for rx, b in swaps:
            v = rx.sub(lambda _m: b, v)
        return v
    for inc in incidents:
        for part in [inc, *(inc.get("contacts") or [])]:
            for k in ("verdict", "why"):
                if isinstance(part.get(k), str):
                    part[k] = swap(part[k])
    return incidents


def entry_hash(entry):
    """Changes whenever anything in a race's frozen calls changes, so the verdict files always follow the
    file (1 Dec 2026: frozen calls fixed by hand kept the old copy in the build cache)."""
    return hashlib.sha1(json.dumps(entry, sort_keys=True, separators=(",", ":")).encode()).hexdigest()[:12]


def give_ids(races, cache):
    """Race code, session uid and incident ids for every frozen race that misses one (saved with the file)."""
    changed = False
    taken = {e["code"] for e in races.values() if e.get("code")}
    for file in sorted(races, key=lambda f: (stamp(f) or datetime.datetime.min, f)):
        e = races[file]
        if not e.get("code"):
            code = incident_ids.race_code(file, taken)
            if not code:
                continue
            e["code"] = code
            taken.add(code)
            changed = True
        if not e.get("sid") and e.get("recording"):
            sid = incident_ids.session_uid(os.path.join(cache, e["recording"]))
            if sid:
                e["sid"] = sid
                changed = True
        changed |= incident_ids.number(e["incidents"], e["code"])
    return changed


def main(cache, write=True):
    try:
        store = json.load(open(FROZEN, encoding="utf-8"))
    except (OSError, ValueError):
        store = {}
    store.setdefault("races", {})
    races = store["races"]
    changed = give_ids(races, cache)
    taken = {e["code"] for e in races.values() if e.get("code")}
    now = datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    review, frozen_now, kept = [], 0, 0
    for path in sorted(glob.glob(os.path.join(cache, "verdicts", "Race_*.json"))):
        file = os.path.basename(path)
        try:
            data = json.load(open(path, encoding="utf-8"))
        except (OSError, ValueError) as ex:
            print(file, ": not read:", ex)
            continue
        # this build's own calls: precedents.py apply starts from the rulebook every time it runs (a new
        # precedents version); when it did not run, the incidents are still the restored frozen ones
        done = data.get("frozen")
        if done and done[1] == data.get("precedents") and "fresh_incidents" in data:
            fresh = data["fresh_incidents"]
        else:
            fresh = data["incidents"]
        entry = races.get(file)
        # worked out again every build, never taken from the cached copy: a reused game uid gave Singapore
        # (9 Dec 2026) Spa's id once, and the cache kept it. No recording: the live steward's race.
        sid = (incident_ids.session_uid(os.path.join(cache, data.get("recording") or "-"))
               or data.get("steward_uid") or data.get("session_uid"))
        if entry is None and data.get("held"):
            continue   # the live AI steward has not judged it yet (scripts/ai_steward/live_calls.py): nothing to freeze
        if entry is None:
            st = stamp(file)
            if not write or st is None or now - st < datetime.timedelta(hours=FREEZE_AFTER_H):
                # not frozen yet: the same numbering as it will get when it is frozen (from the calls of now)
                code = incident_ids.race_code(file, taken - {data.get("race_code")}) or data.get("race_code")
                ids = [i.get("id") for i in data["incidents"]]
                incident_ids.number(data["incidents"], code, keep=False)
                if ids != [i.get("id") for i in data["incidents"]] or data.get("race_code") != code or (sid and data.get("session_uid") != sid):
                    data.update(race_code=code, **({"session_uid": sid} if sid else {}))
                    json.dump(data, open(path + ".tmp", "w"), separators=(",", ":"))
                    os.replace(path + ".tmp", path)
                continue
            code = incident_ids.race_code(file, taken)
            taken.add(code)
            entry = races[file] = {"v": 1, "frozen": now.strftime("%Y-%m-%d"), "recording": data.get("recording"),
                                   "code": code, **({"sid": sid} if sid else {}), "incidents": [slim(i) for i in fresh]}
            incident_ids.number(entry["incidents"], code, keep=False)
            frozen_now += 1
            changed = True
        else:
            # a re-judged race (scripts/ai_steward/rejudge_live.py) already judged every incident itself:
            # older staff grades of the engine's calls do not come back in
            merged = entry["incidents"] if entry.get("rejudged") else merge(entry["incidents"], fresh)
            if merged != entry["incidents"] and write:   # a new staff grade on an old race: that is the call now
                incident_ids.number(merged, entry["code"])
                entry.update(incidents=merged, v=entry.get("v", 1) + 1)
                changed = True
            if sid and not entry.get("sid") and write:
                entry["sid"] = sid
                changed = True
            entry_incs = merged
            for f in entry_incs:
                if own(f):
                    continue
                now_inc = next((x for x in fresh if abs(x["t0"] - f["t0"]) < 1 and set(x.get("cars") or []) & set(f.get("cars") or [])), None)
                if now_inc is not None and blame(now_inc) != blame(f):
                    review.append({"file": file, "t": f["t0"], "lap": f.get("lap"), "cars": f.get("cars"),
                                   "frozen": f.get("verdict"), "frozen_fault": blame(f)[0],
                                   "now": now_inc.get("verdict"), "now_fault": blame(now_inc)[0], "rule_now": now_inc.get("rule")})
        # the entry's freeze day is in the mark: a race frozen again (v1.7 regrade, 25 Nov 2026) keeps "v": 1
        names = renames(file)
        mark = [FREEZE_V, data.get("precedents"), entry.get("v"), entry.get("frozen"), entry_hash(entry),
                entry_hash(names)]
        if data.get("frozen") == mark:
            kept += 1
            continue
        data["fresh_incidents"] = fresh
        data["incidents"] = rename_texts(json.loads(json.dumps(entry["incidents"])), names)
        data["race_code"] = entry.get("code")
        if entry.get("sid") or sid:
            data["session_uid"] = entry.get("sid") or sid
        data["frozen"] = mark
        json.dump(data, open(path + ".tmp", "w"), separators=(",", ":"))
        os.replace(path + ".tmp", path)
        kept += 1
    if write and changed:
        with open(FROZEN, "w", encoding="utf-8") as fh:
            fh.write('{"races":{\n' + ",\n".join(json.dumps(k) + ":" + json.dumps(v, separators=(",", ":"), sort_keys=True)
                                                 for k, v in sorted(races.items())) + "\n}}\n")
    if write:
        old = None
        try:
            old = json.load(open(REVIEW, encoding="utf-8"))
        except (OSError, ValueError):
            pass
        if old != review:
            json.dump(review, open(REVIEW, "w", encoding="utf-8"), indent=1)
    print(f"frozen calls: {kept} races keep their calls ({frozen_now} frozen now), "
          f"{len(review)} old calls the engine would now make differently (grading/second-look.json, not changed)")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/telemetry-cache", write="--read" not in sys.argv)
