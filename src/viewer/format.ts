/**
 * The Live Race Viewer's data: a race manifest plus 10 s chunks of every car, written by the
 * live server (gremigaming/race-control-stats, live/race.py) and, for recorded races, by
 * scripts/telemetry/race_bundles.py. Both use the same "GMLC" chunk format.
 */

export interface RaceCar {
  name: string;
  team: number | null;
  team_name?: string | null;
  number: number;
  ai: boolean;
}

export interface RaceEvent {
  t: number;
  code: string;
  a?: number;
  b?: number;
  car?: number;
  /** STLG: how many start lights are on. */
  lights?: number;
}

export interface RaceIncident {
  t0: number;
  t1: number;
  lap: number;
  dist: number;
  x: number;
  z: number;
  /** "tap": a contact after which nobody slowed, slid or went off (bundle v5+). */
  kind?: "incident" | "tap";
  /** The moment the call is about (the at-fault touch, or the closest moment of a no-contact call), when it is
   * not the first touch: the incident viewer opens there (GreMi, 1 Dec 2026: #1125-MEX-02 opened on a brush
   * 8.6 s before the rejoin that got the call). */
  focus?: number;
  contacts: { t: number; a: number; b: number; severity: number }[];
  /** surfaces: what each wheel (rl, rr, fl, fr) touched off the tarmac around the incident. */
  drivers: {
    car: number;
    role: string;
    verdict?: string;
    rules?: string[];
    surfaces?: Record<string, string>;
  }[];
  /** The fault engine's call (rulebook verdicts.py): severity 1..10 is the harm done to the other car. */
  verdict?: {
    verdict?: string;
    at_fault?: number | null;
    rule?: string;
    severity?: number;
    why?: string;
  };
}

/** Incidents from this severity up get the PiP replay, the pop-ups and the broadcast camera (GreMi, 2 Nov 2026). */
export const MAJOR_SEVERITY = 6;

/**
 * Worth a PiP / pop-up / camera cut: rulebook severity 6+. An incident the fault engine hasn't judged
 * (older bundle) counts when it is no light tap and a car spun or went off because of it; a raw live
 * contact (no grouping yet) never does.
 */
export function isMajor(inc: RaceIncident): boolean {
  const sev = inc.verdict?.severity;
  if (typeof sev === "number") return sev >= MAJOR_SEVERITY;
  if (!Number.isFinite(inc.x) || inc.kind === "tap") return false;
  return inc.drivers.some((d) => d.role !== "contact");
}

export interface RaceManifest {
  v: number;
  uid: string;
  started: string;
  track: string;
  session: string;
  laps: number;
  chunk_seconds: number;
  chunks: string[];
  cars: Record<string, RaceCar>;
  events: RaceEvent[];
  finished: boolean;
  duration?: number;
  lap_starts?: number[];
  track_length?: number;
  incidents?: RaceIncident[];
  /** Per car: when it was ghosted [from, to] (session time). The game sends no flag: read from the motion. */
  ghosts?: Record<string, [number, number][]>;
  /** Per car: grid slot, completed laps [lap, session time, ms], result status changes [time, status]. */
  timing?: Record<string, CarTiming>;
  /** Weather changes [session time, code]: 0 clear, 1 light cloud, 2 overcast, 3 light rain, 4 heavy rain, 5 storm. */
  weather?: [number, number][];
  /** Local time of day at the track: [session time, minutes since midnight] from the first session packet. */
  tod?: [number, number] | null;
  /** Where the cars drove, [minX, minZ, maxX, maxZ] (recordings, bundle v9+): the full-track frame before any chunk loads. */
  bounds?: [number, number, number, number] | null;
  /** The game's session uid (16 hex digits) on site bundles; the live server's uid is that uid itself. */
  session_uid?: string;
}

export interface RaceIndexEntry {
  uid: string;
  /** Other ids of the same race (set when the index merges sources): the site bundle's recording id
   * next to the live server's uid, so links by either open it. */
  ids?: string[];
  started: string;
  track: string;
  session: string;
  laps: number;
  cars: number;
  incidents?: number;
  /** Picker stats (race_summary in race_bundles.py / live/publish.py); older index entries lack them. */
  drivers?: string[];
  winner?: string;
  /** Seconds from winner to second place on the same lap count. */
  gap?: number;
  fastest?: { name: string; ms: number };
  /** 0-10: incidents per car per lap. */
  chaos?: number;
  /** Weather codes in the order they happened (0 clear .. 5 storm); more than one = changed mid-race. */
  weather?: number[];
  /** The game's session uid (16 hex digits), on site bundles: the live server's uid for the same race. */
  session_uid?: string;
}

export interface CarTiming {
  grid: number;
  laps: [number, number, number][];
  /** 2 active, 3 finished, 4 DNF, 5 DSQ, 6 not classified, 7 retired */
  status: [number, number][];
  /** Session times the car entered the pit lane (bundle v7+). */
  pits?: number[];
}

/**
 * When a race started (ms since epoch). Recordings write UTC without a zone ("2026-11-04T20:10:33"),
 * the live server with one ("...Z"): never add a second Z (that made live races "Invalid Date").
 */
export function startedMs(started: string): number {
  const s = started.trim().replace(" ", "T");
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(s) ? s : `${s}Z`);
}

/** One decoded chunk: frame-major columns (frame 0 car 0, frame 0 car 1, ...). */
export interface Chunk {
  t0: number;
  cars: number;
  n: number;
  t: Float32Array;
  x: Float32Array;
  z: Float32Array;
  /** Height (game y, metres): picks above or below a bridge. */
  y: Float32Array;
  dist: Float32Array;
  heading: Int16Array;
  speed: Uint16Array;
  throttle: Uint8Array;
  brake: Uint8Array;
  steer: Int8Array;
  gear: Int8Array;
  off: Uint8Array;
  lap: Uint8Array;
  pos: Uint8Array;
  /** The game's interval to the car ahead (ms), chunk version 2 only. */
  gap: Uint32Array | null;
}

/** Decode a GMLC chunk (see live/race.py). The buffer must start at byte 0 of its ArrayBuffer. */
export function decodeChunk(buf: ArrayBuffer): Chunk {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(
    dv.getUint8(0),
    dv.getUint8(1),
    dv.getUint8(2),
    dv.getUint8(3),
  );
  if (magic !== "GMLC") throw new Error("not a race chunk");
  const version = dv.getUint8(4);
  const cars = dv.getUint8(5);
  const n = dv.getUint16(6, true);
  const t0 = dv.getFloat64(8, true);
  const m = n * cars;
  let pos = 16;
  const f32 = (count: number) => {
    const v = new Float32Array(buf, pos, count);
    pos += count * 4;
    return v;
  };
  const t = f32(n);
  const x = f32(m);
  const z = f32(m);
  const y = f32(m);
  const dist = f32(m);
  const heading = new Int16Array(buf, pos, m);
  pos += m * 2;
  const speed = new Uint16Array(buf, pos, m);
  pos += m * 2;
  const u8 = () => {
    const v = new Uint8Array(buf, pos, m);
    pos += m;
    return v;
  };
  const throttle = u8();
  const brake = u8();
  const steer = new Int8Array(buf, pos, m);
  pos += m;
  const gear = new Int8Array(buf, pos, m);
  pos += m;
  const off = u8();
  const lap = u8();
  const place = u8();
  // version 2 adds the game's interval in 10 ms units; copied, since it may sit at an odd offset
  let gap: Uint32Array | null = null;
  if (version >= 2 && pos + m * 2 <= buf.byteLength) {
    gap = new Uint32Array(m);
    for (let i = 0; i < m; i++) gap[i] = dv.getUint16(pos + i * 2, true) * 10;
  }
  return {
    t0,
    cars,
    n,
    t,
    x,
    z,
    y,
    dist,
    heading,
    speed,
    throttle,
    brake,
    steer,
    gear,
    off,
    lap,
    pos: place,
    gap,
  };
}

/** Where races are read from: local dev proxy, Cloudflare R2, then this site. */
export const RACE_SOURCES = import.meta.env.DEV
  ? ["/__replays/", "/__replays-pages/"]
  : [
      "https://replays.gremigaming.com/",
      `${import.meta.env.BASE_URL}league/races/`,
    ];

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { cache: "no-cache" });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export interface RaceIndexLoadResult {
  races: (RaceIndexEntry & { base: string })[];
  /** Number of sources that returned a readable index. */
  availableSources: number;
}

type RemovedWindow = { from: string; to: string; kind?: string };
type RemovedList = { windows?: RemovedWindow[]; races?: RemovedWindow[] };

/**
 * Test races and races removed on the staff page (races/test-sessions.json, written to
 * league/removed.json by scripts/build-league-data.mjs). The live server publishes every race it
 * sees, so the race lists drop these here. Times are Amsterdam time, as in the race file names.
 */
async function loadRemoved(): Promise<{ all: [string, string][]; race: [string, string][]; quali: [string, string][] }> {
  const lists = await Promise.all([
    getJson<RemovedList>(`${import.meta.env.BASE_URL}league/removed.json`),
    import("../league/liveData")
      .then((m) => m.loadLeagueJson<RemovedList>("removed.json"))
      .catch(() => null),
  ]);
  const digits = (s: string) => s.replace(/\D/g, "").padEnd(14, "0");
  const pairs = (xs?: RemovedWindow[]) =>
    (xs ?? []).map((w) => [digits(w.from), digits(w.to)] as [string, string]);
  const ofKind = (kind: string) => lists.flatMap((l) => pairs(l?.races?.filter((r) => (r.kind ?? "race") === kind)));
  return { all: lists.flatMap((l) => pairs(l?.windows)), race: ofKind("race"), quali: ofKind("quali") };
}

const AMS = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});

/** A race's start as Amsterdam digits (YYYYMMDDHHMMSS): live entries are UTC ("...Z"), site bundles local. */
function amsterdamKey(started: string): string {
  const s = started.trim();
  if (/(Z|[+-]\d\d:?\d\d)$/i.test(s)) {
    const ms = Date.parse(s);
    if (Number.isFinite(ms)) return AMS.format(new Date(ms)).replace(/\D/g, "").padEnd(14, "0");
  }
  return s.replace(/\D/g, "").slice(0, 14).padEnd(14, "0");
}

/** Every race from every source, newest first, each with the source it lives in. */
export async function loadRaceIndexDetailed(): Promise<RaceIndexLoadResult> {
  const removed = loadRemoved().catch(() => ({ all: [], race: [], quali: [] }));
  const lists = await Promise.all(
    RACE_SOURCES.map(async (base) => {
      const idx = await getJson<{ races: RaceIndexEntry[] }>(
        `${base}index.json`,
      );
      return {
        available: idx != null,
        races: (idx?.races ?? []).map((r) => ({ ...r, base })),
      };
    }),
  );
  // a race in more than one source keeps the first source; picker stats it lacks come from the others
  const byUid = new Map<string, RaceIndexEntry & { base: string }>();
  // the site's bundle of a race the live server published carries its session uid: the same race
  for (const r of lists.flatMap((list) => list.races)) {
    const key = r.session_uid ?? r.uid;
    const had = byUid.get(key);
    byUid.set(
      key,
      had
        ? {
            ...r,
            ...Object.fromEntries(
              Object.entries(had).filter(([, v]) => v !== undefined),
            ),
            base: had.base,
            ids: [...new Set([...(had.ids ?? []), r.uid, ...(r.ids ?? [])])].filter((x) => x !== had.uid),
          }
        : r,
    );
  }
  const gone = await removed;
  const inside = (k: string, ws: [string, string][]) => ws.some(([a, b]) => k >= a && k < b);
  for (const [key, r] of byUid) {
    const k = amsterdamKey(r.started);
    const quali = /quali|shootout/i.test(r.session ?? "");
    if (inside(k, gone.all) || inside(k, quali ? gone.quali : gone.race)) byUid.delete(key);
  }
  return {
    races: [...byUid.values()].sort((a, b) =>
      b.started.localeCompare(a.started),
    ),
    availableSources: lists.filter((list) => list.available).length,
  };
}

export async function loadRaceIndex(): Promise<
  (RaceIndexEntry & { base: string })[]
> {
  return (await loadRaceIndexDetailed()).races;
}

/** The live race server (gremigaming/race-control-stats live/server.py): sessions still running. */
export const LIVE_SERVER = "https://live.gremigaming.com";
/** The live server in use: the GridMi Hub on this PC when the overlay found it (viewer/live.ts). */
export const liveBase = { url: LIVE_SERVER };

type ViewerNames = Record<string, Record<string, string>>;
let viewerNames: Promise<ViewerNames> | null = null;

/**
 * Names of hidden-name cars, read from the classification screen after the race
 * (scripts/build-league-data.mjs writes league/viewer-names.json, per game session uid). The
 * recordings only know "Car #69"; this site build and the live server's build are both read, so
 * a name found by either shows.
 */
function loadViewerNames(): Promise<ViewerNames> {
  viewerNames ??= Promise.all([
    getJson<{ sessions?: ViewerNames }>(`${import.meta.env.BASE_URL}league/viewer-names.json`),
    import("../league/liveData")
      .then((m) => m.loadLeagueJson<{ sessions?: ViewerNames }>("viewer-names.json"))
      .catch(() => null),
  ]).then(([pages, live]) => {
    const out: ViewerNames = { ...(pages?.sessions ?? {}) };
    for (const [uid, cars] of Object.entries(live?.sessions ?? {}))
      out[uid] = { ...(out[uid] ?? {}), ...cars };
    return out;
  });
  return viewerNames;
}

/** Give hidden cars their classification-screen name everywhere in the manifest (cars, verdict texts). */
export function applyViewerNames(m: RaceManifest, names: ViewerNames): RaceManifest {
  // A live race's uid is its race id; its session_uid is the game's raw uid, which the game can reuse
  // for later races (9 Dec 2026: Melbourne, Spa, Singapore), so it would give them Melbourne's names.
  // A site bundle's uid is its recording name and its session_uid the race id.
  const cars = /^[0-9a-f]{16}$/.test(m.uid) ? names[m.uid] : names[m.session_uid ?? m.uid] ?? names[m.uid];
  if (!cars) return m;
  const swaps: [RegExp, string][] = [];
  for (const [car, name] of Object.entries(cars)) {
    const c = m.cars[car];
    if (!c || c.name === name) continue;
    const old = c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    swaps.push([new RegExp(`${old}(?!\\d)`, "g"), name]);
    m.cars[car] = { ...c, name };
  }
  const swap = (s: string) => swaps.reduce((v, [re, to]) => v.replace(re, () => to), s);
  for (const inc of m.incidents ?? []) {
    if (inc.verdict?.verdict) inc.verdict.verdict = swap(inc.verdict.verdict);
    if (inc.verdict?.why) inc.verdict.why = swap(inc.verdict.why);
  }
  return m;
}

/** The manifest of one race and the base URL its chunks come from (a running race: the live server). */
export async function loadManifest(
  uid: string,
): Promise<{ manifest: RaceManifest; base: string } | null> {
  const sources = liveBase.url === LIVE_SERVER ? [...RACE_SOURCES, `${LIVE_SERVER}/s/`] : [`${liveBase.url}/s/`, ...RACE_SOURCES, `${LIVE_SERVER}/s/`];
  for (const base of sources) {
    const manifest = await getJson<RaceManifest>(
      `${base}${encodeURIComponent(uid)}/manifest.json`,
    );
    if (manifest) {
      if (manifest.finished) applyViewerNames(manifest, await loadViewerNames().catch(() => ({})));
      return { manifest, base: `${base}${encodeURIComponent(uid)}/` };
    }
  }
  return null;
}

/** A live manifest has no grouped incidents yet: one per game contact, so the bar still shows them. */
export function incidentsOf(m: RaceManifest): RaceIncident[] {
  if (m.incidents) return m.incidents;
  return m.events
    .filter((e) => e.code === "COLL" && e.a !== undefined && e.b !== undefined)
    .map((e) => ({
      t0: e.t,
      t1: e.t,
      lap: 0,
      dist: 0,
      x: NaN,
      z: NaN,
      contacts: [{ t: e.t, a: e.a!, b: e.b!, severity: 0 }],
      drivers: [
        { car: e.a!, role: "contact" },
        { car: e.b!, role: "contact" },
      ],
    }));
}
