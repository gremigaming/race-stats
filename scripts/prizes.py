"""Monthly clean driving prizes (GreMi, 30 Nov 2026): league/prizes.json.

Three prizes of 10 euro per month, from the SR data of this build
(league/safety.json and league/incidents.json, written by safety_rating.py):

1. Highest SR: the SR on the last day of the month.
2. Cleanest month: fewest penalty points per race (penaltyBase: the SR penalty
   points before the SR-tier and streak multipliers), that month's races only.
3. Clean race lottery: one numbered ticket per clean race. A clean race has no
   incident the driver was to blame for and no track limit penalty. A DNF earns
   no ticket (retired, black flagged, no reason), except terminal damage from a
   contact another driver was blamed for. Only drivers with SR above 50 when the
   draw happens take part.

Every prize needs 10+ races that month. One prize per driver: the next driver in
line moves up (the lottery draws again). Ties go to the driver with more races.
GreMi and hidden names never take part. The draw happens on the staff page
(race-control-stats staff/prizes.py), which saves it in races/prizes.json; a
published month is locked: this script shows the saved result from then on.

Runs after safety_rating.py in the site build and on the live server
(race-control-stats live/league.py). Env: SR_OUT (league folder),
LEAGUE_RACES_DIR (races folder with prizes.json).
"""
import datetime
import json
import os
import re
import sys
from zoneinfo import ZoneInfo

OUT = os.environ.get("SR_OUT", os.path.join("public", "league"))
RACES = os.environ.get("LEAGUE_RACES_DIR", "races")
TZ = ZoneInfo("Europe/Amsterdam")
DATE_RE = re.compile(r"_(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})_(\d{2})\.json$")
HIDDEN_RE = re.compile(r" #\d+$")
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December"]
DEFAULT_RULES = {"start": "2026-12", "testMonths": ["2026-11"], "first": "2026-11", "amount": 10, "minRaces": 10,
                 "lotteryMinSr": 50, "exclude": ["TTV/GreMi_Gaming"]}


def month_of(file):
    m = DATE_RE.search(file)
    return f"{m[1]}-{m[2]}" if m else None


def when(file):
    m = DATE_RE.search(file)
    return datetime.datetime(*map(int, m.groups()), tzinfo=TZ) if m else None


def month_bounds(key):
    y, m = map(int, key.split("-"))
    start = datetime.datetime(y, m, 1, tzinfo=TZ)
    end = datetime.datetime(y + (m == 12), m % 12 + 1, 1, tzinfo=TZ)
    return start, end


def next_month(key):
    y, m = map(int, key.split("-"))
    return f"{y + (m == 12)}-{m % 12 + 1:02d}"


def label(key):
    y, m = map(int, key.split("-"))
    return f"{MONTHS[m - 1]} {y}"


def iso(dt):
    return dt.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def blamed_other(incidents, file, name):
    """True when a contact in this race involved the driver and another driver got the blame."""
    for inc in incidents.get(file, []):
        if name not in inc.get("names", []):
            continue
        for other, line in (inc.get("lines") or {}).items():
            if other != name and line and (line[0] or 0) < 0:
                return True
    return False


def ticket_for(session, incidents, name):
    """(True, "") when this race earns a lottery ticket, else (False, why not)."""
    for it in session.get("items", []):
        if (it.get("pts") or 0) >= 0 and it.get("cat") != "staff":
            continue
        cat, text = it.get("cat"), it.get("text", "")
        if cat == "staff":
            if "Kicked" in text:
                return False, "kicked"
            continue
        if cat == "contact":
            return False, "contact"
        if cat == "penalty":
            return False, "track limits" if re.search(r"corner cutting|pit exit", text, re.I) else "penalty"
        if cat == "retirement":
            if "Terminal Damage" in text and blamed_other(incidents, session["file"], name):
                continue
            return False, "dnf"
        return False, cat or "penalty"
    return True, ""


def sr_at(driver, end):
    """The driver's SR after the last stream before the month ended."""
    day = (end - datetime.timedelta(days=1)).strftime("%Y-%m-%d")
    past = [h for h in driver.get("history", []) if h.get("date", "") <= day]
    return past[-1]["sr"] if past else 50.0


def build_month(key, safety, incidents, rules, saved, now):
    start, end = month_bounds(key)
    live = now < end
    exclude = {n.lower() for n in rules.get("exclude", [])}
    min_races = int(rules.get("minRaces", 10))
    min_sr = float(rules.get("lotteryMinSr", 50))
    being = set(safety.get("being_judged") or []) | set(incidents.get("being_judged") or [])
    unjudged = set(safety.get("unjudged") or [])
    files, rows = set(), []
    for d in safety.get("drivers", []):
        name = d["name"]
        if name.lower() in exclude or HIDDEN_RE.search(name):
            continue
        races = [s for s in d.get("sessions", []) if s.get("race") and month_of(s["file"]) == key]
        if not races:
            continue
        races.sort(key=lambda s: when(s["file"]))
        files.update(s["file"] for s in races)
        points = round(sum(float(s.get("penaltyBase", s.get("penalty", 0)) or 0) for s in races), 2)
        clean, why = [], {}
        for s in races:
            ok, reason = ticket_for(s, incidents, name)
            if ok:
                clean.append(s["file"])
            else:
                why[reason] = why.get(reason, 0) + 1
        sr_end = d["sr"] if live else sr_at(d, end)
        rows.append({"name": name, "races": len(races), "sr": round(float(sr_end), 1), "srNow": round(float(d["sr"]), 1),
                     "points": points, "perRace": round(points / len(races), 2), "tickets": len(clean),
                     "ticketFiles": clean, "noTicket": why})
    ok = [r for r in rows if r["races"] >= min_races]
    by_sr = sorted(ok, key=lambda r: (-r["sr"], -r["races"], r["name"].lower()))
    by_clean = sorted(ok, key=lambda r: (r["perRace"], -r["races"], r["name"].lower()))
    sr_winner = by_sr[0]["name"] if by_sr else None
    clean_winner = next((r["name"] for r in by_clean if r["name"] != sr_winner), None)
    pot = sorted([r for r in ok if r["tickets"] and r["srNow"] > min_sr], key=lambda r: (-r["tickets"], r["name"].lower()))
    n, lottery = 1, []
    for r in pot:
        lottery.append({"name": r["name"], "tickets": r["tickets"], "from": n, "to": n + r["tickets"] - 1,
                        "files": r["ticketFiles"]})
        n += r["tickets"]
    total = n - 1
    pos_sr = {r["name"]: i + 1 for i, r in enumerate(by_sr)}
    pos_clean = {r["name"]: i + 1 for i, r in enumerate(by_clean)}
    in_pot = {x["name"] for x in lottery}

    def would(value, ranked, key_, better):
        """Where a driver below the race minimum would stand with these numbers."""
        return 1 + sum(1 for r in ranked if better(r[key_], value))

    drivers = {}
    for r in rows:
        q = r["races"] >= min_races
        drivers[r["name"]] = {
            "races": r["races"], "sr": r["sr"], "srNow": r["srNow"], "points": r["points"], "perRace": r["perRace"],
            "tickets": r["tickets"], "qualified": q, "noTicket": r["noTicket"],
            "srPos": pos_sr.get(r["name"]) if q else would(r["sr"], by_sr, "sr", lambda a, b: a > b),
            "cleanPos": pos_clean.get(r["name"]) if q else would(r["perRace"], by_clean, "perRace", lambda a, b: a < b),
            "inPot": r["name"] in in_pot,
            "lotteryBlock": None if r["name"] in in_pot else ("races" if not q else "sr" if r["srNow"] <= min_sr
                                                              else "tickets" if not r["tickets"] else None),
        }
    month_files = sorted(files, key=when)
    out = {
        "key": key, "label": label(key), "test": key in set(rules.get("testMonths", [])),
        "start": iso(start), "end": iso(end), "status": "live" if live else "ended",
        "races": len(month_files), "drivers": len(rows), "qualified": len(ok),
        "lastRace": month_files[-1] if month_files else None,
        "sr": [{"name": r["name"], "sr": r["sr"], "races": r["races"]} for r in by_sr[:10]],
        "clean": [{"name": r["name"], "perRace": r["perRace"], "points": r["points"], "races": r["races"]}
                  for r in by_clean[:10]],
        "lottery": {"total": total, "drivers": lottery},
        "leaders": {"sr": sr_winner, "clean": clean_winner},
        "checks": {"beingJudged": sorted(f for f in files if f in being),
                   "unjudged": sorted(f for f in files if f in unjudged)},
        "people": drivers,
    }
    if saved.get("result"):   # published on the staff page: locked, the numbers stay as drawn
        out["status"] = "locked"
        out["result"] = saved["result"]
    return out


def main():
    try:
        safety = json.load(open(os.path.join(OUT, "safety.json")))
    except (OSError, ValueError) as ex:
        print(f"prizes: no safety.json ({ex}), skipped")
        return
    try:
        raw = json.load(open(os.path.join(OUT, "incidents.json")))
    except (OSError, ValueError):
        raw = {}
    incidents = {"being_judged": raw.get("being_judged") or []}
    for inc in raw.get("incidents", []):
        incidents.setdefault(inc.get("file"), []).append(inc)
    try:
        cfg = json.load(open(os.path.join(RACES, "prizes.json")))
    except (OSError, ValueError):
        cfg = {}
    rules = dict(DEFAULT_RULES, **(cfg.get("rules") or {}))
    now = datetime.datetime.now(TZ)
    if os.environ.get("PRIZES_NOW"):   # tests: pretend it is this moment
        now = datetime.datetime.fromisoformat(os.environ["PRIZES_NOW"]).astimezone(TZ)
    key, last = rules["first"], now.strftime("%Y-%m")
    months = []
    while key <= last:
        months.append(build_month(key, safety, incidents, rules, (cfg.get("months") or {}).get(key, {}), now))
        key = next_month(key)
    months.reverse()   # newest first
    # Only the newest two months carry everything; older ones keep their result
    for m in months[2:]:
        m.pop("people", None)
        for x in m["lottery"]["drivers"]:
            x.pop("files", None)
    out = {"generated": iso(now), "rules": {k: rules[k] for k in ("start", "amount", "minRaces", "lotteryMinSr", "testMonths", "exclude")},
           "months": months}
    with open(os.path.join(OUT, "prizes.json"), "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    for m in months[:2]:
        print(f"prizes {m['key']} ({m['status']}{', test' if m['test'] else ''}): {m['races']} races, {m['drivers']} drivers, "
              f"{m['qualified']} with {rules['minRaces']}+; SR {m['leaders']['sr']}, cleanest {m['leaders']['clean']}, "
              f"lottery {m['lottery']['total']} tickets / {len(m['lottery']['drivers'])} drivers")


if __name__ == "__main__":
    sys.exit(main())
