"""Monthly clean driving prizes (GreMi, 30 Nov 2026): league/prizes.json.

Three prizes of 10 euro per month, from the SR data of this build
(league/safety.json and league/incidents.json, written by safety_rating.py):

1. Highest SR: a draw among the top 5 by SR on the last day of the month,
   chance weight (SR - 50)^2.
2. Cleanest month: a draw among the top 5 by fewest penalty points per race
   (penaltyBase: the SR penalty points before the SR-tier and streak
   multipliers), that month's races only, chance weight 1 / (points + 0.5)^2.
   The prize 1 winner is left out and the 6th moves up.
   (Prizes 1 and 2 as weighted top-5 draws: GreMi, 30 Nov 2026.)
3. Clean race lottery: one numbered ticket per clean race. A clean race has no
   incident the driver was to blame for and no track limit penalty. A DNF earns
   no ticket (retired, black flagged, no reason), except terminal damage from a
   contact another driver was blamed for. Only drivers with SR above 50 when the
   draw happens take part.

Every prize needs 10+ races that month and SR above 50. One prize per driver:
the next driver in line moves up (the lottery draws again). Draw order: 1, 2, lottery. Ties go to the driver with more races.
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
                 "lotteryMinSr": 50, "exclude": ["TTV/GreMi_Gaming"], "drawTop": 5}


def sr_weight(sr):
    return max(0.0, sr - 50) ** 2


def clean_weight(per_race):
    return 1 / (per_race + 0.5) ** 2


def draw_pool(ranked, weight, top, skip=()):
    """The drivers in a prize draw: the first `top` not in skip, with their win chance in %."""
    pool = [r for r in ranked if r["name"] not in skip][:top]
    total = sum(weight(r) for r in pool) or 1
    return [dict(r, weight=round(weight(r), 4), chance=round(100 * weight(r) / total, 1)) for r in pool]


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
    # Races without a recording can't be judged by the steward; their incidents are dropped on purpose
    # (GreMi, 30 Nov 2026), so they don't hold up a draw. Shown as information only.
    no_recording = set(safety.get("unjudged") or [])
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
    top = int(rules.get("drawTop", 5))
    in_draw = {r["name"] for r in ok if r["sr"] > min_sr}   # prizes 1 and 2: SR above 50 too
    sr_pool = draw_pool([r for r in by_sr if r["name"] in in_draw], lambda r: sr_weight(r["sr"]), top)
    clean_ranked = [r for r in by_clean if r["name"] in in_draw]
    clean_pool = draw_pool(clean_ranked, lambda r: clean_weight(r["perRace"]), top)
    sr_winner = by_sr[0]["name"] if by_sr else None
    clean_winner = by_clean[0]["name"] if by_clean else None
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

    sr_chance = {r["name"]: r["chance"] for r in sr_pool}
    clean_chance = {r["name"]: r["chance"] for r in clean_pool}
    drivers = {}
    for r in rows:
        q = r["races"] >= min_races
        drivers[r["name"]] = {
            "races": r["races"], "sr": r["sr"], "srNow": r["srNow"], "points": r["points"], "perRace": r["perRace"],
            "tickets": r["tickets"], "qualified": q, "noTicket": r["noTicket"],
            "srPos": pos_sr.get(r["name"]) if q else would(r["sr"], by_sr, "sr", lambda a, b: a > b),
            "cleanPos": pos_clean.get(r["name"]) if q else would(r["perRace"], by_clean, "perRace", lambda a, b: a < b),
            "inPot": r["name"] in in_pot,
            "srChance": sr_chance.get(r["name"], 0), "cleanChance": clean_chance.get(r["name"], 0),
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
        # Prize 1 and 2 draws: the top 5 with their chance; cleanDraw has one reserve per possible prize 1 winner
        "srDraw": [{"name": r["name"], "sr": r["sr"], "races": r["races"], "weight": r["weight"], "chance": r["chance"]}
                   for r in sr_pool],
        "cleanDraw": [{"name": r["name"], "perRace": r["perRace"], "points": r["points"], "races": r["races"],
                       "weight": round(clean_weight(r["perRace"]), 4),
                       **({"chance": clean_chance[r["name"]]} if r["name"] in clean_chance else {})}
                      for r in clean_ranked[:top + 1]],
        "leaders": {"sr": sr_winner, "clean": clean_winner},
        "checks": {"beingJudged": sorted(f for f in files if f in being), "unjudged": [],
                   "noRecording": sorted(f for f in files if f in no_recording)},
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
    # The month the site shows first: the month that just ended stays current until its three prizes are
    # drawn and published on the staff page; only then does the running month take over (GreMi, 1 Dec 2026).
    current = next((m["key"] for m in months[1:2] if m["status"] == "ended"), months[0]["key"] if months else None)
    out = {"generated": iso(now), "current": current, "rules": {k: rules[k] for k in ("start", "amount", "minRaces", "lotteryMinSr", "testMonths", "exclude", "drawTop")},
           "months": months}
    with open(os.path.join(OUT, "prizes.json"), "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    print(f"prizes: current month {current}")
    for m in months[:2]:
        print(f"prizes {m['key']} ({m['status']}{', test' if m['test'] else ''}): {m['races']} races, {m['drivers']} drivers, "
              f"{m['qualified']} with {rules['minRaces']}+; SR {m['leaders']['sr']}, cleanest {m['leaders']['clean']}, "
              f"lottery {m['lottery']['total']} tickets / {len(m['lottery']['drivers'])} drivers")


if __name__ == "__main__":
    sys.exit(main())
