import type { DriverData, TelemetrySession } from "../types/telemetry";
import { getFormulaComparisonKey } from "../utils/sessionTypes";
import { getTeamName } from "../utils/colors";

/**
 * GreMi Gang league mode.
 *
 * The upstream viewer is built around one person: the driver whose PC saved
 * the file (`is-player`). Here every lobby race is shared, so the app is
 * re-centred on whichever driver the visitor picks: we move the `is-player`
 * flag to that driver before the normal summary/analysis code runs.
 */

export interface LeagueIndex {
  /** Session files under `league/sessions/`, newest first. */
  files: string[];
  /** Christmas (fun) sessions under `league/christmas/`, newest first: history only, never counted. */
  christmas?: string[];
  /** Driver key shown when the visitor hasn't picked anyone yet. */
  defaultDriver?: string;
  /** Changes on every live publish; legacy Pages indexes omit it. */
  generation?: string;
  /** SHA-256 revision for each published session. */
  revisions?: Record<string, string>;
  /** Immutable R2 object paths, keyed by paths such as `sessions/<file>`. */
  assetPaths?: Record<string, string>;
  /** True while the first results are visible and race analysis is still finishing. */
  pending?: boolean;
}

export interface LeagueRace {
  file: string;
  session: TelemetrySession;
}

export interface LeagueDriver {
  key: string;
  name: string;
}

/** Driver names can carry non-breaking spaces and odd spacing. */
export function displayName(name: string): string {
  return name.replace(/[\s ]+/g, " ").trim();
}

export function driverKey(name: string): string {
  return displayName(name).toLowerCase();
}

const LEAGUE_TEAM_NAMES: Record<string, string> = {
  "art gp": "ART Grand Prix",
  "dams": "DAMS Lucas Oil",
  "hitech": "Hitech TGR",
  "invicta": "Invicta Racing",
  "mp motorsport": "MP Motorsport",
  "prema": "Prema Racing",
  "rb": "Racing Bulls",
  "rb f1 team": "Racing Bulls",
  "racing bulls": "Racing Bulls",
  "red bull": "Red Bull Racing",
  "kick sauber": "Sauber",
  "stake f1 team": "Sauber",
  "vcarb": "Racing Bulls",
  "visa cash app rb": "Racing Bulls",
  "van amersfoort": "Van Amersfoort Racing",
  mclaren: "McLaren",
};

function leaderboardTeamName(team: string): string {
  const resolved = displayName(getTeamName(displayName(team)));
  const withoutSeason = resolved.replace(/\s+[’']\d{2}$/, "");
  return LEAGUE_TEAM_NAMES[driverKey(withoutSeason)] ?? withoutSeason;
}

/**
 * Drivers who hide their online name show up as "<team> #<number>", which is
 * neither unique nor stable between races, so they can't have a profile.
 */
export function isNamedDriver(driver: DriverData): boolean {
  const name = displayName(driver["driver-name"] ?? "");
  if (!name) return false;
  if (driver["participant-data"]?.["show-online-names"] === false) return false;
  return !/^\d+ #\d+$/.test(name);
}

export function raceFormulaKey(session: TelemetrySession): string {
  return getFormulaComparisonKey(
    session["session-info"]?.formula,
    session["game-year"],
  );
}

export function isRaceSession(session: TelemetrySession): boolean {
  return /race/i.test(session["session-info"]?.["session-type"] ?? "");
}

export function namedDrivers(session: TelemetrySession): DriverData[] {
  return (session["classification-data"] ?? []).filter(isNamedDriver);
}

/** Everyone with a profile: who raced most recently first (by day), then A-Z. */
export function listDrivers(races: LeagueRace[]): LeagueDriver[] {
  const lastSeen = new Map<string, { name: string; last: number }>();
  for (const { session, file } of races) {
    const date = raceDate(file);
    const day = date
      ? new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
      : 0;
    for (const d of namedDrivers(session)) {
      const key = driverKey(d["driver-name"]);
      const entry = lastSeen.get(key);
      if (!entry) lastSeen.set(key, { name: displayName(d["driver-name"]), last: day });
      else if (day > entry.last) entry.last = day;
    }
  }
  return [...lastSeen.entries()]
    .sort((a, b) => b[1].last - a[1].last || a[1].name.localeCompare(b[1].name))
    .map(([key, v]) => ({ key, name: v.name }));
}

/**
 * The session as seen by `key`: that driver becomes the player. Returns null
 * when the driver wasn't in this session. The original saver's start reaction
 * time is theirs alone, so it is dropped for anyone else.
 */
export function asSeenBy(
  session: TelemetrySession,
  key: string,
): TelemetrySession | null {
  const drivers = session["classification-data"] ?? [];
  const target = drivers.find(
    (d) => isNamedDriver(d) && driverKey(d["driver-name"]) === key,
  );
  if (!target) return null;
  const copy = structuredClone(session);
  let wasPlayer = false;
  for (const d of copy["classification-data"]) {
    const isTarget =
      isNamedDriver(d) && driverKey(d["driver-name"]) === key && !wasPlayer;
    if (isTarget) wasPlayer = d["is-player"];
    d["is-player"] = isTarget;
  }
  if (!wasPlayer) {
    const info = copy["session-info"] as unknown as Record<string, unknown>;
    if ("start-reaction-time" in info) info["start-reaction-time"] = 0;
  }
  return copy;
}

// ---------------------------------------------------------------- results

export interface DriverResult {
  file: string;
  track: string;
  date: string;
  position: number | null;
  grid: number | null;
  status: string;
  points: number;
  bestLapMs: number | null;
  fastestLap: boolean;
  pole: boolean;
  field: number;
  /** Median clean lap: lap 1 and laps 7% off the driver's best are left out. */
  racePaceMs: number | null;
  overtakes: number;
  topSpeed: number | null;
  /** Warnings and penalties the game handed out. */
  incidents: number;
}

function racePace(d: DriverData): number | null {
  const laps = (d["session-history"]?.["lap-history-data"] ?? [])
    .slice(1)
    .filter((l) => (l["lap-valid-bit-flags"] & 1) === 1 && l["lap-time-in-ms"] > 0)
    .map((l) => l["lap-time-in-ms"]);
  if (!laps.length) return null;
  const best = Math.min(...laps);
  const clean = laps.filter((t) => t <= best * 1.07).sort((x, y) => x - y);
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
}

/** Local start time from the save's file name, e.g. ..._2026_09_30_19_49_22.json */
export function raceDate(file: string): Date | null {
  const m = file.match(/(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

function sessionDate(file: string): string {
  const m = file.match(/(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : "";
}

function finished(status: string): boolean {
  return status === "FINISHED" || status === "ACTIVE" || status === "";
}

export const RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/**
 * "Just in case" autosaves are written before the game sends the final
 * classification, so it is null there. The live lap data still has each
 * car's position, grid slot and status, and the lap history has their laps,
 * so the result is rebuilt from those (points by the standard F1 table).
 */
function resultFromLapData(d: DriverData) {
  const ld = (d["lap-data"] ?? {}) as unknown as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && v > 0 ? v : null);
  const position = num(ld["car-position"]);
  const status = typeof ld["result-status"] === "string" ? ld["result-status"] : "";
  const laps = d["session-history"]?.["lap-history-data"] ?? [];
  const times = laps
    .filter((l) => (l["lap-valid-bit-flags"] & 1) === 1)
    .map((l) => l["lap-time-in-ms"])
    .filter((t) => t > 0);
  return {
    position,
    grid: num(ld["grid-position"]),
    status,
    points:
      position != null && finished(status) ? (RACE_POINTS[position - 1] ?? 0) : 0,
    best: times.length ? Math.min(...times) : 0,
  };
}

function resultForDriver(race: LeagueRace, d: DriverData): DriverResult {
  const { session, file } = race;
  const key = driverKey(d["driver-name"]);
  const fastest = session.records?.fastest?.lap;
  const overtakes = session.overtakes?.records ?? [];
  const fc = d["final-classification"];
  const r = fc
    ? {
        position: fc.position ?? null,
        grid: fc["grid-position"] || null,
        status: fc["result-status"] ?? "",
        points: fc.points ?? 0,
        best: fc["best-lap-time-ms"] ?? 0,
      }
    : resultFromLapData(d);

  return {
    file,
    track: session["session-info"]?.["track-id"] ?? "",
    date: sessionDate(file),
    position: r.position,
    grid: r.grid,
    status: r.status,
    points: r.points,
    bestLapMs: r.best > 0 ? r.best : null,
    fastestLap:
      fastest != null &&
      (fastest["driver-index"] === d.index ||
        (fastest["driver-index"] == null &&
          driverKey(fastest["driver-name"] ?? "") === key)),
    pole: r.grid === 1,
    field: (session["classification-data"] ?? []).length,
    racePaceMs: racePace(d),
    overtakes: overtakes.filter(
      (o) => driverKey(o["overtaking-driver-name"] ?? "") === key,
    ).length,
    topSpeed: d["top-speed-kmph"] || null,
    incidents: (d["warning-penalty-history"] ?? []).length,
  };
}

/** One result per named driver per race. */
export function raceResults(race: LeagueRace): Map<string, DriverResult> {
  const out = new Map<string, DriverResult>();
  for (const d of race.session["classification-data"] ?? []) {
    if (!isNamedDriver(d)) continue;
    const key = driverKey(d["driver-name"]);
    if (out.has(key)) continue;
    out.set(key, resultForDriver(race, d));
  }
  return out;
}

export interface LeaderboardRow {
  key: string;
  name: string;
  races: number;
  wins: number;
  podiums: number;
  poles: number;
  fastestLaps: number;
  points: number;
  avgFinish: number | null;
  bestFinish: number | null;
  avgGain: number | null;
  dnfs: number;
}

export function leaderboard(races: LeagueRace[]): LeaderboardRow[] {
  const rows = new Map<string, LeaderboardRow & { finishes: number[]; gains: number[] }>();
  for (const race of races) {
    if (!isRaceSession(race.session)) continue;
    const names = new Map(
      namedDrivers(race.session).map((d) => [
        driverKey(d["driver-name"]),
        displayName(d["driver-name"]),
      ]),
    );
    for (const [key, r] of raceResults(race)) {
      const row =
        rows.get(key) ??
        {
          key,
          name: names.get(key) ?? key,
          races: 0,
          wins: 0,
          podiums: 0,
          poles: 0,
          fastestLaps: 0,
          points: 0,
          avgFinish: null,
          bestFinish: null,
          avgGain: null,
          dnfs: 0,
          finishes: [],
          gains: [],
        };
      row.races += 1;
      row.points += r.points;
      if (r.pole) row.poles += 1;
      if (r.fastestLap) row.fastestLaps += 1;
      if (!finished(r.status)) row.dnfs += 1;
      else if (r.position != null) {
        row.finishes.push(r.position);
        if (r.position === 1) row.wins += 1;
        if (r.position <= 3) row.podiums += 1;
        if (r.grid != null && r.grid > 0) row.gains.push(r.grid - r.position);
      }
      rows.set(key, row);
    }
  }
  const avg = (xs: number[]) =>
    xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  return [...rows.values()]
    .map(({ finishes, gains, ...row }) => ({
      ...row,
      avgFinish: avg(finishes),
      bestFinish: finishes.length ? Math.min(...finishes) : null,
      avgGain: avg(gains),
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        (a.avgFinish ?? 99) - (b.avgFinish ?? 99),
    );
}

/** Team standings include every classified car, even when its driver name is hidden. */
export function teamLeaderboard(races: LeagueRace[]): LeaderboardRow[] {
  const lastSeen = new Map<string, number>();
  const rows = new Map<
    string,
    LeaderboardRow & {
      finishes: number[];
      gains: number[];
      raceFiles: Set<string>;
    }
  >();

  for (const race of races) {
    if (!isRaceSession(race.session)) continue;
    const date = raceDate(race.file)?.getTime() ?? 0;
    for (const d of race.session["classification-data"] ?? []) {
      const name = leaderboardTeamName(d.team ?? "");
      if (!name) continue;
      const key = driverKey(name);
      const row =
        rows.get(key) ??
        {
          key,
          name,
          races: 0,
          wins: 0,
          podiums: 0,
          poles: 0,
          fastestLaps: 0,
          points: 0,
          avgFinish: null,
          bestFinish: null,
          avgGain: null,
          dnfs: 0,
          finishes: [],
          gains: [],
          raceFiles: new Set<string>(),
        };
      row.raceFiles.add(race.file);
      if (date >= (lastSeen.get(key) ?? Number.NEGATIVE_INFINITY)) {
        row.name = name;
        lastSeen.set(key, date);
      }

      const result = resultForDriver(race, d);
      row.points += result.points;
      if (result.pole) row.poles += 1;
      if (result.fastestLap) row.fastestLaps += 1;
      if (!finished(result.status)) row.dnfs += 1;
      else if (result.position != null) {
        row.finishes.push(result.position);
        if (result.position === 1) row.wins += 1;
        if (result.position <= 3) row.podiums += 1;
        if (result.grid != null && result.grid > 0) {
          row.gains.push(result.grid - result.position);
        }
      }
      rows.set(key, row);
    }
  }

  const avg = (values: number[]) =>
    values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : null;
  return [...rows.values()]
    .map(({ finishes, gains, raceFiles, ...row }) => ({
      ...row,
      races: raceFiles.size,
      avgFinish: avg(finishes),
      bestFinish: finishes.length ? Math.min(...finishes) : null,
      avgGain: avg(gains),
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        (a.avgFinish ?? 99) - (b.avgFinish ?? 99),
    );
}

export interface HeadToHeadRace {
  file: string;
  track: string;
  date: string;
  a: DriverResult;
  b: DriverResult;
  /** On-track passes of one on the other. */
  aPassedB: number;
  bPassedA: number;
  contact: number;
}

/** Totals for one side of a head to head. */
export interface HeadToHeadSide {
  ahead: number;
  qualiAhead: number;
  fasterLap: number;
  betterPace: number;
  points: number;
  wins: number;
  podiums: number;
  avgFinish: number | null;
  avgGrid: number | null;
  gained: number;
  overtakes: number;
  passedRival: number;
  topSpeed: number | null;
  incidents: number;
  dnfs: number;
}

export interface HeadToHead {
  races: HeadToHeadRace[];
  aAhead: number;
  bAhead: number;
  aFasterLap: number;
  bFasterLap: number;
  a: HeadToHeadSide;
  b: HeadToHeadSide;
  contact: number;
}

function pairStats(session: TelemetrySession, a: string, b: string) {
  let aPassedB = 0;
  let bPassedA = 0;
  for (const o of session.overtakes?.records ?? []) {
    const by = driverKey(o["overtaking-driver-name"] ?? "");
    const on = driverKey(o["overtaken-driver-name"] ?? "");
    if (by === a && on === b) aPassedB += 1;
    if (by === b && on === a) bPassedA += 1;
  }
  // Each driver carries the same pair list, so count it from one side only
  let contact = 0;
  const holder = (session["classification-data"] ?? []).find(
    (d) => isNamedDriver(d) && driverKey(d["driver-name"]) === a,
  );
  const collisions = (holder as unknown as {
    collisions?: {
      "collision-pairs"?: {
        "driver-1-name": string;
        "driver-2-name": string;
        "num-collisions": number;
      }[];
    };
  })?.collisions?.["collision-pairs"];
  for (const p of collisions ?? []) {
    const pair = [driverKey(p["driver-1-name"]), driverKey(p["driver-2-name"])];
    if (pair.includes(a) && pair.includes(b)) contact += p["num-collisions"] ?? 0;
  }
  return { aPassedB, bPassedA, contact };
}

/** Races both drivers were in, and who came out ahead. */
export function headToHead(races: LeagueRace[], a: string, b: string): HeadToHead {
  const shared: HeadToHeadRace[] = [];
  for (const race of races) {
    if (!isRaceSession(race.session)) continue;
    const results = raceResults(race);
    const ra = results.get(a);
    const rb = results.get(b);
    if (!ra || !rb) continue;
    shared.push({
      file: race.file,
      track: ra.track,
      date: ra.date,
      a: ra,
      b: rb,
      ...pairStats(race.session, a, b),
    });
  }
  shared.sort((x, y) => y.date.localeCompare(x.date));
  const rank = (r: DriverResult) =>
    finished(r.status) && r.position != null ? r.position : 1000;
  const avg = (xs: number[]) =>
    xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null;
  const side = (me: "a" | "b"): HeadToHeadSide => {
    const other = me === "a" ? "b" : "a";
    const mine = shared.map((r) => r[me]);
    const finishes = mine
      .filter((r) => finished(r.status) && r.position != null)
      .map((r) => r.position as number);
    const grids = mine.filter((r) => r.grid != null).map((r) => r.grid as number);
    const speeds = mine.filter((r) => r.topSpeed != null).map((r) => r.topSpeed as number);
    const beats = (pick: (r: DriverResult) => number | null) =>
      shared.filter((r) => {
        const x = pick(r[me]);
        const y = pick(r[other]);
        return x != null && y != null && x < y;
      }).length;
    return {
      ahead: shared.filter((r) => rank(r[me]) < rank(r[other])).length,
      qualiAhead: beats((r) => r.grid),
      fasterLap: beats((r) => r.bestLapMs),
      betterPace: beats((r) => r.racePaceMs),
      points: mine.reduce((n, r) => n + r.points, 0),
      wins: finishes.filter((p) => p === 1).length,
      podiums: finishes.filter((p) => p <= 3).length,
      avgFinish: avg(finishes),
      avgGrid: avg(grids),
      gained: mine.reduce(
        (n, r) =>
          finished(r.status) && r.position != null && r.grid != null
            ? n + (r.grid - r.position)
            : n,
        0,
      ),
      overtakes: mine.reduce((n, r) => n + r.overtakes, 0),
      passedRival: shared.reduce(
        (n, r) => n + (me === "a" ? r.aPassedB : r.bPassedA),
        0,
      ),
      topSpeed: speeds.length ? Math.max(...speeds) : null,
      incidents: mine.reduce((n, r) => n + r.incidents, 0),
      dnfs: mine.filter((r) => !finished(r.status)).length,
    };
  };
  const sa = side("a");
  const sb = side("b");
  return {
    races: shared,
    aAhead: sa.ahead,
    bAhead: sb.ahead,
    aFasterLap: sa.fasterLap,
    bFasterLap: sb.fasterLap,
    a: sa,
    b: sb,
    contact: shared.reduce((n, r) => n + r.contact, 0),
  };
}

export function formatLap(ms: number | null): string {
  if (!ms) return "—";
  const m = Math.floor(ms / 60000);
  const s = ((ms % 60000) / 1000).toFixed(3).padStart(6, "0");
  return `${m}:${s}`;
}

export function formatStatus(r: DriverResult): string {
  if (finished(r.status) && r.position != null) return `P${r.position}`;
  if (r.status === "DID_NOT_FINISH") return "DNF";
  if (r.status === "DISQUALIFIED") return "DSQ";
  return r.status ? r.status.replace(/_/g, " ").toLowerCase() : "—";
}
