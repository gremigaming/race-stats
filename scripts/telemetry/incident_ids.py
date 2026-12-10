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
import datetime
import gzip
import json
import os
import re
import struct
import urllib.request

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


# The count above only sees the recordings that reached the release. When the PC dropped one (9 Dec 2026:
# Spa reused Melbourne's uid and the recorder threw it away, then Singapore reused it again) the count is one
# short and a race takes another race's id. The live server saw every session, so its race list decides:
# pins first (races/session-uids.json), then the live index (same uid family, track and session, nearest
# start), then the count. build-league-data.mjs liveUid() does the same.
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PINS_FILE = os.path.join(ROOT, "races", "session-uids.json")
LIVE_INDEX_URL = os.environ.get("LIVE_INDEX_URL", "https://replays.gremigaming.com/index.json")
_pins = None
_live = None


def _pinned():
    global _pins
    if _pins is None:
        try:
            with open(PINS_FILE, encoding="utf-8") as f:
                _pins = json.load(f).get("recordings") or {}
        except (OSError, ValueError):
            _pins = {}
    return _pins


def _live_races(cache_dir):
    """The live server's race list; a copy is kept next to the recordings for runs without network."""
    global _live
    if _live is not None:
        return _live
    copy = os.path.join(cache_dir, "live-index.json")
    races = None
    try:
        req = urllib.request.Request(LIVE_INDEX_URL, headers={"User-Agent": "gridmi-build/1"})
        with urllib.request.urlopen(req, timeout=15) as r:
            races = json.load(r).get("races")
        if isinstance(races, list):
            try:
                with open(copy, "w", encoding="utf-8") as f:
                    json.dump({"races": races}, f)
            except OSError:
                pass
    except Exception:  # noqa: BLE001 - offline or server down: use the last copy
        races = None
    if not isinstance(races, list):
        try:
            with open(copy, encoding="utf-8") as f:
                races = json.load(f).get("races")
        except (OSError, ValueError):
            races = None
    _live = races if isinstance(races, list) else []
    return _live


def _norm_track(t):
    return re.sub(r"[^a-z0-9]", "", (t or "").lower())


def _rec_start_utc(stem):
    m = REC_NAME.match(stem)
    if not m:
        return None, None, None
    try:
        from zoneinfo import ZoneInfo
        local = datetime.datetime.strptime(m.group(1), "%Y-%m-%d_%H-%M-%S").replace(tzinfo=ZoneInfo("Europe/Amsterdam"))
    except Exception:  # noqa: BLE001
        return None, None, None
    return local.astimezone(datetime.timezone.utc), m.group(2), m.group(3)


def live_uid(raw, track, kind, start_utc, races, before_s=40 * 60, after_s=15 * 60):
    """The live server's id for a session of this uid family, track and kind that started near start_utc."""
    if kind and not kind.lower().startswith("race"):
        return None
    family = {f"{derive_uid(raw, k):016x}" for k in range(0, 32)}
    best, gap = None, None
    for r in races:
        if r.get("uid") not in family or _norm_track(r.get("track")) != _norm_track(track):
            continue
        try:
            t = datetime.datetime.fromisoformat(str(r.get("started")).replace("Z", "+00:00"))
        except ValueError:
            continue
        d = (t - start_utc).total_seconds()  # live start minus recording start: about 0..+1 min
        if -before_s <= d <= after_s and (gap is None or abs(d) < gap):
            best, gap = r["uid"], abs(d)
    return best


def session_uid(path):
    """The race's id on the live server and the site: the game's session uid (16 hex digits), made
    unique when the game reused it for a later session (see derive_uid)."""
    raw = raw_session_uid(path)
    if raw is None:
        return None
    stem = os.path.basename(path).replace(".gmtel.gz", "")
    pin = _pinned().get(stem)
    if pin:
        return pin
    k = _reuse_index(path, raw)
    start, track, kind = _rec_start_utc(stem)
    if start is not None:
        # only ask the live server about a uid family it can have mixed (one that came back)
        d = os.path.dirname(os.path.abspath(path))
        if k or len({n for n in (_groups.get(d, {}).get(raw) or [])}) > 1:
            found = live_uid(raw, track, kind, start, _live_races(d))
            if found:
                return found
    return f"{derive_uid(raw, k):016x}"


