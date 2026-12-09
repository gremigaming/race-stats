"""SR before/after for a fix that is not live yet (.github/workflows/sr-preview.yml).

    python3 scripts/sr_preview_compare.py BEFORE_safety.json AFTER_safety.json [file substring ...]

Prints every driver whose SR moved, then the SR items of the named race files before and after.
"""
import json
import sys


def load(path):
    d = json.load(open(path, encoding="utf-8"))
    return {x["name"]: x for x in d.get("drivers", [])}


def items(driver, needles):
    """The driver's SR lines on the named race files: (file, total, [(points, text)])."""
    return [(x.get("file"), x.get("total"), [(i.get("pts"), i.get("text")) for i in x.get("items") or []])
            for x in driver.get("sessions") or [] if any(n in (x.get("file") or "") for n in needles)]


def main():
    before, after = load(sys.argv[1]), load(sys.argv[2])
    needles = sys.argv[3:]
    rows = []
    for name in sorted(set(before) | set(after)):
        b, a = before.get(name, {}), after.get(name, {})
        if b.get("sr") != a.get("sr") or b.get("races") != a.get("races"):
            rows.append((name, b.get("sr"), a.get("sr"), b.get("races"), a.get("races")))
    print(f"{len(rows)} drivers change")
    print(f"{'driver':28} {'SR now':>7} {'SR fixed':>8} {'races':>9}")
    for name, b, a, rb, ra in sorted(rows, key=lambda r: -abs((r[2] or 0) - (r[1] or 0))):
        print(f"{name:28} {b!s:>7} {a!s:>8} {rb!s:>4}->{ra!s:<4}")
    if needles:
        for name in sorted(set(before) | set(after)):
            ib, ia = items(before.get(name, {}), needles), items(after.get(name, {}), needles)
            if ib or ia:
                print(f"\n== {name}")
                for label, lst in (("now", ib), ("fixed", ia)):
                    for file, total, its in lst:
                        print(f"  {label:5} {file} total {total}")
                        for pts, text in its:
                            print(f"        {pts:>6} {text}")


if __name__ == "__main__":
    main()
