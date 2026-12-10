"""Make a race file (Pits n' Giggles layout) from a recording, for a race the racing PC never saved.

9 Dec 2026: the game gave Spa the session uid of Melbourne, so the recorder dropped Spa and Pits n'
Giggles saved no race file. Only the live server had it (live/export-recordings.json in
race-control-stats copied it to R2). This rebuilds the race file from the game's own packets: the final
classification (positions, times, penalties), participants (names, seats, nationality, platform), lap
data rows (lap times, grid, positions per lap) and events (fastest laps, overtakes, penalties).

Things the recording doesn't hold stay empty: car setups, damage, tyre wear per lap, sector times.

    python3 scripts/telemetry/race_from_recording.py REC.gmtel.gz TEMPLATE_RACE.json OUT.json [save time]

TEMPLATE_RACE.json is any race file of the same game version (its layout is copied, its data is not).
"""
import copy
import datetime
import json
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gmtel  # noqa: E402

HEADER_LEN = 29
POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
STATUS = {0: "INVALID", 1: "INACTIVE", 2: "ACTIVE", 3: "FINISHED", 4: "DID_NOT_FINISH", 5: "DISQUALIFIED",
          6: "NOT_CLASSIFIED", 7: "RETIRED"}
PLATFORM = {1: "Steam", 3: "PlayStation", 4: "Xbox", 6: "Origin", 255: "Unknown"}
# F1 25 nationality ids seen in the league (the game's table)
NATIONALITY = {0: "Unspecified", 10: "British", 20: "Czech", 22: "Dutch", 29: "German", 70: "Scottish",
               76: "South African"}
TEAM = {476: "Mercedes '26", 477: "Ferrari '26", 478: "Red Bull Racing '26", 479: "Williams '26",
        480: "Aston Martin '26", 481: "Alpine '26", 482: "RB", 483: "Haas '26", 484: "Mclaren '26",
        485: "Audi '26", 486: "Cadillac '26"}
COMPOUND = {16: "C5", 17: "C4", 18: "C3", 19: "C2", 20: "C1", 21: "C0", 22: "C6", 7: "Inters", 8: "Wet"}
VISUAL = {16: "Soft", 17: "Medium", 18: "Hard", 7: "Inters", 8: "Wet"}


def ms_str(ms):
    return f"{ms // 60000:02d}:{ms % 60000 // 1000:02d}.{ms % 1000:03d}"


def parse_participants(b):
    n, per = b[0], (len(b) - 1) // 24 if (len(b) - 1) % 24 == 0 else (len(b) - 1) // 22
    out = {}
    for i in range(n):
        r = b[1 + i * per:1 + (i + 1) * per]
        out[i] = {"ai": bool(r[0]), "driver_id": struct.unpack_from("<H", r, 1)[0], "network": r[3],
                  "team": struct.unpack_from("<H", r, 5)[0], "my_team": bool(r[7]), "number": r[8],
                  "nationality": r[9], "name": r[10:42].split(b"\0", 1)[0].decode("utf-8", "replace"),
                  "public": r[42], "shown": r[43], "platform": r[46] if len(r) > 46 else 255}
    return out


def parse_results(b):
    n, per = b[0], (len(b) - 1) // 24 if (len(b) - 1) % 24 == 0 else (len(b) - 1) // 22
    out = {}
    for i in range(n):
        r = b[1 + i * per:1 + (i + 1) * per]
        if not r[0]:
            continue
        k = 7 if per >= 46 else 6
        best, total = struct.unpack_from("<Id", r, k)
        stints = r[k + 14]
        out[i] = {"position": r[0], "laps": r[1], "grid": r[2], "points": r[3], "pits": r[4], "status": r[5],
                  "best_ms": best, "total": total, "penalty_s": r[k + 12], "penalties": r[k + 13],
                  "actual": list(r[k + 15:k + 15 + stints]), "visual": list(r[k + 23:k + 23 + stints]),
                  "ends": list(r[k + 31:k + 31 + stints])}
    return out


def build(rec, template, saved=None):
    parts, results, uid, events = {}, {}, None, []
    laps = {}          # car -> {lap number: ms}
    pos_at_lap = {}    # car -> {lap number: position when it started}
    top = {}
    sess = gmtel.Session(rec)
    for h, b, kind in gmtel.records(rec):
        pid, uid = h[5], h[6]
        if kind == 0 and pid == 4:
            parts = parse_participants(b)
        elif kind == 0 and pid == 8:
            results = parse_results(b)
        elif kind == 2 and pid == 2:
            for i, r in gmtel.parse_field(2, b).items():
                seen = laps.setdefault(i, {})
                if r["lap"] >= 2 and r["lap"] - 1 not in seen and r["last_lap_ms"]:
                    seen[r["lap"] - 1] = r["last_lap_ms"]
                pos_at_lap.setdefault(i, {}).setdefault(r["lap"], r["position"])
        elif kind == 2 and pid == 6:
            for i, r in gmtel.parse_field(6, b).items():
                top[i] = max(top.get(i, 0), r["speed"])
    if not results:
        raise SystemExit("no final classification in the recording")
    for i, res in results.items():  # the last lap: from the total time
        done = laps.setdefault(i, {})
        if res["laps"] and res["laps"] not in done:
            done[res["laps"]] = max(0, round(res["total"] * 1000 - res["penalty_s"] * 1000) - sum(
                v for k, v in done.items() if k < res["laps"]))
    t = json.load(open(template, encoding="utf-8"))
    base = copy.deepcopy(t["classification-data"][0])
    player = next((i for i, p in parts.items() if p["name"] == "TTV/GreMi_Gaming"), None)
    cars = []
    for i in sorted(results):
        p, res = parts.get(i, {}), results[i]
        team = TEAM.get(p.get("team"), f"Team {p.get('team')}")
        shown = bool(p.get("shown"))
        name = p["name"] if shown and p.get("name") not in ("", "Player") else f"{team} #{p.get('number')}"
        c = copy.deepcopy(base)
        c.update({"index": i, "is-player": i == player, "driver-name": name, "track-position": res["position"],
                  "team": team, "telemetry-settings": "Public" if p.get("public") else "Restricted",
                  "current-lap": res["laps"], "top-speed-kmph": top.get(i, 0)})
        c["participant-data"] = {"ai-controlled": p.get("ai", False), "driver-id": p.get("driver_id", 65535),
                                 "network-id": p.get("network", 255), "team-id": team, "my-team": p.get("my_team", False),
                                 "race-number": p.get("number"), "nationality": NATIONALITY.get(p.get("nationality"), str(p.get("nationality"))),
                                 "name": p.get("name", ""), "telemetry-setting": "Public" if p.get("public") else "Restricted",
                                 "show-online-names": shown, "tech-level": 0, "platform": PLATFORM.get(p.get("platform"), "Unknown")}
        hist = [{"lap-time-in-ms": ms, "lap-time-str": ms_str(ms), "sector-1-time-in-ms": 0, "sector-1-time-minutes": 0,
                 "sector-1-time-str": "0.000", "sector-2-time-in-ms": 0, "sector-2-time-minutes": 0, "sector-2-time-str": "0.000",
                 "sector-3-time-in-ms": 0, "sector-3-time-minutes": 0, "sector-3-time-str": "0.000", "lap-valid-bit-flags": 15}
                for _, ms in sorted(laps.get(i, {}).items())]
        best_lap = min(range(len(hist)), key=lambda k: hist[k]["lap-time-in-ms"]) + 1 if hist else 0
        sh = {"car-index": i, "num-laps": len(hist), "num-tyre-stints": len(res["actual"]), "best-lap-time-lap-num": best_lap,
              "best-sector-1-lap-num": 0, "best-sector-2-lap-num": 0, "best-sector-3-lap-num": 0,
              "lap-history-data": hist, "tyre-stints-history-data": []}
        c["session-history"] = sh
        c["lap-time-history"] = {k: v for k, v in sh.items() if k not in ("car-index", "num-laps", "num-tyre-stints", "tyre-stints-history-data")}
        fc = copy.deepcopy(base.get("final-classification") or {})
        fc.update({"position": res["position"], "num-laps": res["laps"], "grid-position": res["grid"], "points": res["points"],
                   "num-pit-stops": res["pits"], "result-status": STATUS.get(res["status"], "INVALID"),
                   "best-lap-time-ms": res["best_ms"], "best-lap-time-str": ms_str(res["best_ms"]),
                   "total-race-time": res["total"], "total-race-time-str": ms_str(round(res["total"] * 1000)),
                   "penalties-time": res["penalty_s"], "num-penalties": res["penalties"], "num-tyre-stints": len(res["actual"]),
                   "tyre-stints-actual": [COMPOUND.get(x, str(x)) for x in res["actual"]],
                   "tyre-stints-visual": [VISUAL.get(x, str(x)) for x in res["visual"]], "tyre-stints-end-laps": res["ends"]})
        c["final-classification"] = fc
        ld = c.get("lap-data") or {}
        for k in list(ld):
            if isinstance(ld[k], (int, float)) and not isinstance(ld[k], bool):
                ld[k] = 0
        ld.update({"car-position": res["position"], "current-lap-num": res["laps"], "grid-position": res["grid"],
                   "result-status": STATUS.get(res["status"], "INVALID")})
        c["lap-data"] = ld
        c["car-setup"] = None
        c["warning-penalty-history"] = [e for e in sess.event_detail if e.get("code") == "PENA" and e.get("car") == i]
        c["tyre-set-history"], c["per-lap-info"], c["collisions"] = [], [], {}
        cars.append(c)
    out = copy.deepcopy(t)
    out["classification-data"] = cars
    info = out["session-info"]
    info.update({"track-id": sess.info.get("track", info.get("track-id")), "track-length": sess.info.get("track_length"),
                 "total-laps": sess.info.get("total_laps"), "session-type": "Race", "is-spectating": False,
                 "spectator-car-index": 255})
    out["position-history"] = [{"name": c["driver-name"], "team": c["team"], "driver-number": c["participant-data"]["race-number"],
                                "driver-position-history": [{"lap-number": 0, "position": c["final-classification"]["grid-position"]}]
                                + [{"lap-number": lap, "position": pos} for lap, pos in sorted(pos_at_lap.get(c["index"], {}).items()) if lap >= 2]
                                + [{"lap-number": c["final-classification"]["num-laps"], "position": c["final-classification"]["position"]}]}
                               for c in cars]
    fastest = min(cars, key=lambda c: c["final-classification"]["best-lap-time-ms"] or 1 << 30)
    out["records"] = {"fastest": {"lap": {"driver-index": fastest["index"], "lap-number": fastest["session-history"]["best-lap-time-lap-num"],
                                          "time": fastest["final-classification"]["best-lap-time-ms"], "driver-name": fastest["driver-name"],
                                          "team-id": fastest["team"], "time-str": fastest["final-classification"]["best-lap-time-str"]}},
                      "tyre-stats": {}}
    names = {c["index"]: c["driver-name"] for c in cars}
    out["overtakes"] = {"records": [{"overtaking-driver-name": names.get(e["a"]), "overtaking-driver-lap": None,
                                     "overtaken-driver-name": names.get(e["b"]), "overtaken-driver-lap": None, "overtake-id": n}
                                    for n, e in enumerate(x for x in sess.event_detail if x["code"] == "OVTK")]}
    saved = saved or datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    # Contacts as Pits n' Giggles lists them (unix time): incident_replays.offset() lines the race file's
    # clock up with the recording's from these, so the incidents and live steward calls find the race.
    from zoneinfo import ZoneInfo
    end = datetime.datetime.strptime(saved, "%Y-%m-%d %H:%M:%S").replace(tzinfo=ZoneInfo("Europe/Amsterdam")).timestamp()
    last_t = max([t for t in sess.field] or [0])
    base = end - last_t
    ticks = sorted(sess.field)

    def row(car, t):   # that car's lap data row nearest to session time t
        import bisect
        k = bisect.bisect_left(ticks, t)
        for j in (k, k - 1, k + 1, k - 2, k + 2):
            if 0 <= j < len(ticks) and car in sess.field[ticks[j]] and "lap" in sess.field[ticks[j]][car]:
                return sess.field[ticks[j]][car]
        return {}
    sev = {0: "LOW", 1: "MEDIUM"}
    rc = []
    for n, c in enumerate(sess.collisions):
        r = row(c["a"], c["t"]) or row(c["b"], c["t"])
        if not r.get("lap"):   # neither car in that tick: the lap the leader was on then
            import bisect
            tick = sess.field[ticks[max(0, min(len(ticks) - 1, bisect.bisect_left(ticks, c["t"])))]] if ticks else {}
            r = {"lap": max([x.get("lap") or 0 for x in tick.values()] or [1]) or 1}
        rc.append({"id": n, "lap-number": r.get("lap"), "timestamp": base + c["t"], "message-type": "COLLISION",
                   "involved-drivers": [c["a"], c["b"]], "lap-distance": r.get("lap_distance"), "segment-info": None,
                   "sector": f"S{r['sector']}" if r.get("sector") else None, "severity": sev.get(c["severity"], "HIGH"),
                   "driver-1-info": {"name": names.get(c["a"]), "team": None, "driver-number": None},
                   "driver-2-info": {"name": names.get(c["b"]), "team": None, "driver-number": None}})
    out["race-control"] = rc
    for o, e in zip(out["overtakes"]["records"], [x for x in sess.event_detail if x["code"] == "OVTK"]):
        o["overtaking-driver-lap"] = row(e["a"], e["t"]).get("lap") or 1
        o["overtaken-driver-lap"] = row(e["b"], e["t"]).get("lap") or 1
    out["speed-trap-records"], out["tyre-stint-history-v2"], out["custom-markers"] = [], [], []
    out["debug"] = {"session-uid": uid, "timestamp": f"{saved} W. Europe Standard Time", "timezone": "W. Europe Standard Time",
                    "utc-offset-seconds": 3600, "reason": "Rebuilt from the live server's recording (the racing PC never saved this race)",
                    "packet-count": 0, "file-name": ""}
    return out


if __name__ == "__main__":
    rec, template, dest = sys.argv[1:4]
    data = build(rec, template, sys.argv[4] if len(sys.argv) > 4 else None)
    data["debug"]["file-name"] = os.path.basename(dest)
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    for c in sorted(data["classification-data"], key=lambda c: c["track-position"]):
        fc = c["final-classification"]
        print(fc["position"], c["driver-name"], fc["result-status"], fc["total-race-time-str"], "best", fc["best-lap-time-str"],
              "grid", fc["grid-position"], "pts", fc["points"], "pen", fc["penalties-time"], "laps", [h["lap-time-str"] for h in c["session-history"]["lap-history-data"]])
