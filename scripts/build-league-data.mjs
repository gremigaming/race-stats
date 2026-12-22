// Turns the race files in races/ into the static data the site loads:
// public/league/index.json and public/league/sessions/<file>.json.
// Fields nobody needs on a public site (platform, network slot) are dropped.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const SRC = process.env.LEAGUE_RACES_DIR || "races";
// The live publisher supplies recently uploaded race saves as an overlay while
// the sparse source checkout catches up. Prefer the overlay for duplicate names.
const SOURCES = [process.env.LEAGUE_EXTRA_RACES_DIR, SRC].filter((p) => p && existsSync(p));
const OUT = process.env.LEAGUE_OUT_DIR || join("public", "league");
// Shown first when a visitor hasn't picked a driver yet
const DEFAULT_DRIVER = "ttv/gremi_gaming";

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".json") ? [join(dir, e.name)] : [],
  );
}

function dateKey(name) {
  const m = name.match(/(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})_(\d{2})\.json$/);
  return m ? m.slice(1).join("") : "";
}

// Drivers who changed their online name: races/aliases.json maps an old name
// to the current one, so all their races land on one profile.
const norm = (n) => n.replace(/[\s\u00a0]+/g, " ").trim().toLowerCase();
let aliases = new Map();
try {
  const raw = JSON.parse(readFileSync(join(SRC, "aliases.json"), "utf8"));
  aliases = new Map(Object.entries(raw).map(([from, to]) => [norm(from), to]));
} catch {
  // no aliases file
}
// Staff corrections from the staff page (races/corrections.json): name links
// ("alias", "split"), result fixes ("result") and kicks ("kick"). The SR ones
// are applied in scripts/safety_rating.py.
let changes = [];
try {
  changes = JSON.parse(readFileSync(join(SRC, "corrections.json"), "utf8")).changes ?? [];
} catch {
  // no corrections yet
}
for (const c of changes) {
  if (c.type === "alias" && c.from && c.to) aliases.set(norm(c.from), c.to);
  if (c.type === "split" && c.from) aliases.delete(norm(c.from));
}
// Christmas races (GreMi, 22 Dec 2026): fun races that never count. Two kinds of entries in
// corrections.json, both from the GridMi app: "mode" is the switch (every session saved after its
// time runs in that mode, until the next switch) and "race-mode" sets the mode of some files by hand
// (the newest entry wins). Christmas sessions go to league/christmas/ and index.json "christmas"
// instead of league/sessions/ and "files", so everything that rates or ranks drivers (SR, performance
// rating, prizes, awards, standings, the steward's calls) never sees them.
const CHRISTMAS = "christmas";
const modeSwitches = changes
  .filter((c) => c.type === "mode" && Date.parse(c.at) > 0)
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  .map((c) => ({ from: amsterdam(Date.parse(c.at)).replace(/\D/g, ""), mode: c.mode }));
const modeByFile = new Map();
for (const c of changes.filter((c) => c.type === "race-mode")) for (const f of c.files ?? []) modeByFile.set(f, c.mode);
const raceMode = (name) => modeByFile.get(name) ?? modeSwitches.filter((m) => dateKey(name) >= m.from).at(-1)?.mode ?? "normal";
const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const OUT_STATUSES = ["DISQUALIFIED", "DID_NOT_FINISH", "RETIRED", "NOT_CLASSIFIED"];

// Applies the staff's result fixes for one file: a time penalty (seconds,
// re-sorts the finishers by race time), a new status (DSQ or DNF go to the
// back) or a new position. Cars are matched by their index in the file.
function fixResults(name, data) {
  const fixes = changes.filter((c) => c.type === "result" && c.file === name);
  if (!fixes.length) return;
  const rows = data["classification-data"].filter((d) => d["final-classification"]);
  const byCar = new Map(rows.map((d) => [d.index, d]));
  const hadPoints = rows.some((d) => d["final-classification"].points > 0);
  let resort = false;
  for (const f of fixes) {
    const fc = byCar.get(f.car)?.["final-classification"];
    if (!fc) continue;
    if (f.kind === "time") {
      fc["penalties-time"] = (fc["penalties-time"] ?? 0) + Number(f.value);
      fc["num-penalties"] = (fc["num-penalties"] ?? 0) + 1;
      resort = true;
    } else if (f.kind === "status") {
      fc["result-status"] = f.value;
      resort = true;
    }
  }
  let order = [...rows].sort((a, b) => a["final-classification"].position - b["final-classification"].position);
  if (resort) {
    const out = (d) => OUT_STATUSES.includes(d["final-classification"]["result-status"]);
    const time = (d) => d["final-classification"]["total-race-time"] + (d["final-classification"]["penalties-time"] ?? 0);
    const laps = (d) => d["final-classification"]["num-laps"] ?? 0;
    order = [
      ...order.filter((d) => !out(d)).sort((a, b) => laps(b) - laps(a) || time(a) - time(b)),
      ...order.filter(out),
    ];
  }
  for (const f of fixes) {
    if (f.kind !== "position") continue;
    const d = byCar.get(f.car);
    if (!d) continue;
    order.splice(order.indexOf(d), 1);
    order.splice(Math.max(0, Math.min(order.length, Number(f.value) - 1)), 0, d);
  }
  order.forEach((d, i) => {
    const fc = d["final-classification"];
    fc.position = i + 1;
    d["track-position"] = i + 1;
    if (hadPoints) fc.points = OUT_STATUSES.includes(fc["result-status"]) ? 0 : (POINTS[i] ?? 0);
  });
  console.log(`staff result fixes: ${name} (${fixes.length})`);
}
// Kicks: a driver the staff removed from the lobby disappears from those
// sessions for everyone: their result, and every contact, penalty, overtake
// and record that involves their car. The untouched session is kept in
// .cache/kicked/ so the safety rating can still charge the kicked driver for
// their own incidents.
const KICKED_DIR = join(process.env.LEAGUE_CACHE_DIR || ".cache", "kicked");
function kickCars(name, data) {
  const cars = new Set(
    changes.filter((c) => c.type === "kick").flatMap((c) => c.cars ?? []).filter((k) => k.file === name).map((k) => Number(k.car)),
  );
  const rows = data["classification-data"];
  const gone = rows.filter((d) => cars.has(d.index));
  if (!gone.length) return;
  mkdirSync(KICKED_DIR, { recursive: true });
  writeFileSync(join(KICKED_DIR, name), JSON.stringify(data));
  const names = new Set(gone.flatMap((d) => [d["driver-name"], d["participant-data"]?.name].filter(Boolean)));
  const hit = (m) =>
    (m["involved-drivers"] ?? []).some((i) => cars.has(i)) ||
    ["vehicle-index", "other-vehicle-index", "overtaker-index", "overtaken-index", "driver-index"].some((k) => cars.has(m[k]));
  const pairHit = (p) => cars.has(p["driver-1-index"]) || cars.has(p["driver-2-index"]);
  const hadPoints = rows.some((d) => d["final-classification"]?.points > 0);
  data["classification-data"] = rows.filter((d) => !cars.has(d.index));
  if (Array.isArray(data["race-control"])) data["race-control"] = data["race-control"].filter((m) => !hit(m));
  for (const d of data["classification-data"]) {
    if (Array.isArray(d["race-control"])) d["race-control"] = d["race-control"].filter((m) => !hit(m));
    const col = d.collisions;
    if (col && Array.isArray(col["collision-pairs"])) {
      col["collision-pairs"] = col["collision-pairs"].filter((p) => !pairHit(p));
      const most = Math.max(0, ...col["collision-pairs"].map((p) => p["num-collisions"] ?? 0));
      col["most-collided-pairs"] = {
        count: most,
        "collision-pairs": col["collision-pairs"].filter((p) => most && p["num-collisions"] === most).map(({ collisions, "num-collisions": _, ...p }) => p),
      };
    }
  }
  const byName = (key) => (x) => !names.has(x[key]);
  if (Array.isArray(data["position-history"])) data["position-history"] = data["position-history"].filter(byName("name"));
  if (Array.isArray(data["speed-trap-records"])) data["speed-trap-records"] = data["speed-trap-records"].filter(byName("name"));
  if (Array.isArray(data["tyre-stint-history-v2"])) data["tyre-stint-history-v2"] = data["tyre-stint-history-v2"].filter((x) => !cars.has(x.index) && !names.has(x.name));
  if (Array.isArray(data.overtakes?.records))
    data.overtakes.records = data.overtakes.records.filter((o) => !names.has(o["overtaking-driver-name"]) && !names.has(o["overtaken-driver-name"]));
  const fastest = data.records?.fastest;
  if (fastest) for (const k of Object.keys(fastest)) if (cars.has(fastest[k]?.["driver-index"])) delete fastest[k];
  // the others move up: same order, positions and points worked out again
  const classified = data["classification-data"].filter((d) => d["final-classification"]);
  classified.sort((a, b) => a["final-classification"].position - b["final-classification"].position);
  classified.forEach((d, i) => {
    const fc = d["final-classification"];
    fc.position = i + 1;
    d["track-position"] = i + 1;
    if (hadPoints) fc.points = OUT_STATUSES.includes(fc["result-status"]) ? 0 : (POINTS[i] ?? 0);
  });
  console.log(`staff kicks: ${name} (${gone.map((d) => d["driver-name"]).join(", ")})`);
}
const renameDrivers = (value) => {
  if (Array.isArray(value)) return value.map(renameDrivers);
  if (value && typeof value === "object") {
    for (const k of Object.keys(value)) value[k] = renameDrivers(value[k]);
    return value;
  }
  if (typeof value === "string" && aliases.size) return aliases.get(norm(value)) ?? value;
  return value;
};

// An AI car or a hidden name, from the game's own flags (a name ending in "#13" can be a real
// driver's name). A human who drops out turns ai-controlled but keeps driver id 255/65535.
function isBotCar(d) {
  const p = d["participant-data"];
  if (!p) return / #\d+$/.test((d["driver-name"] ?? "").replace(/[\s\u00a0]+/g, " ").trim());
  return p["show-online-names"] === false || (p["ai-controlled"] && ![255, 65535].includes(p["driver-id"]));
}

// Game AI drivers carry real F1 names (NORRIS, PÉREZ...). Give them the same
// "Team #number" name as the other AI cars so they never show up as drivers.
// A human who drops out also turns ai-controlled, but keeps driver id 255/65535.
function renameAiCars(data) {
  const map = new Map();
  for (const d of data["classification-data"]) {
    const p = d["participant-data"];
    const name = d["driver-name"] ?? "";
    if (!p?.["ai-controlled"] || [255, 65535].includes(p["driver-id"]) || / #\d+$/.test(name)) continue;
    map.set(name, `${d.team ?? "AI"} #${p["race-number"]}`);
  }
  if (!map.size) return;
  const swap = (v) => {
    if (Array.isArray(v)) return v.map(swap);
    if (v && typeof v === "object") {
      for (const k of Object.keys(v)) v[k] = swap(v[k]);
      return v;
    }
    return typeof v === "string" && map.has(v) ? map.get(v) : v;
  };
  swap(data);
}

rmSync(OUT, { recursive: true, force: true });
rmSync(KICKED_DIR, { recursive: true, force: true });
mkdirSync(join(OUT, "sessions"), { recursive: true });

// A "Manual" save is written by hand, often hours after the race (even the
// next day). Name it after the race's own last event instead, in Dutch time
// like the automatic saves, so it lands in the right stream.
function realName(name, data) {
  const m = name.match(/^(.+?)_Manual_\d{4}_\d{2}_\d{2}_\d{2}_\d{2}_\d{2}\.json$/);
  const last = Math.max(...(data["race-control"] ?? []).map((e) => e.timestamp ?? 0));
  if (!m || !(last > 0)) return name;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(last * 1000)).map((x) => [x.type, x.value]),
  );
  return `${m[1]}_${p.year}_${p.month}_${p.day}_${p.hour}_${p.minute}_${p.second}.json`;
}

// Hidden-name players (GreMi 2026-10-09): within one stream (sessions less
// than 3 h apart), when a hidden car stops showing up and a named driver with
// the same race number + nationality + platform shows up after it, they turned
// their name on, so the hidden sessions get their name as if they were always
// named. Never across streams, never the default combo (#2, Unspecified),
// never when the combo is ambiguous. Every merge is listed in
// league/merges.json for the staff page; an "unmerge" correction undoes one.
const STREAM_GAP = 3 * 60 * 60 * 1000;
const unmerged = new Set(changes.filter((c) => c.type === "unmerge").map((c) => c.merge));
const fileTime = (name) => {
  const k = dateKey(name);
  return k ? Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), +k.slice(8, 10), +k.slice(10, 12)) : 0;
};
function carsOf(data) {
  return data["classification-data"].flatMap((d) => {
    const p = d["participant-data"];
    if (!p || p["ai-controlled"]) return [];
    // the shared default (#2, Unspecified) never links sessions; only the classification screen names it
    const shared = p["race-number"] === 2 && (p.nationality ?? "Unspecified") === "Unspecified";
    const hidden = p["show-online-names"] === false;
    const name = renameDrivers(d["driver-name"] ?? "");
    if (!hidden && !name) return [];   // AI cars are gone above; "ERC | Samy #13" is a real name
    return [{ index: d.index, name, hidden, shared, combo: `${p["race-number"]}|${p.nationality}|${p.platform}`,
      seat: p["network-id"] == null ? null : `${p["network-id"]}|${p["race-number"]}|${d.team}`,
      // the lobby seat alone (no race number or team): stays the same when the lobby switches series
      lobby: p["network-id"] == null || p.platform === "Unknown" ? null : `${p["network-id"]}|${p.nationality}|${p.platform}` }];
  });
}
const bestLaps = (data) =>
  Object.fromEntries(data["classification-data"].map((d) => [d.index, d["final-classification"]?.["best-lap-time-ms"] ?? 0]));
// every car slot, AI too: a player who left mid-race shows his real name on the AI that took over
const slotsOf = (data) =>
  Object.fromEntries(data["classification-data"].map((d) => {
    const p = d["participant-data"] ?? {};
    return [d.index, { number: p["race-number"] ?? null, team: d.team ?? null, ai: !!p["ai-controlled"], net: p["network-id"] ?? null,
      hidden: p["show-online-names"] === false, name: renameDrivers(d["driver-name"] ?? "") }];
  }));
const raceNumbers = (data) =>
  Object.fromEntries(data["classification-data"].map((d) => [d.index, d["participant-data"]?.["race-number"] ?? null]));
// "2026-11-03_00-25-04_Brazil_Race.gmcls" -> ms, on the same clock as fileTime()
const captureTime = (asset) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})/.exec(asset ?? "");
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : 0;
};

// Classification screen (GreMi 2026-11-02: racing in his lobbies means your
// identity is recorded, hidden name or not). After each race the racing PC reads
// the final classification screen (uploader/ClassificationCapture.ps1), and
// scripts/telemetry/classification_ocr.py ties every screen row to a car and
// writes .cache/classification.json (never committed or published). A capture
// belongs to the race file whose cars have the same best laps. A hidden car
// takes the name read for it when that name is a known driver (close spelling),
// or when most screenshots read the same new name. Within the stream the name
// also goes to that car's other sessions (same race number + nationality +
// platform, not the shared default). Listed in league/merges.json like every
// merge; staff "unmerge" undoes it.
const captureOf = new Map(); // race file -> game session uid of its classification capture
const OCR_FILE = process.env.CLASSIFICATION_FILE || join(process.env.LEAGUE_CACHE_DIR || ".cache", "classification.json");
const ocrCaptures = existsSync(OCR_FILE) ? (JSON.parse(readFileSync(OCR_FILE, "utf8")).captures ?? []) : [];
const ocrKey = (s) => s.toUpperCase().replace(/0/g, "O").replace(/[|1L]/g, "I").replace(/[^A-Z0-9]/g, ""); // same as norm() in classification_ocr.py
function likeness(a, b) {
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
function linkedFile(c) {
  if (c._file !== undefined) return c._file;
  const t0 = captureTime(c.asset);
  const fits = firstPass.filter((s) => {
    const dt = fileTime(s.name) - t0;
    const numbered = Object.entries(s.numbers).filter(([, n]) => n != null);
    const nums = numbered.filter(([ix, n]) => c.cars?.[ix]?.race_number === n).length;
    return /^Race_/.test(s.name) && dt >= 0 && dt <= 30 * 60 * 1000 && numbered.length >= 4 && nums >= 0.8 * numbered.length;
  });
  fits.sort((a, b) => fileTime(a.name) - fileTime(b.name));
  c._file = fits[0]?.name ?? null;
  return c._file;
}
function screenNames(stream, known) {
  const found = []; // {i, file, index, name, read, votes}
  stream.forEach((s, i) => {
    const hidden = s.cars.filter((c) => c.hidden);
    const withLap = Object.entries(s.bests).filter(([, ms]) => ms > 0);
    const numbered = Object.entries(s.numbers).filter(([, n]) => n != null);
    const cap = ocrCaptures.find((c) => {
      const same = withLap.filter(([ix, ms]) => c.cars?.[ix]?.best_ms === ms).length;
      if (withLap.length >= 3 && same >= Math.max(3, 0.75 * withLap.length)) return true;
      // no results packet in the capture (it ended first): the first race file saved after the
      // recording started (within 30 min) with the same race numbers in the same car slots
      return !c.has_results && linkedFile(c) === s.name;
    });
    if (!cap) return;
    if (cap.session_uid) captureOf.set(s.name, cap.session_uid);
    if (!hidden.length) return;
    const present = new Set(s.cars.filter((c) => !c.hidden).map((c) => c.name.toLowerCase()));
    for (const c of hidden) {
      const e = cap.cars[c.index];
      if (!e?.ocr) continue;
      const key = ocrKey(e.ocr);
      let best = null, score = 0;
      for (const k of known) {
        const v = likeness(key, ocrKey(k));
        if (v > score) [best, score] = [k, v];
      }
      // races/aliases.json applies to screen names too (GreMi 1 Dec 2026: "Jessey_ll" / "Jessey__11")
      const name = renameDrivers(score >= 0.85 ? best
        : e.votes >= 2 && e.votes / e.seen >= 0.5 && key.length >= 3 ? e.ocr : null);
      if (!name || present.has(name.toLowerCase())) continue;
      found.push({ i, file: s.name, index: c.index, name, read: e.ocr, votes: `${e.votes}/${e.seen}`, combo: c.shared ? null : c.combo });
    }
  });
  // one driver, one spelling: a new name read a little differently in another race of the stream
  // ("NWEER-BT" / "ONWEER-BT") takes the spelling most screenshots agreed on (then the longer one)
  const isNew = (f) => !known.some((k) => k.toLowerCase() === f.name.toLowerCase());
  const weight = new Map();
  for (const f of found) if (isNew(f)) weight.set(f.name, (weight.get(f.name) ?? 0) + Number(f.votes.split("/")[0]));
  const spellings = [...weight.keys()].sort((a, b) => weight.get(b) - weight.get(a) || b.length - a.length);
  for (const f of found) {
    if (!isNew(f)) continue;
    const to = spellings.find((n) => likeness(ocrKey(n), ocrKey(f.name)) >= 0.85);
    if (to && to !== f.name) f.name = to;
  }
  // the same car (combo) in the stream's other sessions, when the screen gave it one name only
  const byCombo = new Map();
  for (const f of found) if (f.combo) byCombo.set(f.combo, [...(byCombo.get(f.combo) ?? []), f]);
  const out = [...found];
  for (const [combo, fs] of byCombo) {
    const names = new Set(fs.map((f) => f.name.toLowerCase()));
    if (names.size !== 1) continue;
    stream.forEach((s, i) => {
      const same = s.cars.filter((c) => c.hidden && !c.shared && c.combo === combo);
      if (same.length !== 1 || out.some((f) => f.i === i && f.index === same[0].index)) return;
      if (s.cars.some((c) => !c.hidden && c.name.toLowerCase() === fs[0].name.toLowerCase())) return;
      out.push({ ...fs[0], i, file: s.name, index: same[0].index, linked: true });
    });
  }
  return out;
}
function findMerges(sessions) {
  sessions.sort((a, b) => fileTime(a.name) - fileTime(b.name));
  const streams = [];
  for (const s of sessions) {
    const last = streams.at(-1);
    if (last && fileTime(s.name) - fileTime(last.at(-1).name) <= STREAM_GAP) last.push(s);
    else streams.push([s]);
  }
  const merges = new Map(); // file -> Map(car index -> name)
  const list = [];
  // Names a screen read can snap to (close spelling): every name the telemetry shows, the
  // targets of races/aliases.json, real names the game showed on a hidden car (the AI that took
  // over a leaver), and every name the screen gave in an earlier stream. A driver who always
  // hides his name ("[PRA] SamSam", read "[PRAI samsam") otherwise got a new spelling, and a new
  // driver, in every stream (GreMi 9 Dec 2026).
  const known = [...new Set(sessions.flatMap((s) => s.cars.filter((c) => !c.hidden).map((c) => c.name)))];
  const addKnown = (name) => {
    if (name && !known.some((k) => norm(k) === norm(name))) known.push(name.replace(/[\s\u00a0]+/g, " ").trim());
  };
  for (const name of aliases.values()) addKnown(name);
  for (const s of sessions)
    for (const r of Object.values(s.slots)) if (r.hidden && r.name && r.name !== `${r.team} #${r.number}`) addKnown(r.name);
  for (const stream of streams) {
    const day = stream[0].name.match(/(\d{4})_(\d{2})_(\d{2})_\d{2}_\d{2}_\d{2}\.json$/).slice(1).join("-");
    const byName = new Map();
    for (const f of screenNames(stream, known)) byName.set(f.name, [...(byName.get(f.name) ?? []), f]);
    for (const name of byName.keys()) if (!unmerged.has(`${day}|${name.toLowerCase()}|screen`)) addKnown(name);
    for (const [to, fs] of byName) {
      const id = `${day}|${to.toLowerCase()}|screen`;
      const entry = { id, day, name: to, car: "classification screen", source: "screen",
        read: [...new Set(fs.filter((f) => !f.linked).map((f) => `${f.read} (${f.votes})`))],
        hidden: [...new Set(fs.map((f) => stream[f.i].cars.find((c) => c.index === f.index)?.name).filter(Boolean))],
        files: [...new Set(fs.map((f) => f.file))], off: unmerged.has(id) };
      list.push(entry);
      if (entry.off) continue;
      for (const f of fs) {
        if (!merges.has(f.file)) merges.set(f.file, new Map());
        merges.get(f.file).set(f.index, to);
      }
    }
    // A hidden car in the qualifying right before a race on the same track (same lobby: same car
    // slot, race number and team) is the driver the race named: by the screen, or by the AI that
    // took over when he left (the game then shows his name). Works for the shared #2 too.
    stream.forEach((q, qi) => {
      if (!/Qualifying/i.test(q.name)) return;
      const race = stream.slice(qi + 1).find((s) => /^Race_/.test(s.name) && s.track === q.track);
      if (!race || stream.slice(qi + 1, stream.indexOf(race)).some((s) => s.track !== q.track && /^Race_/.test(s.name))) return;
      for (const [ix, slot] of Object.entries(q.slots)) {
        if (!slot.hidden || slot.ai || merges.get(q.name)?.has(Number(ix))) continue;
        const r = race.slots[ix];
        if (!r || r.number !== slot.number || r.team !== slot.team) continue;
        const to = merges.get(race.name)?.get(Number(ix)) ?? (r.ai && r.hidden && r.name && !/#\d+$/.test(r.name) ? r.name : null);
        if (!to || q.cars.some((c) => !c.hidden && c.name.toLowerCase() === to.toLowerCase())) continue;
        const id = `${day}|${to.toLowerCase()}|qualifying`;
        let entry = list.find((e) => e.id === id);
        if (!entry) list.push(entry = { id, day, name: to, car: "same car in the race", hidden: [], files: [], off: unmerged.has(id) });
        if (!entry.hidden.includes(slot.name)) entry.hidden.push(slot.name);
        entry.files.push(q.name);
        if (entry.off) continue;
        if (!merges.has(q.name)) merges.set(q.name, new Map());
        merges.get(q.name).set(Number(ix), to);
      }
    });
    const combos = new Map();
    stream.forEach((s, i) =>
      s.cars.forEach((c) => {
        if (c.shared || (c.hidden && merges.get(s.name)?.has(c.index))) return;
        if (!combos.has(c.combo)) combos.set(c.combo, []);
        combos.get(c.combo).push({ ...c, i, file: s.name });
      }),
    );
    for (const [combo, seen] of combos) {
      const hidden = seen.filter((c) => c.hidden);
      const named = seen.filter((c) => !c.hidden);
      const names = new Set(named.map((c) => c.name.toLowerCase()));
      if (!hidden.length || names.size !== 1) continue;
      const perSession = new Map();
      for (const c of seen) perSession.set(c.i, (perSession.get(c.i) ?? 0) + 1);
      if ([...perSession.values()].some((n) => n > 1)) continue; // two of them in one session
      if (Math.max(...hidden.map((c) => c.i)) > Math.min(...named.map((c) => c.i))) continue;
      const to = named.at(-1).name;
      const [number, nationality, platform] = combo.split("|");
      const id = `${day}|${to.toLowerCase()}`;
      const entry = { id, day, name: to, car: `#${number} ${nationality} ${platform}`, hidden: [...new Set(hidden.map((c) => c.name))],
        files: hidden.map((c) => c.file), off: unmerged.has(id) };
      list.push(entry);
      if (entry.off) continue;
      for (const c of hidden) {
        if (!merges.has(c.file)) merges.set(c.file, new Map());
        merges.get(c.file).set(c.index, to);
      }
    }
  }
  // LINK_V2 seat link (30 Nov 2026): a hidden car keeps its lobby seat (network id) for the whole stream.
  // When that seat, with the same race number and team, shows ONE name in another session of the stream,
  // the hidden car is that driver. Needed when the game reports the platform as "Unknown" in one session
  // (11 Nov Bahrain: hidden McLaren #3 = Xx_Y0U5_xX81, named at Silverstone 20 min later in the same seat).
  // From November 2026 only (the re-judged month); older months would rename ~200 more hidden sessions,
  // GreMi decides on those separately (SEAT_LINK_FROM=2026-01-01 to try it).
  const seatFrom = Date.parse(`${process.env.SEAT_LINK_FROM || "2026-11-01"}T00:00:00Z`);
  if (process.env.LINK_V2 === "1") {
    for (const stream of streams) {
      if (fileTime(stream[0].name) < seatFrom) continue;
      const day = stream[0].name.match(/(\d{4})_(\d{2})_(\d{2})_\d{2}_\d{2}_\d{2}\.json$/).slice(1).join("-");
      // names a seat shows: a visible human, or the AI that took over from a player who left (the game
      // then shows his real name, like the qualifying rule above)
      const seats = new Map();
      for (const s of stream) for (const sl of Object.values(s.slots)) {
        const shown = sl.ai ? sl.hidden && sl.name && !/#\d+$/.test(sl.name) : !sl.hidden && sl.name;
        if (!shown || sl.net == null) continue;
        const seat = `${sl.net}|${sl.number}|${sl.team}`;
        if (!seats.has(seat)) seats.set(seat, new Set());
        seats.get(seat).add(sl.name);
      }
      for (const s of stream) for (const c of s.cars) {
        if (!c.hidden || c.shared || !c.seat || merges.get(s.name)?.has(c.index)) continue;
        const names = [...new Set([...(seats.get(c.seat) ?? [])].map((n) => n.toLowerCase()))];
        if (names.length !== 1) continue;
        const to = [...seats.get(c.seat)][0];
        if (s.cars.some((x) => !x.hidden && x.name.toLowerCase() === names[0])) continue;
        if ([...(merges.get(s.name)?.values() ?? [])].some((n) => n.toLowerCase() === names[0])) continue;
        const id = `${day}|${names[0]}|seat`;
        let entry = list.find((e) => e.id === id);
        if (!entry) list.push(entry = { id, day, name: to, car: "same lobby seat", hidden: [], files: [], off: unmerged.has(id) });
        if (!entry.hidden.includes(c.name)) entry.hidden.push(c.name);
        entry.files.push(s.name);
        if (entry.off) continue;
        if (!merges.has(s.name)) merges.set(s.name, new Map());
        merges.get(s.name).set(c.index, to);
        console.log(`seat link: ${s.name} car ${c.index} '${c.name}' -> ${to}`);
      }
    }
  }
  // LINK_V2 lobby-seat link for screen names (7 Dec 2026): the F2 race at Interlagos (4 Dec) had no
  // classification screenshots, and every car had a new race number and team, so none of the links
  // above reached its hidden cars. A hidden car still keeps its lobby seat (network id), nationality
  // and platform for the whole stream: when that seat carried ONE name in the stream (shown by the
  // game, or read off the classification screen in another race), the hidden car is that driver.
  if (process.env.LINK_V2 === "1") {
    for (const stream of streams) {
      if (fileTime(stream[0].name) < seatFrom) continue;
      const day = stream[0].name.match(/(\d{4})_(\d{2})_(\d{2})_\d{2}_\d{2}_\d{2}\.json$/).slice(1).join("-");
      const lobbies = new Map();
      for (const s of stream) for (const c of s.cars) {
        const name = c.hidden ? merges.get(s.name)?.get(c.index) : c.name;
        if (!name || !c.lobby) continue;
        if (!lobbies.has(c.lobby)) lobbies.set(c.lobby, new Map());
        lobbies.get(c.lobby).set(name.toLowerCase(), name);
      }
      for (const s of stream) for (const c of s.cars) {
        if (!c.hidden || !c.lobby || merges.get(s.name)?.has(c.index)) continue;
        const names = lobbies.get(c.lobby);
        if (!names || names.size !== 1) continue;
        const [[key, to]] = [...names];
        if (s.cars.some((x) => !x.hidden && x.name.toLowerCase() === key)) continue;
        if ([...(merges.get(s.name)?.values() ?? [])].some((n) => n.toLowerCase() === key)) continue;
        const id = `${day}|${key}|lobby`;
        let entry = list.find((e) => e.id === id);
        if (!entry) list.push(entry = { id, day, name: to, car: "same lobby seat", hidden: [], files: [], off: unmerged.has(id) });
        if (!entry.hidden.includes(c.name)) entry.hidden.push(c.name);
        entry.files.push(s.name);
        if (entry.off) continue;
        if (!merges.has(s.name)) merges.set(s.name, new Map());
        merges.get(s.name).set(c.index, to);
        console.log(`lobby link: ${s.name} car ${c.index} '${c.name}' -> ${to}`);
      }
    }
  }
  // LINK_V2 (GreMi, 30 Nov 2026): one driver, one car per race. When a name landed on two cars of one
  // file, it stays only on the car whose nationality is the one that driver shows with his name visible.
  if (process.env.LINK_V2 === "1") {
    const nat = new Map();
    for (const s of sessions) for (const c of s.cars) {
      const n = c.combo.split("|")[1];
      if (c.hidden || !n || n === "Unspecified") continue;
      const k = c.name.toLowerCase();
      if (!nat.has(k)) nat.set(k, new Map());
      nat.get(k).set(n, (nat.get(k).get(n) ?? 0) + 1);
    }
    const natOf = (name) => [...(nat.get(name.toLowerCase()) ?? new Map())].sort((a, b) => b[1] - a[1])[0]?.[0];
    for (const s of sessions) {
      const m = merges.get(s.name);
      if (!m) continue;
      const named = new Set(s.cars.filter((c) => !c.hidden).map((c) => c.name.toLowerCase()));
      const byName = new Map();
      for (const [ix, to] of m) byName.set(to.toLowerCase(), [...(byName.get(to.toLowerCase()) ?? []), ix]);
      for (const [to, ixs] of byName) {
        if (ixs.length < 2 && !named.has(to)) continue;
        const want = natOf(to);
        const keep = named.has(to) ? [] : ixs.filter((ix) => s.cars.find((c) => c.index === ix)?.combo.split("|")[1] === want);
        for (const ix of ixs) if (keep.length !== 1 || ix !== keep[0]) m.delete(ix);
        console.log(`one name, one car: ${s.name} '${to}' was on cars ${ixs.join(", ")}; kept ${keep.length === 1 ? keep[0] : "none"}`);
      }
    }
  }
  return { merges, list };
}
// A merged car takes the driver's name everywhere in the file (results,
// position history, overtakes, stints) and counts as a named driver.
function mergeHidden(name, data, merged) {
  const cars = merged.get(name);
  if (!cars) return;
  const names = new Map();
  // Two hidden cars with the same hidden name in one race (25 Nov 2026: two "Ferrari '26 #2", a Norwegian
  // and a South African): swapping that name everywhere renamed BOTH cars to the one driver, so he was
  // charged for the other car's incidents. With LINK_V2 on, a shared hidden name is renamed on its own car
  // only (scripts/ai_steward/roster.py checks the same thing per race). Off until GreMi's November re-judge goes live.
  const linkV2 = process.env.LINK_V2 === "1";
  const count = new Map();
  for (const d of data["classification-data"]) count.set(d["driver-name"], (count.get(d["driver-name"]) ?? 0) + 1);
  for (const d of data["classification-data"]) {
    const to = renameDrivers(cars.get(d.index));
    if (!to) continue;
    if (linkV2 && count.get(d["driver-name"]) > 1) {
      d["driver-name"] = to;
    } else names.set(d["driver-name"], to);
    const p = d["participant-data"];
    if (p) {
      p["show-online-names"] = true;
      if (p.name) p.name = to;
    }
  }
  const swap = (value) => {
    if (Array.isArray(value)) return value.map(swap);
    if (value && typeof value === "object") {
      for (const k of Object.keys(value)) value[k] = swap(value[k]);
      return value;
    }
    return typeof value === "string" && names.has(value) ? names.get(value) : value;
  };
  swap(data);
}

// First pass: who drove each session, for the hidden-name merges
const readSave = (path) => {
  try {
    const data = JSON.parse(readFileSync(path, "utf8"));
    return data && Array.isArray(data["classification-data"]) && data["session-info"] ? data : null;
  } catch {
    return null;
  }
};
// Test sessions (races/test-sessions.json): saves from these time windows
// (Amsterdam time, as in the file names) are kept in races/ but left off the
// site, the safety rating and the Discord boards. GreMi 2026-10-19: random
// open lobbies joined to test the recorder.
// Races removed on the staff page ("races": GreMi 2026-11-06, test races and the like) are left
// off everywhere: this file, the safety rating, the race viewer and the incident viewer.
let testWindows = [];
let removedRaces = [];
try {
  const t = JSON.parse(readFileSync(join(SRC, "test-sessions.json"), "utf8"));
  testWindows = t.windows ?? [];
  removedRaces = t.races ?? [];
} catch {
  // no test sessions
}
// Stream races only (GreMi 2026-11-10): race-control-stats keeps a log of his Twitch streams
// (stream_log.py, streams.json). From the log's first stream on, saves outside every stream
// window (10 min before the start to 20 min after the end) are left off like test sessions.
// No log (offline, GitHub down): every race stays, as before.
function amsterdam(ms) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}
async function streamLog() {
  if (process.env.STREAM_LOG_FILE) return JSON.parse(readFileSync(process.env.STREAM_LOG_FILE, "utf8"));
  const headers = { Accept: "application/vnd.github.raw+json", "User-Agent": "race-stats" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const r = await fetch("https://api.github.com/repos/gremigaming/race-control-stats/contents/streams.json",
    { headers, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const log = await r.json();
  log.checked = await streamLogChecked(headers);
  return log;
}
// The log is only as fresh as the last stats run that asked Twitch. GitHub's 5-minute cron
// often runs hours late (13 Nov 2026: no run from 10:03 to 16:04 UTC, so the whole stream went
// unlogged and every race of it was dropped). Saves after that run are not judged yet: they stay.
async function streamLogChecked(headers) {
  if (process.env.STREAM_LOG_CHECKED) return process.env.STREAM_LOG_CHECKED;
  try {
    const r = await fetch("https://api.github.com/repos/gremigaming/race-control-stats/actions/workflows/stats.yml/runs?status=success&per_page=1",
      { headers: { ...headers, Accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const run = (await r.json()).workflow_runs?.[0];
    return run?.run_started_at ?? run?.created_at ?? null;
  } catch (e) {
    console.warn(`stream log: last check not known (${e.message}), races after the last stream stay`);
    return null;
  }
}
function offStreamWindows(log) {
  const streams = (log?.streams ?? []).filter((x) => x.start).sort((a, b) => a.start.localeCompare(b.start));
  if (!log?.since || !streams.length) return [];
  const out = [];
  let from = Date.parse(log.since);
  for (const x of streams) {
    const to = Date.parse(x.start) - 10 * 60 * 1000;
    if (to > from) out.push({ from: amsterdam(from), to: amsterdam(to), why: "No stream (Twitch stream log)" });
    if (!x.end) return out;   // live now: everything from its start on is a stream race
    from = Math.max(from, Date.parse(x.end) + 20 * 60 * 1000);
  }
  // After the last stream: off only up to the last time Twitch was asked (see streamLogChecked)
  const checked = log.checked ? Date.parse(log.checked) : NaN;
  const end = log.checked === undefined ? Infinity : checked;
  if (end > from) out.push({ from: amsterdam(from), to: end === Infinity ? "9999-12-31 23:59:59" : amsterdam(end), why: "No stream (Twitch stream log)" });
  return out;
}
try {
  const off = offStreamWindows(await streamLog());
  testWindows.push(...off);
  console.log(`stream log: ${off.length} windows without a stream left off`);
} catch (e) {
  console.warn(`stream log not read (${e.message}): every race stays`);
}
const digits = (s) => s.replace(/\D/g, "").padEnd(14, "0");
const stem = (f) => f.split(/[\\/]/).pop().replace(/\.json$/, "");
const removedFiles = new Set(removedRaces.map((r) => stem(r.file ?? "")));
const isTest = (name) => {
  const k = dateKey(name);
  return (!!k && testWindows.some((w) => k >= digits(w.from) && k < digits(w.to))) || removedFiles.has(stem(name));
};
const OWN_FILES = new Set(["aliases.json", "corrections.json", "test-sessions.json"]);

const firstPass = [];
const firstPassSeen = new Set();
for (const path of SOURCES.flatMap(walk)) {
  const base = path.split(/[\\/]/).pop();
  if (OWN_FILES.has(base)) continue;
  const data = readSave(path);
  const name = data && realName(base, data);
  if (data && !firstPassSeen.has(name) && !isTest(name)) {
    firstPassSeen.add(name);
    firstPass.push({ name, track: data["session-info"]["track-id"] ?? null, cars: carsOf(data), bests: bestLaps(data),
      numbers: raceNumbers(data), slots: slotsOf(data) });
  }
}
const { merges: merged, list: mergeList } = findMerges(firstPass);

const seen = new Set();
const fingerprints = new Map();
const files = [];
for (const path of SOURCES.flatMap(walk)) {
  let name = path.split(/[\\/]/).pop();
  if (OWN_FILES.has(name) || seen.has(name)) continue;
  let data;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    console.warn(`skipped (not valid JSON): ${name}`);
    continue;
  }
  if (!data || !Array.isArray(data["classification-data"]) || !data["session-info"]) {
    console.warn(`skipped (not a Pits n' Giggles save): ${name}`);
    continue;
  }
  // Only multiplayer sessions belong on the site; career, Grand Prix and time
  // trial saves from the racing PC are skipped.
  if (data["session-info"]["network-game"] !== 1) {
    console.log(`skipped (not multiplayer): ${name}`);
    continue;
  }
  name = realName(name, data);
  if (seen.has(name)) continue;
  const { debug, ...race } = data;
  fingerprints.set(name, createHash("sha1").update(JSON.stringify(race)).digest("hex"));
  if (isTest(name)) {
    console.log(`skipped (test session): ${name}`);
    continue;
  }
  renameAiCars(data);
  renameDrivers(data);
  mergeHidden(name, data, merged);
  if (data["session-info"]) fixResults(name, data);
  kickCars(name, data);
  for (const d of data["classification-data"]) {
    const p = d["participant-data"];
    if (p) {
      delete p.platform;
      delete p["network-id"];
    }
  }
  seen.add(name);
  if (raceMode(name) === CHRISTMAS) data["race-mode"] = CHRISTMAS;
  writeFileSync(join(OUT, "sessions", name), JSON.stringify(data));
  files.push(name);
}
// Pits n' Giggles writes a "Just_in_case" save when a session looks like it
// ended without results, and often the real save follows a minute later.
// Keep the backup only when no real save of the same event came after it, and
// never when it is the same race as another save (the app can re-save an old
// race as a backup a day later).
const parseName = (name) => {
  const m = name.match(/^(.+?)_(?:Just_in_case_)?(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})_(\d{2})\.json$/);
  return m ? { event: m[1], at: Date.UTC(+m[2], +m[3] - 1, +m[4], +m[5], +m[6], +m[7]) } : null;
};
const backups = files.filter((f) => f.includes("_Just_in_case_"));
for (const backup of backups) {
  const b = parseName(backup);
  if (!b) continue;
  const replaced = files.some((f) => {
    if (f !== backup && fingerprints.get(f) === fingerprints.get(backup)) return true;
    if (f.includes("_Just_in_case_")) return false;
    const r = parseName(f);
    return r && r.event === b.event && r.at >= b.at && r.at - b.at <= 15 * 60 * 1000;
  });
  if (replaced) {
    files.splice(files.indexOf(backup), 1);
    rmSync(join(OUT, "sessions", backup));
    console.log(`skipped (real save exists): ${backup}`);
  }
}
files.sort((a, b) => dateKey(b).localeCompare(dateKey(a)));
// Christmas sessions leave the league from here on (see raceMode)
const christmas = files.filter((f) => raceMode(f) === CHRISTMAS);
mkdirSync(join(OUT, CHRISTMAS), { recursive: true });
for (const f of christmas) {
  files.splice(files.indexOf(f), 1);
  renameSync(join(OUT, "sessions", f), join(OUT, CHRISTMAS, f));
}
if (christmas.length) console.log(`Christmas sessions, not counted: ${christmas.length}`);
const fileIn = (f) => join(OUT, christmas.includes(f) ? CHRISTMAS : "sessions", f);
// the race viewer drops recordings in these windows from every race list (also the live server's)
writeFileSync(join(OUT, "removed.json"), JSON.stringify({
  windows: testWindows.map((w) => ({ from: w.from, to: w.to })),
  races: removedRaces.filter((r) => r.from && r.to).map((r) => ({ from: r.from, to: r.to, kind: r.kind ?? "race", file: stem(r.file ?? "") })),
}));
writeFileSync(join(OUT, "merges.json"), JSON.stringify({ merges: mergeList }, null, 2));
// The race viewer and incident viewer draw names from the telemetry ("Car #69"): this file gives
// them the merged names, per game session uid (src/viewer/format.ts loadManifest).
const viewerNames = {};
// Shown names too: the recordings only carry a name when the driver's telemetry is public (older
// bundles and the live server's copies), the race file has it whenever the game shows it.
const slotsByFile = new Map(firstPass.map((s) => [s.name, s.slots]));
// The game sometimes reuses a session uid for a later race (3 Dec 2026: Monaco got Melbourne's). Such a
// race is published under the uid mixed with how often it came back (scripts/telemetry/incident_ids.py
// derive_uid, live/server.py in race-control-stats), so its names go under that id too.
const fileTrack = (f) => f.replace(/^Race_(\d+_)?/, "").replace(/_\d{4}(_\d\d){5}\.json$/, "");
const byUid = new Map();
for (const [file, uid] of [...captureOf].sort((a, b) => (a[0].slice(-24) < b[0].slice(-24) ? -1 : 1)))
  byUid.set(uid, [...(byUid.get(uid) ?? []), file]);
for (const files of byUid.values()) {
  let k = 0;
  files.forEach((file, i) => {
    if (i && fileTrack(file) !== fileTrack(files[i - 1])) k++;
    if (!k) return;
    const raw = BigInt(`0x${captureOf.get(file)}`);
    const mixed = raw ^ ((BigInt(k) * 0x9E3779B97F4A7C15n) & 0xFFFFFFFFFFFFFFFFn);
    captureOf.set(file, mixed.toString(16).padStart(16, "0"));
  });
}
// The count above only sees race files that have a capture. When the PC dropped a session (9 Dec 2026: Spa
// reused Melbourne's uid and was never saved, then Singapore reused it again) the count is one short and a
// race takes another race's id. The live server saw every session, so it decides: pins first
// (races/session-uids.json "files"), then its race list (same uid family and track, started up to 40 min
// before the save). scripts/telemetry/incident_ids.py session_uid does the same for recordings.
const uidPins = existsSync("races/session-uids.json") ? (JSON.parse(readFileSync("races/session-uids.json", "utf8")).files ?? {}) : {};
let liveRaces = [];
try {
  const r = await fetch(process.env.LIVE_INDEX_URL || "https://replays.gremigaming.com/index.json", { signal: AbortSignal.timeout(15000) });
  if (r.ok) liveRaces = (await r.json()).races ?? [];
} catch {
  console.log("live race list unreachable: reused session ids keep the local count");
}
const amsWall = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const asFileTime = (iso) => { // a UTC time as fileTime() counts (Amsterdam wall clock read as UTC)
  const p = Object.fromEntries(amsWall.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
};
const normTrack = (t) => (t ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
for (const [raw, files] of byUid) {
  const family = new Set(Array.from({ length: 32 }, (_, k) =>
    (BigInt(`0x${raw}`) ^ ((BigInt(k) * 0x9E3779B97F4A7C15n) & 0xFFFFFFFFFFFFFFFFn)).toString(16).padStart(16, "0")));
  for (const file of files) {
    if (uidPins[file]) { captureOf.set(file, uidPins[file]); continue; }
    if (files.length < 2) continue;
    const saved = fileTime(file);
    let best = null, gap = Infinity;
    for (const r of liveRaces) {
      if (!family.has(r.uid) || normTrack(r.track) !== normTrack(fileTrack(file))) continue;
      const d = saved - asFileTime(r.started);
      if (d >= -60 * 1000 && d <= 40 * 60 * 1000 && d < gap) { best = r.uid; gap = d; }
    }
    if (best && best !== captureOf.get(file)) {
      console.log(`session id from the live server: ${file} ${captureOf.get(file)} -> ${best}`);
      captureOf.set(file, best);
    }
  }
}
// a pinned race without a classification capture (Spa 9 Dec 2026, rebuilt from the live recording)
for (const [file, uid] of Object.entries(uidPins))
  if (!captureOf.has(file) && slotsByFile.has(file)) captureOf.set(file, uid);
for (const [file, uid] of captureOf) {
  const cars = {};
  for (const [ix, slot] of Object.entries(slotsByFile.get(file) ?? {}))
    if (!slot.ai && !slot.hidden && slot.name && slot.name !== "Player") cars[ix] = slot.name;
  for (const [ix, name] of merged.get(file) ?? []) cars[ix] = name;
  if (Object.keys(cars).length) viewerNames[uid] = cars;
}
writeFileSync(join(OUT, "viewer-names.json"), JSON.stringify({ sessions: viewerNames }));
console.log(`hidden-name merges: ${mergeList.filter((m) => !m.off).length} (${mergeList.filter((m) => m.off).length} undone by staff)`);
const revisions = Object.fromEntries([...files, ...christmas].map((name) => [
  name,
  createHash("sha256").update(readFileSync(fileIn(name))).digest("hex"),
]));
writeFileSync(join(OUT, "index.json"), JSON.stringify({ files, christmas, defaultDriver: DEFAULT_DRIVER, revisions }, null, 2));

// Every named driver in the published races, for the name pickers on the staff page
const allNames = new Map();
for (const name of files) {
  const data = JSON.parse(readFileSync(join(OUT, "sessions", name), "utf8"));
  for (const d of data["classification-data"]) {
    const shown = (d["driver-name"] ?? "").replace(/[\s\u00a0]+/g, " ").trim();
    if (!shown || isBotCar(d)) continue;
    allNames.set(norm(shown), shown);
  }
}
writeFileSync(join(OUT, "names.json"), JSON.stringify({ names: [...allNames.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })) }));

// Championship standings per month (the site's default "This month" view),
// for the live championship board the Discord bot keeps. Same sums as the
// site's leaderboard: race sessions, named drivers, points as saved.
const display = (n) => n.replace(/[\s\u00a0]+/g, " ").trim();
const finishedStatus = (s) => s === "FINISHED" || s === "ACTIVE" || s === "";
const months = {};
for (const name of files) {
  const m = name.match(/(\d{4})_(\d{2})_\d{2}_\d{2}_\d{2}/);
  const data = JSON.parse(readFileSync(join(OUT, "sessions", name), "utf8"));
  if (!m || !/race/i.test(data["session-info"]?.["session-type"] ?? "")) continue;
  const rows = (months[`${m[1]}-${m[2]}`] ??= {});
  const seenHere = new Set();
  for (const d of data["classification-data"]) {
    const shown = display(d["driver-name"] ?? "");
    const key = shown.toLowerCase();
    if (!shown || d["participant-data"]?.["show-online-names"] === false || /^\d+ #\d+$/.test(shown)) continue;
    if (seenHere.has(key)) continue;
    seenHere.add(key);
    const fc = d["final-classification"];
    const ld = d["lap-data"] ?? {};
    const status = fc ? fc["result-status"] ?? "" : ld["result-status"] ?? "";
    const position = fc ? fc.position ?? null : ld["car-position"] > 0 ? ld["car-position"] : null;
    const points = fc ? fc.points ?? 0 : position && finishedStatus(status) ? POINTS[position - 1] ?? 0 : 0;
    const row = (rows[key] ??= { name: shown, points: 0, races: 0, wins: 0, podiums: 0 });
    row.races += 1;
    row.points += points;
    if (finishedStatus(status) && position === 1) row.wins += 1;
    if (finishedStatus(status) && position && position <= 3) row.podiums += 1;
  }
}
const standings = Object.fromEntries(
  Object.entries(months).map(([month, rows]) => [
    month,
    Object.values(rows).sort((a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums || a.name.localeCompare(b.name)),
  ]),
);
writeFileSync(join(OUT, "championship.json"), JSON.stringify({ months: standings }));
console.log(`league data: ${files.length} session files`);

// GreMi's car setups per track for the F1-SETUPS forum in Discord (setups.json).
// Pits n' Giggles only saves the setup of the PC's own driver, and only with
// "Process incoming car setup data" ticked. Every save sorts into a dry race,
// dry quali or wet setup; the newest save of a kind replaces the older one.
// A setup fewer than SETUP_MIN_DIFF values away from a newer one is the same
// setup, so it is dropped: one card stays the one and only setup, under the
// kind it was last used as (a wet race's setup raced in the dry is the dry
// race setup again).
const SETUP_TRACKS = [
  // [Discord forum post name, track-id values in the saves], in calendar order
  ["Australia", ["Melbourne", "Australia"]],
  ["China", ["Shanghai", "China"]],
  ["Japan", ["Suzuka", "Japan"]],
  ["Bahrain", ["Sakhir", "Bahrain"]],
  ["Saudi Arabia", ["Jeddah", "Saudi Arabia"]],
  ["Miami", ["Miami"]],
  ["Emilia-Romagna", ["Imola", "Emilia Romagna"]],
  ["Canada", ["Montreal", "Canada"]],
  ["Monaco", ["Monaco"]],
  ["Barcelona", ["Catalunya", "Spain", "Barcelona"]],
  ["Austria", ["Austria"]],
  ["Great Britain", ["Silverstone", "Great Britain"]],
  ["Belgium", ["Spa", "Belgium"]],
  ["Hungary", ["Hungaroring", "Hungary"]],
  ["Netherlands", ["Zandvoort", "Netherlands"]],
  ["Monza", ["Monza", "Italy"]],
  ["Madrid", ["Madrid"]],
  ["Azerbaijan", ["Baku", "Azerbaijan"]],
  ["Singapore", ["Singapore"]],
  ["Austin", ["Texas", "Austin"]],
  ["Mexico", ["Mexico"]],
  ["Brazil", ["Brazil"]],
  ["Las Vegas", ["Las Vegas"]],
  ["Qatar", ["Losail", "Qatar"]],
  ["Abu Dhabi", ["Abu Dhabi"]],
];
const SETUP_KEYS = [
  "front-wing", "rear-wing", "on-throttle", "off-throttle", "front-camber", "rear-camber",
  "front-toe", "rear-toe", "front-suspension", "rear-suspension", "front-anti-roll-bar",
  "rear-anti-roll-bar", "front-suspension-height", "rear-suspension-height", "brake-pressure",
  "brake-bias", "front-left-tyre-pressure", "front-right-tyre-pressure",
  "rear-left-tyre-pressure", "rear-right-tyre-pressure",
];
const SETUP_MIN_DIFF = 3;
const SETUP_QUALI_FROM = "20261012";
const setupDiff = (a, b) => SETUP_KEYS.filter((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > 1e-3).length;
const WET_WEATHER = /rain|storm/i;
const setupSlots = new Map(SETUP_TRACKS.map(([post]) => [post, {}]));
const postFor = (trackId) => SETUP_TRACKS.find(([, ids]) => ids.includes(trackId))?.[0];
for (const name of [...files].reverse()) {
  const data = JSON.parse(readFileSync(join(OUT, "sessions", name), "utf8"));
  const info = data["session-info"];
  const post = postFor(info["track-id"]);
  const me = data["classification-data"].find((d) => d["is-player"]);
  const setup = me?.["car-setup"];
  if (!post || !setup?.["is-valid"] || SETUP_KEYS.every((k) => !setup[k])) continue;
  const wetTyres = (me["tyre-set-history"] ?? []).some((s) => /inter|wet/i.test(s["tyre-set-key"] ?? ""));
  // GreMi (2026-10-12): every setup used before then is a dry race setup,
  // also in qualifying; only a wet race makes one a wet setup
  const quali = /qualifying/i.test(info["session-type"] ?? "") && dateKey(name) >= SETUP_QUALI_FROM;
  const kind = WET_WEATHER.test(info.weather ?? "") || wetTyres ? "wet" : quali ? "quali" : "race";
  const slots = setupSlots.get(post);
  for (const other of Object.keys(slots)) {
    if (other !== kind && setupDiff(slots[other].setup, setup) < SETUP_MIN_DIFF) delete slots[other];
  }
  const values = Object.fromEntries(SETUP_KEYS.map((k) => [k, setup[k]]));
  slots[kind] = { setup: { ...values, "is-valid": true }, file: name, session: info["session-type"] };
}
// In GreMi's order: quali, race, wet; a kind without a setup is a placeholder
const SETUP_ORDER = [["quali", "Dry quali"], ["race", "Dry race"], ["wet", "Wet"]];
// GreMi (2026-11-02): the forum shows the setups saved in his game, the newest
// saved version of each kind in setups/registry.json (scripts/telemetry/
// setup_loop.py, saved by the Apply run). Without the registry, the setups
// found in the race files.
const REGISTRY_KEYS = {
  fw: "front-wing", rw: "rear-wing", don: "on-throttle", doff: "off-throttle", fc: "front-camber",
  rc: "rear-camber", ft: "front-toe", rt: "rear-toe", fs: "front-suspension", rs: "rear-suspension",
  farb: "front-anti-roll-bar", rarb: "rear-anti-roll-bar", frh: "front-suspension-height",
  rrh: "rear-suspension-height", bp: "brake-pressure", bb: "brake-bias", fl: "front-left-tyre-pressure",
  fr: "front-right-tyre-pressure", rl: "rear-left-tyre-pressure", rr: "rear-right-tyre-pressure",
};
const registryFile = join("setups", "registry.json");
const registry = existsSync(registryFile) ? JSON.parse(readFileSync(registryFile, "utf8")) : null;
const setupCards = registry
  // registry order = GreMi's order: normal tracks (Imola last), then the
  // reverse layouts. Not by save-list row: those put each reverse layout
  // next to its normal track.
  ? registry.tracks.map((t) => ({
      post: t.post,
      cards: SETUP_ORDER.map(([kind, label]) => {
        const v = [...(t.kinds[kind]?.versions ?? [])].reverse().find((x) => x.saved);
        if (!v) return { kind, label, placeholder: true };
        const setup = Object.fromEntries(Object.entries(REGISTRY_KEYS).map(([k, key]) => [key, v.values[k]]));
        return { kind, label, setup: { ...setup, "is-valid": true }, saved: v.saved, name: `${t.name} - ${kind.toUpperCase()} - V${v.v}` };
      }),
    }))
  : SETUP_TRACKS.map(([post]) => {
      const slots = setupSlots.get(post);
      const cards = SETUP_ORDER.map(([kind, label]) =>
        slots[kind] ? { kind, label, ...slots[kind] } : { kind, label, placeholder: true });
      return { post, cards };
    });
writeFileSync(join(OUT, "setups.json"), JSON.stringify({ tracks: setupCards }, null, 2));
console.log(`setups: ${setupCards.filter((t) => t.cards.some((c) => !c.placeholder)).length} tracks with a setup`);

// A short text summary of the latest stream (races less than 3 h apart, like the
// site's "stream" filter) plus this month's top 5, for Race Control's quick
// Discord answers. The bot loads it once a day, only for stream-race questions,
// so it stays small: hidden-name drivers are left out like everywhere else.
const named = (d) => {
  const shown = display(d["driver-name"] ?? "");
  if (!shown || d["participant-data"]?.["show-online-names"] === false || /^\d+ #\d+$/.test(shown)) return null;
  return shown.toLowerCase() === DEFAULT_DRIVER ? "GreMi" : shown;
};
const raceFiles = files.filter((f) => /^Race_/.test(f));
const atOf = (f) => parseName(f)?.at ?? 0;
const stream = [];
// Christmas races are part of what happened on stream (labelled), never of the standings below
const byTime = (a, b) => dateKey(b).localeCompare(dateKey(a));
for (const f of [...raceFiles, ...christmas.filter((f) => /^Race_/.test(f))].sort(byTime)) {
  if (stream.length && atOf(stream[stream.length - 1]) - atOf(f) > 3 * 3600 * 1000) break;
  stream.push(f);
}
const lines = [];
if (stream.length) {
  const day = new Date(atOf(stream[0])).toISOString().slice(0, 10);
  lines.push(`Latest stream ${day}, top 3 per race:`);
  for (const f of [...stream].reverse()) {
    const data = JSON.parse(readFileSync(fileIn(f), "utf8"));
    const rows = data["classification-data"].map((d) => {
      const fc = d["final-classification"];
      const ld = d["lap-data"] ?? {};
      const status = fc ? fc["result-status"] ?? "" : ld["result-status"] ?? "";
      const position = fc ? fc.position ?? null : ld["car-position"] > 0 ? ld["car-position"] : null;
      return { name: named(d), status, position };
    });
    const finished = rows.filter((r) => finishedStatus(r.status) && r.position).sort((a, b) => a.position - b.position);
    const podium = finished.slice(0, 3).map((r) => r.name ?? "hidden").join(", ");
    const dnf = rows.filter((r) => OUT_STATUSES.includes(r.status)).map((r) => r.name ?? "hidden");
    const fl = data.records?.fastest?.lap;
    const flName = fl && rows[fl["driver-index"]]?.name;
    const track = (data["session-info"]?.["track-id"] ?? parseName(f)?.event ?? "?").replace(/_/g, " ");
    lines.push(`${track}${christmas.includes(f) ? " (Christmas fun race, not counted)" : ""}: ${podium || "no result"}` +
      (flName ? `; FL ${flName}` : "") +
      (dnf.length ? `; DNF ${dnf.join(", ")}` : ""));
  }
}
const month = Object.keys(standings).sort().pop();
if (month) {
  lines.push(`${month} standings: ` + standings[month].slice(0, 5)
    .map((r) => `${named({ "driver-name": r.name })} ${r.points}`).join(", ") + " pts");
}
writeFileSync(join(OUT, "recent.txt"), lines.join("\n") + "\n");

// All-time stream race numbers per named driver, for Race Control's quick answers
// (GreMi 2026-12-09: it answered "all time" from the latest stream only). Split per
// game like the site's leaderboard tabs (F1 26 / F1 25 / F2), so the numbers match
// what drivers see there. One line per driver, keyed by lowercase name; the bot picks
// the asker's and the named drivers' lines, so the file can grow without growing the prompt.
const gameOf = (data) => {
  const formula = data["session-info"]?.formula ?? "";
  if (/f2/i.test(formula)) return "F2";
  const m = formula.match(/\d{2}/);
  return m ? `F1 ${m[0]}` : `F1 ${data["game-year"] ?? ""}`.trim();
};
const career = {};
const gameRaces = {};
let firstDay = null;
let raceCount = 0;
for (const f of [...raceFiles].reverse()) {
  const data = JSON.parse(readFileSync(join(OUT, "sessions", f), "utf8"));
  if (!/race/i.test(data["session-info"]?.["session-type"] ?? "")) continue;
  const day = new Date(atOf(f)).toISOString().slice(0, 10);
  const game = gameOf(data);
  firstDay ??= day;
  raceCount += 1;
  gameRaces[game] = (gameRaces[game] ?? 0) + 1;
  const fl = data.records?.fastest?.lap;
  const seenHere = new Set();
  data["classification-data"].forEach((d, ix) => {
    const name = named(d);
    if (!name || seenHere.has(name.toLowerCase())) return;
    seenHere.add(name.toLowerCase());
    const fc = d["final-classification"];
    const ld = d["lap-data"] ?? {};
    const status = fc ? fc["result-status"] ?? "" : ld["result-status"] ?? "";
    const position = fc ? fc.position ?? null : ld["car-position"] > 0 ? ld["car-position"] : null;
    const ok = finishedStatus(status) && position;
    const c = (career[name.toLowerCase()] ??= { name, first: day, last: day, games: {} });
    c.last = day;
    const r = (c.games[game] ??= { starts: 0, wins: 0, podiums: 0, fl: 0, dnf: 0, points: 0 });
    r.starts += 1;
    if (ok && position === 1) r.wins += 1;
    if (ok && position <= 3) r.podiums += 1;
    if (OUT_STATUSES.includes(status)) r.dnf += 1;
    if (fl && fl["driver-index"] === ix) r.fl += 1;
    r.points += fc ? fc.points ?? 0 : ok ? POINTS[position - 1] ?? 0 : 0;
  });
}
const games = Object.keys(gameRaces).sort((a, b) => gameRaces[b] - gameRaces[a]);
const careerLine = (c) => `${c.name} (raced ${c.first} to ${c.last}): ` + games.filter((g) => c.games[g])
  .map((g) => { const r = c.games[g]; return `${g} ${r.starts} races, ${r.wins} wins, ${r.podiums} podiums, ` +
    `${r.fl} fastest laps, ${r.dnf} DNFs, ${r.points} points`; }).join("; ");
const careerRows = Object.values(career);
const stat = (c, g, k) => (g ? [g] : games).reduce((n, x) => n + (c.games[x]?.[k] ?? 0), 0);
const topBy = (g, k) => [...careerRows].sort((a, b) => stat(b, g, k) - stat(a, g, k))
  .slice(0, 5).map((c) => `${c.name} ${stat(c, g, k)}`).join(", ");
const top = [];
for (const g of games.slice(0, 2))
  top.push(`${g} most wins: ${topBy(g, "wins")}`, `${g} most points: ${topBy(g, "points")}`);
top.push(`all games most wins: ${topBy(null, "wins")}`, `all games most podiums: ${topBy(null, "podiums")}`,
  `all games most fastest laps: ${topBy(null, "fl")}`, `all games most races: ${topBy(null, "starts")}`);
writeFileSync(join(OUT, "alltime.json"), JSON.stringify({
  about: `Every stream race since ${firstDay}: ${games.map((g) => `${g} ${gameRaces[g]}`).join(", ")} ` +
    `(${raceCount} in all). Split per game like the site's leaderboard tabs.`,
  top,
  drivers: Object.fromEntries(careerRows.map((c) => [c.name.toLowerCase(), careerLine(c)])),
}));
console.log(`all-time stream stats: ${careerRows.length} drivers over ${raceCount} races`);
