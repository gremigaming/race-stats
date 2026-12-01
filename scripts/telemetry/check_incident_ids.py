#!/usr/bin/env python3
"""Build check: one incident, one id, the same call everywhere (GreMi, 1 Dec 2026).

"If the incidents don't match then the whole system doesn't work." Every incident of a judged race has one
fixed id (scripts/telemetry/incident_ids.py). This checks, on the files the build just wrote:

- every incident in league/incidents.json (incident viewer, staff page) has an id, no id is used twice
- every contact on a driver's SR page (league/safety.json) points at one of those ids, in the same race
- that driver's points and severity on the SR page are the incident's points and severity for that driver
  (a staff change shows on both sides, so it is no exception)
- the race of every incident is named by its session uid (the live server's race id), so the viewer finds it
- no touch shows a 'racing incident' row next to a fault call on the same two cars

    python3 scripts/telemetry/check_incident_ids.py [--league public/league] [--strict]

Writes <league>/id-check.json and a summary (GitHub step summary + ::warning lines). --strict: exit 1 on a problem.
"""
import argparse
import collections
import json
import os
import re
import sys

SEV = re.compile(r"severity (\d+)/10")


def sev_of(text):
    m = SEV.search(text or "")
    return int(m.group(1)) if m else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--league", default=os.path.join("public", "league"))
    ap.add_argument("--strict", action="store_true")
    a = ap.parse_args()
    incs = json.load(open(os.path.join(a.league, "incidents.json")))["incidents"]
    safety = json.load(open(os.path.join(a.league, "safety.json")))
    problems = collections.defaultdict(list)
    by_id = {}
    for i in incs:
        iid = i.get("id") or (i.get("inc") or {}).get("id")
        if not iid:
            problems["incident without an id"].append(f"{i['file']} lap {i.get('lap')} {' & '.join(i.get('names') or [])}")
            continue
        if iid in by_id:
            problems["id used twice"].append(iid)
        by_id[iid] = i
        if not i.get("sid"):
            problems["race without a session uid"].append(iid)
        for s in i.get("steps") or []:
            if not s.get("fault") and any(o.get("fault") and set(o["cars"]) == set(s["cars"]) and abs(o["dt"] - s["dt"]) < 0.3
                                          for o in i["steps"]):
                problems["'racing incident' row next to a fault call"].append(iid)
                break
    sr_items = 0
    for d in safety.get("drivers") or []:
        for s in d.get("sessions") or []:
            for it in s.get("items") or []:
                if it.get("cat") != "contact" or not it.get("inc"):
                    continue
                sr_items += 1
                iid = it["inc"].get("id")
                where = f"{d['name']}: {s['file']} lap {it.get('lap')}"
                if not iid:
                    problems["SR contact without an incident id"].append(where)
                    continue
                inc = by_id.get(iid)
                if inc is None:
                    problems["SR contact whose id is not in the incident list"].append(f"{iid} ({where})")
                    continue
                if inc["file"] != s["file"]:
                    problems["SR contact in another race than its incident"].append(f"{iid} ({where})")
                line = (inc.get("lines") or {}).get(d["name"])
                if line is None:
                    problems["SR driver not in the incident"].append(f"{iid} ({where})")
                    continue
                if abs(float(line[0]) - float(it["pts"])) > 0.01:
                    problems["SR points differ from the incident"].append(f"{iid} {d['name']}: SR {it['pts']} vs incident {line[0]}")
                if sev_of(it.get("text")) != sev_of(line[1]):
                    problems["SR severity differs from the incident"].append(
                        f"{iid} {d['name']}: SR {sev_of(it.get('text'))} vs incident {sev_of(line[1])}")
    out = {"incidents": len(incs), "with_id": len(by_id), "sr_contacts": sr_items,
           "problems": {k: v[:200] for k, v in problems.items()}, "counts": {k: len(v) for k, v in problems.items()}}
    with open(os.path.join(a.league, "id-check.json"), "w") as fh:
        json.dump(out, fh, indent=1)
    lines = [f"Incident ids: {len(by_id)} of {len(incs)} incidents have an id, {sr_items} SR contacts checked"]
    for k, v in problems.items():
        lines.append(f"- {k}: {len(v)} (e.g. {v[0]})")
        print(f"::warning::{k}: {len(v)} (e.g. {v[0]})")
    if not problems:
        lines.append("- every SR contact matches its incident (id, race, points, severity)")
    print("\n".join(lines))
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as fh:
            fh.write("\n".join(lines) + "\n")
    if a.strict and problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
