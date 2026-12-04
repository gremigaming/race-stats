"""One fixed id per incident (GreMi, 1 Dec 2026).

"I would give every incident a specific code, and make sure that incident linked to the code is always in
the incident viewer, on each of the drivers involved SR page and the staff page."

An incident id looks like 1128-SIL2-03: the race day (MMDD), the race (track code, R for a reverse layout,
the race number of a double header), the incident's number in that race (race order). A race's code and
every incident id are saved in grading/frozen-calls.json the moment the race is frozen and never change
after that; a race that is not frozen yet (the first 12 h) gets the same numbering from its current calls.

The id travels with the call: CACHE/verdicts/<race>.json (freeze_calls.py) -> league/incidents.json `id`
and every SR item's `inc.id` (safety_rating.py) -> incident viewer, SR page and staff page links (?id=).

The race itself is named by the game's session uid (`sid`, 16 hex digits, read from the recording): the
live server publishes the race under that uid, so the site finds the race without guessing from names.
"""
import gzip
import os
import re
import struct

TRACK = {
    "Abu_Dhabi": "ABU", "Austria": "AUT", "Baku": "BAK", "Brazil": "BRA", "Catalunya": "CAT", "Barcelona": "CAT",
    "Hungaroring": "HUN", "Imola": "IMO", "Jeddah": "JED", "Las_Vegas": "LVG", "Losail": "QAT", "Madrid": "MAD",
    "Melbourne": "MEL", "Mexico": "MEX", "Miami": "MIA", "Monaco": "MON", "Monza": "MZA", "Montreal": "CAN",
    "Sakhir": "BHR", "Bahrain": "BHR", "Shanghai": "CHN", "Silverstone": "SIL", "Singapore": "SIN", "Spa": "SPA",
    "Suzuka": "SUZ", "Texas": "USA", "Zandvoort": "ZAN",
}
FILE_RE = re.compile(r"^Race_(?:(\d+)_)?(.+?)_(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)_(\d\d)\.json$")


def race_code(file, taken=()):
    """'1128-SIL2' for Race_2_Silverstone_2026_11_28_17_01_39.json; a second race with the same code that
    day (Losail twice on 20 Nov) gets b, c, ..."""
    m = FILE_RE.match(os.path.basename(file))
    if not m:
        return None
    n, track = m.group(1), m.group(2).replace("_Just_in_case", "").replace("_Manual", "")
    rev = track.endswith("_Reverse")
    track = track[:-8] if rev else track
    code = f"{m.group(4)}{m.group(5)}-{TRACK.get(track, re.sub(r'[^A-Za-z]', '', track)[:3].upper())}{'R' if rev else ''}{n or ''}"
    out, k = code, 0
    while out in taken:
        k += 1
        out = code + "bcdefgh"[k - 1]
    return out


def number(incidents, code, keep=True):
    """Give every incident without an id the next number of its race (race order). Ids already there stay."""
    used = {i["id"] for i in incidents if keep and i.get("id")}
    nums = [int(x.rsplit("-", 1)[1]) for x in used if x.rsplit("-", 1)[-1].isdigit()]
    k = max(nums, default=0)
    changed = False
    for inc in sorted(incidents, key=lambda i: (i.get("t0") or 0, sorted(i.get("cars") or []))):
        if keep and inc.get("id"):
            continue
        k += 1
        inc["id"] = f"{code}-{k:02d}"
        changed = True
    return changed


HEADER = struct.Struct("<HBBBBBQfIIBB")
MAGIC = b"GMTEL1\n"


def raw_session_uid(path):
    """The game's session uid of a recording (.gmtel.gz), from its first record only."""
    try:
        with gzip.open(path, "rb") as f:
            data = f.read(len(MAGIC) + 3 + HEADER.size)
        if not data.startswith(MAGIC):
            return None
        return HEADER.unpack_from(data, len(MAGIC) + 3)[6]
    except (OSError, EOFError, struct.error):
        return None


# The game sometimes gives a later session the uid of an earlier one (3 Dec 2026: Monaco got Melbourne's
# uid). A uid that comes back for another track or session type is that uid mixed with how many times it
# came back, so every race keeps its own id. live/server.py (race-control-stats) does exactly the same.
UID_MIX = 0x9E3779B97F4A7C15
REC_NAME = re.compile(r"^(\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d)_(.+)_([A-Za-z]+)$")
_groups = {}


def derive_uid(raw, k):
    return raw if not k else raw ^ ((k * UID_MIX) & 0xFFFFFFFFFFFFFFFF)


def _reuse_index(path, raw):
    """How many times this uid already came back for another track/session before this recording."""
    d = os.path.dirname(os.path.abspath(path))
    if d not in _groups:
        g = {}
        for n in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            if n.endswith(".gmtel.gz"):
                u = raw_session_uid(os.path.join(d, n))
                if u is not None:
                    g.setdefault(u, []).append(n)
        _groups[d] = g
    names = _groups[d].get(raw) or []
    me = os.path.basename(path)
    if me not in names:
        names = sorted(names + [me])
    k, last = 0, None
    for n in names:
        m = REC_NAME.match(n.replace(".gmtel.gz", ""))
        kind = (m.group(2), m.group(3)) if m else (n, "")
        if last is not None and kind != last:
            k += 1
        last = kind
        if n == me:
            return k
    return 0


def session_uid(path):
    """The race's id on the live server and the site: the game's session uid (16 hex digits), made
    unique when the game reused it for a later session (see derive_uid)."""
    raw = raw_session_uid(path)
    if raw is None:
        return None
    return f"{derive_uid(raw, _reuse_index(path, raw)):016x}"


