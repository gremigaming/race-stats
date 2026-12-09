import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { driverKey } from "../../league/league";
import { incidentsOf, loadManifest, startedMs, loadRaceIndex, type RaceIncident, type RaceIndexEntry, type RaceManifest } from "../../viewer/format";
import { atFaultOf, carsOf, kindOf, severityOf, type IncidentKind } from "../../viewer/incidentKinds";
import { loadLeagueJson } from "../../league/liveData";

export type RaceRef = RaceIndexEntry & { base: string };

/** One incident of one race, with everything the incident viewer filters and sorts on. */
export interface Row {
  id: string;
  uid: string;
  race: RaceRef;
  k: number;
  inc: RaceIncident;
  sev: number;
  kind: IncidentKind;
  tap: boolean;
  cars: number[];
  names: string[];
  /** driverKey of each car, same order as cars. */
  keys: string[];
  fault: string[];
  /** Race time (session s) of the race's first lap start: clocks are shown from it. */
  start: number;
  /** Session time of the replay clock's 0: the race viewer's timeline and the staff grading form count from it. */
  clock0: number;
  /** When the race started (ms since epoch), for time ranges and chronological order. */
  at: number;
  /** The race file of the league data (for links to the safety rating), when the league call was found. */
  file?: string;
  /** The incident's one fixed id (league data), shown on the card and used by every link to it. */
  code?: string;
  /** The race's game session uid (league data). */
  sid?: string;
  /** ?inc= of the league call's race viewer link: the one number the safety rating and staff links share with this incident. */
  watchAt?: number;
  /** Every contact of the incident with its own call (league data), so a tap before the crash is not taken for the incident. */
  steps?: IncidentStep[];
  /** No touch at all (league data): shown as "no contact", timed from the closest moment. */
  nocontact?: boolean;
}

export const raceTime = (r: RaceIndexEntry) => startedMs(r.started);

/** Every race the viewer knows (newest first). */
export function useRaceIndex() {
  return useQuery({ queryKey: ["race-index"], queryFn: loadRaceIndex, staleTime: 60_000 });
}

/** Every stream, newest first, each in race order: a new stream starts after a 4 h gap. */
export function streamsOf(races: RaceRef[]): RaceRef[][] {
  const asc = [...races].sort((a, b) => raceTime(a) - raceTime(b));
  const groups: RaceRef[][] = [];
  for (const r of asc) {
    const g = groups[groups.length - 1];
    if (g && raceTime(r) - raceTime(g[g.length - 1]) < 4 * 3600_000) g.push(r);
    else groups.push([r]);
  }
  return groups.reverse();
}

/** The stream (one evening) a race belongs to. */
export function streamOf(races: RaceRef[], uid: string): RaceRef[] {
  return streamsOf(races).find((g) => g.some((r) => r.uid === uid)) ?? [];
}

/** The manifests of these races (cached: a finished race never changes). */
export function useManifests(uids: string[]) {
  const results = useQueries({
    queries: uids.map((uid) => ({
      queryKey: ["race-manifest", uid],
      queryFn: () => loadManifest(uid),
      staleTime: Infinity,
      gcTime: 30 * 60_000,
    })),
  });
  // the same Map until a manifest arrives, so everything built from it stays put between renders
  const stamp = uids.map((u, i) => `${u}@${results[i]?.dataUpdatedAt ?? 0}`).join("|");
  const map = useMemo(() => {
    const out = new Map<string, { manifest: RaceManifest; base: string }>();
    results.forEach((r, i) => {
      if (r.data) out.set(uids[i], r.data);
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
  return { map, loading: results.filter((r) => r.isLoading).length };
}

/** The replay clock as m:ss.s (70.4 s = "1:10.4"): the same clock and format as the race viewer
 * and the staff grading form's split windows (GreMi, 12 Nov 2026: type the time you see). */
export function replayClock(s: number) {
  const t = Math.max(0, Math.round(s * 10) / 10);
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, "0")}`;
}

/** Session time where the race's chunks begin (the race viewer counts ?inc= from here). */
export function chunkStart(m: RaceManifest) {
  const ks = m.chunks.map((n) => parseInt(n, 10)).filter(Number.isFinite);
  return ks.length ? Math.min(...ks) * (m.chunk_seconds || 10) : 0;
}

/** One collision of league/incidents.json (scripts/safety_rating.py): the FINAL call per driver,
 * with staff calls, grades and precedents applied ([points, "severity N/10, to blame (R..) ..; why"]). */
export interface LeagueCall {
  /** The incident's one fixed id (1128-SIL2-05, scripts/telemetry/incident_ids.py): the same on the SR page and staff page. */
  id?: string;
  /** The race's game session uid: the id the live server publishes the race under. */
  sid?: string;
  file: string;
  lap: number | null;
  type?: string;
  names: string[];
  lines: Record<string, [number, string]>;
  /** Race viewer link: ?inc= is the contact on the recording's clock (the manifests' clock). */
  watch?: string;
  /** Every contact of the incident in order: seconds after its first contact, the two drivers and the call on it. */
  steps?: IncidentStep[];
  /** Set for a call without any touch (failed take-out, unsafe rejoin, brake test, weaving): its time is the closest moment. */
  nocontact?: 1;
  /** The incident on the game's clock: first contact (t) to the last (te), car slots. */
  inc?: { t: number; te: number; pair?: number[]; names?: string[] };
}

export interface IncidentStep {
  dt: number;
  cars: string[];
  call: string;
  why: string;
  /** Set when this contact blames someone: the one the incident's call comes from. */
  fault?: 1;
  /** The severity of this touch for the driver at fault in it (1-10). */
  sev?: number;
}

/** league/incidents.json: the calls the safety rating uses, so the viewer shows the same severity and blame. */
export function useLeagueCalls() {
  return useQuery({
    queryKey: ["league-calls"],
    queryFn: () => loadLeagueJson<{ incidents: LeagueCall[] }>("incidents.json").then((d) => d.incidents ?? []),
    staleTime: 60_000,
  });
}

/** Race files whose incidents the live AI steward is still judging (scripts/ai_steward/live_calls.py):
 * they show "Being judged" instead of calls that would change a few minutes later. */
export function useBeingJudged() {
  return useQuery({
    queryKey: ["league-being-judged"],
    queryFn: () => loadLeagueJson<{ being_judged?: string[] }>("incidents.json").then((d) => d.being_judged ?? []),
    staleTime: 60_000,
    // while a race is being judged, look again every 10 s so its incidents show as soon as they are published
    refetchInterval: (q) => ((q.state.data as string[] | undefined)?.length ? 10_000 : false),
  });
}

/** One race the live AI steward is working on (live server /steward/progress, counts only). */
export interface StewardProgress {
  uid: string;
  track?: string;
  started?: string;
  finished: boolean;
  judged: boolean;
  /** Incidents (candidates) the steward found so far, and how many of them it has called. */
  found: number;
  judged_count: number;
  /** 0-100 (99 at most until the fail-safe passes). */
  pct: number;
}

const STEWARD_PROGRESS = "https://live.gremigaming.com/steward/progress";

/** How far the live steward is with each recent race (GreMi 2026-12-09: a percentage on "Being judged"),
 * polled every 5 s only while a race on the page is being judged. */
export function useStewardProgress(enabled: boolean) {
  return useQuery({
    queryKey: ["steward-progress"],
    queryFn: async () => {
      const ctl = new AbortController();
      const timer = window.setTimeout(() => ctl.abort(), 5_000);
      try {
        const r = await fetch(STEWARD_PROGRESS, { cache: "no-store", signal: ctl.signal });
        if (!r.ok) throw new Error("steward progress unavailable");
        return ((await r.json()) as { races?: StewardProgress[] }).races ?? [];
      } finally {
        window.clearTimeout(timer);
      }
    },
    enabled,
    retry: false,
    staleTime: 0,
    refetchInterval: enabled ? 5_000 : false,
  });
}

/** The steward progress of one race of the race index (the live server's uid is one of its ids). */
export function progressOf(r: RaceIndexEntry, all: StewardProgress[] | undefined): StewardProgress | null {
  if (!all?.length) return null;
  const ids = new Set(raceIds(r));
  return all.find((p) => ids.has(p.uid)) ?? null;
}

/** "64% (29 of 45 incidents judged)", "checking the race", or "judged, publishing". */
export function progressText(p: StewardProgress | null): string | null {
  if (!p) return null;
  if (p.judged) return "every call is in, publishing now";
  if (!p.found) return p.finished ? "checking the last lap" : "following the race";
  return `${p.pct}% (${p.judged_count} of ${p.found} incident${p.found === 1 ? "" : "s"} judged${p.finished ? "" : ", race still running"})`;
}

const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
const FILE_RE = /^Race_(?:\d+_)?(.+)_(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)_(\d\d)\.json$/;

/** The ?inc= time of a race viewer link (league data `watch` / grading `replay`), or null. */
export function watchTime(link?: string | null): number | null {
  const t = Number(/[?&]inc=([\d.]+)/.exec(link ?? "")?.[1]);
  return Number.isFinite(t) ? t : null;
}

/** The recording a race viewer link plays (/race/<recording>?inc=..): the race's one fixed id.
 * GreMi, 16 Nov 2026: the league data names races by their race file (Race_Sakhir_...), the viewer by
 * its recording (..._Bahrain_Race); guessing one from the other by track name lost Bahrain. */
export function watchRec(link?: string | null): string | null {
  const m = /\/race\/([^/?#]+)/.exec(link ?? "");
  return m ? decodeURIComponent(m[1]) : null;
}

/** The game's car slots of a race viewer link (&car=4,5,8): the same numbers the viewer's incidents use. */
export function watchCars(link?: string | null): number[] {
  return (/[?&]car=([\d,]+)/.exec(link ?? "")?.[1] ?? "").split(",").filter(Boolean).map(Number);
}

/** Every id this race is known by (live server uid, site bundle id, game session uid). */
export const raceIds = (r: RaceIndexEntry): string[] => [r.uid, ...(r.ids ?? []), ...(r.session_uid ? [r.session_uid] : [])];

/** How far a link's ?inc= / ?at= time is from this incident (it is either on the recording's clock or the
 * replay clock). Inside the incident = 0: a contact in the middle of a long incident is still that incident. */
export function atDistance(inc: RaceIncident, t: number, cs: number) {
  const off = (x: number) => Math.max(0, inc.t0 - x, x - (inc.t1 ?? inc.t0));
  return Math.min(off(t), off(t + cs));
}

/**
 * The one incident a link means: within 3 s of its contact time, the most of its cars (slots) or
 * drivers taking part first, then the closest start. The SR page, staff page and incident viewer all
 * resolve links through this, and scripts/telemetry/check_incident_links.py does the same at build time.
 */
export function pickIncident<T>(
  items: T[],
  incOf: (x: T) => RaceIncident,
  t: number,
  cs: number,
  overlap: (x: T) => number,
): T | null {
  let best: T | null = null;
  let bestS = Infinity;
  for (const x of items) {
    const inc = incOf(x);
    const d = atDistance(inc, t, cs);
    if (d >= 3) continue;
    const near = Math.min(Math.abs(t - inc.t0), Math.abs(t + cs - inc.t0));
    const s = d - overlap(x) * 10 + near * 0.01;
    if (s < bestS) {
      best = x;
      bestS = s;
    }
  }
  return best;
}

/** Race file track names the viewer knows by another name (the game's recording uses the country). */
const TRACK_ALIAS: Record<string, string> = { sakhir: "bahrain" };
const trackKey = (x: string) => {
  const k = norm(x).replace(/justincase|manual/g, "");
  return TRACK_ALIAS[k] ?? k;
};
/** A race file's track (Sakhir, Silverstone_Reverse, Brazil_Just_in_case) is this viewer track. */
export function sameTrack(fileTrack: string, viewerTrack: string) {
  const f = trackKey(fileTrack);
  const v = trackKey(viewerTrack);
  return f === v || (f.endsWith("reverse") && !v.endsWith("reverse") && f.slice(0, -7) === v);
}

/** The race of a race file, by time (only for league data that has no race viewer link). */
export function raceOfFile<R extends RaceIndexEntry>(races: R[], file: string): R | null {
  const m = FILE_RE.exec(file.split("/").pop() ?? file);
  if (!m) return null;
  const ft = Date.UTC(+m[2], +m[3] - 1, +m[4], +m[5], +m[6], +m[7]);
  let best: R | null = null;
  let bestD = Infinity;
  for (const r of races) {
    if (!sameTrack(m[1], r.track)) continue;
    const d = ft - raceTime(r);
    if (d < -10 * 60_000 || d > 4 * 3600_000 || Math.abs(d) >= bestD) continue;
    best = r;
    bestD = Math.abs(d);
  }
  return best;
}

/** The race a league call / SR item belongs to: its race viewer link's recording, else its race file. */
export function raceOfCall<R extends RaceIndexEntry>(races: R[], file: string, watch?: string | null, sid?: string | null): R | null {
  if (sid) {
    const r = races.find((x) => raceIds(x).includes(sid));
    if (r) return r;
  }
  const rec = watchRec(watch);
  if (rec) {
    const r = races.find((x) => raceIds(x).includes(rec));
    if (r) return r;
  }
  return raceOfFile(races, file);
}

/** The incident viewer's query for one incident (SR page, What I learned; the staff page builds the same in
 * race-control-stats staff/races.py viewer_url): the recording (which race), contact time and car slots
 * (which incident), race file, lap and drivers only as fallback for links without a race viewer link. */
export function viewerQuery(
  file: string,
  lap: number | null | undefined,
  names: string[],
  watch?: string | null,
  ref?: { id?: string; sid?: string } | null,
) {
  const q = new URLSearchParams();
  // GreMi, 1 Dec 2026: the incident's own id opens exactly that incident; the rest is only the fallback
  if (ref?.id) q.set("id", ref.id);
  if (ref?.sid) q.set("sid", ref.sid);
  const rec = watchRec(watch);
  if (rec) q.set("rec", rec);
  q.set("file", file.split("/").pop() ?? file);
  if (lap != null) q.set("lap", String(lap));
  q.set("with", names.join("|"));
  const at = watchTime(watch);
  if (at != null) q.set("at", at.toFixed(1));
  const cars = watchCars(watch);
  if (cars.length) q.set("car", cars.join(","));
  return q.toString();
}

/** The calls of one race: the ones whose race viewer link plays this race (race file + time without one). */
export function callsOfRace(race: RaceRef, calls: LeagueCall[] | undefined): LeagueCall[] {
  if (!calls?.length) return [];
  const ids = raceIds(race);
  return calls.filter((c) => {
    // the race's session uid first: the live server's races have no recording name (Race 2 of 28 Nov lost its calls)
    if (c.sid && ids.includes(c.sid)) return true;
    const rec = watchRec(c.watch);
    if (rec && ids.includes(rec)) return true;
    if (c.sid || rec) return false;
    return raceOfFile([race], c.file) != null;
  });
}

const TYPE_KIND: Record<string, IncidentKind> = {
  "Rear-end": "rear", "Moved across alongside": "side", "Late lunge / divebomb": "lunge", "Unsafe rejoin": "rejoin",
  "Blocking / brake-check": "block", Retaliation: "retaliation", "Lost control": "control", "Chain reaction": "control",
  "Racing incident": "racing", "Not an incident": "tap",
};

/** The final call on this incident (staff call, grade or precedent over the rulebook), when the league data has it. */
function finalCall(inc: RaceIncident, cars: number[], names: string[], calls: LeagueCall[], cs: number) {
  const keys = new Set(names.map(driverKey));
  // the other way round from a link: which call's contact belongs to this incident (its slots, then names)
  let best: LeagueCall | null = null;
  let bestS = Infinity;
  for (const c of calls) {
    const t = watchTime(c.watch);
    if (t == null) continue;
    const d = atDistance(inc, t, cs);
    if (d >= 3) continue;
    const slots = watchCars(c.watch);
    const ov = slots.length ? slots.filter((x) => cars.includes(x)).length : c.names.filter((n) => keys.has(driverKey(n))).length;
    if (!ov) continue;
    const s = d - ov * 10 + Math.min(Math.abs(t - inc.t0), Math.abs(t + cs - inc.t0)) * 0.01;
    if (s < bestS) {
      best = c;
      bestS = s;
    }
  }
  if (!best) return null;
  return callInfo(best);
}

/** Who a league call blames, its severity and its explanation. */
function callInfo(call: LeagueCall) {
  const lines = Object.entries(call.lines);
  const sevOf = (t: string) => Number(/severity (\d+)\/10/.exec(t)?.[1] ?? 0);
  const fault = lines.filter(([, [p]]) => p < 0);
  const sev = Math.max(0, ...(fault.length ? fault : lines).map(([, [, t]]) => sevOf(t)));
  const why = lines.map(([, [, t]]) => t.split("; ").slice(1).join("; ")).find(Boolean) ?? "";
  return { call, fault: fault.map(([n]) => n), sev, why };
}

/** A race the AI steward judged (every November 2026 race after the re-judge, and live-judged races): its calls
 * are the incidents. GreMi, 30 Nov 2026: no incident from the fault engine in the viewer for those races. */
export const aiJudged = (calls: LeagueCall[]) => calls.some((c) => Object.values(c.lines).some(([, t]) => /\(AI steward\)/.test(t)));

/** GreMi, 30 Nov + 1 Dec 2026: from November on only the AI steward's calls are incidents, never the fault
 * engine's (incident viewer, race viewer panel and pop-ups). A finished race without calls yet shows none. */
export const AI_ONLY_FROM = Date.UTC(2026, 10, 1);
export const aiOnly = (race: RaceIndexEntry, m?: RaceManifest) => raceTime(race) >= AI_ONLY_FROM && m?.finished !== false;

/** The viewer type of an AI steward call, from its type text. */
export function aiKind(type: string | undefined, faulted: boolean): IncidentKind {
  const t = (type ?? "").toLowerCase();
  if (!faulted) return /not an incident|light|no incident|not weaving/.test(t) ? "tap" : "racing";
  if (/payback|revenge|on purpose|retaliat|take .*out/.test(t)) return "retaliation";
  if (/rejoin/.test(t)) return "rejoin";
  if (/lost control|slid|sliding|spin/.test(t)) return "control";
  if (/lunge|divebomb|dive|not alongside|from far back|braked too late|too quick|too fast/.test(t)) return "lunge";
  if (/rear|ran into the|hit the car ahead|hit a |tap/.test(t)) return "rear";
  if (/block|brake check|brake test|braked too early|weav|late move|defen|lift/.test(t)) return "block";
  return "side";
}

/** A touch with a fault call shows that call only, never also a 'racing incident' row at the same moment
 * (GreMi, 1 Dec 2026; scripts/safety_rating.py drops them too, this keeps older data right). */
export function oneCallPerTouch(steps?: IncidentStep[]) {
  if (!steps) return steps;
  const pair = (s: IncidentStep) => [...s.cars].map(driverKey).sort().join("|");
  return steps.filter((s) => s.fault || !steps.some((o) => o.fault && pair(o) === pair(s) && Math.abs(o.dt - s.dt) < 0.3));
}

/** Rows from the AI steward's calls: one per call, on the manifest's incident at that moment when there is one
 * (its place on the track); a call without contact (brake test, weaving, ...) gets its own row. */
function rowsFromCalls(race: RaceRef, m: RaceManifest, calls: LeagueCall[]): Row[] {
  const name = (car: number) => m.cars[String(car)]?.name ?? `Car ${car}`;
  const start = m.lap_starts?.[0] ?? chunkStart(m);
  const at = raceTime(race);
  const cs = chunkStart(m);
  const found = incidentsOf(m);
  const out: Row[] = [];
  calls.forEach((c, k) => {
    const t = watchTime(c.watch);
    if (t == null) return;
    const info = callInfo(c);
    let cars = watchCars(c.watch);
    const near = c.nocontact ? null : pickIncident(found, (x) => x, t, cs, (x) => carsOf(x).filter((y) => cars.includes(y)).length);
    if (!cars.length && near) cars = carsOf(near);
    const names = cars.length ? cars.map(name) : c.names;
    const carOf = (n: string) => cars[names.findIndex((x) => driverKey(x) === driverKey(n))];
    const faultCars = info.fault.map(carOf).filter((x): x is number => x !== undefined);
    const dur = c.inc ? Math.max(0.5, c.inc.te - c.inc.t) : 1;
    const base: RaceIncident = near
      ? { ...near, t0: t, t1: t + dur }   // the call's own time: an engine incident around it can start much earlier
      : { t0: t, t1: t + dur, lap: c.lap ?? 0, dist: 0, x: NaN, z: NaN, contacts: [], drivers: cars.map((car) => ({ car, role: "contact" })) };
    const kind = aiKind(c.type, info.fault.length > 0);
    // the touch the call is about: the worst at-fault touch (earliest on a tie), else the first touch
    const fs = (c.steps ?? []).filter((s) => s.fault);
    const worst = fs.reduce<IncidentStep | null>((b, s) => (!b || (s.sev ?? 0) > (b.sev ?? 0) ? s : b), null);
    const focus = worst && worst.dt > 0.2 ? t + worst.dt : undefined;
    // the drivers and their part come from the call too, never from the engine's incident at that moment
    const drivers = cars.map((car) => ({
      ...(base.drivers.find((d) => d.car === car) ?? { car, role: "contact" }),
      verdict: faultCars.includes(car) ? "At fault" : "Not at fault",
    }));
    const inc: RaceIncident = {
      ...base,
      focus,
      drivers,
      verdict: {
        severity: info.sev,
        at_fault: faultCars[0] ?? null,
        rule: faultCars.length > 1 ? "R8" : "AI",
        verdict: info.fault.length ? `${info.fault.join(" + ")} at fault` : kind === "racing" ? "Racing incident" : "Nobody at fault",
        why: info.why,
      },
    };
    out.push({
      id: c.id ?? `${race.uid}:ai${k}`,
      code: c.id,
      sid: c.sid,
      uid: race.uid,
      race,
      k,
      inc,
      sev: kind === "tap" ? Math.min(info.sev, 1) : info.sev,
      kind,
      tap: kind === "tap",
      cars,
      names,
      keys: names.map(driverKey),
      fault: info.fault.map(driverKey),
      start,
      clock0: cs,
      at,
      file: c.file,
      watchAt: t,
      steps: oneCallPerTouch(c.steps),
      nocontact: !!c.nocontact,
    });
  });
  return out;
}

export function rowsOf(race: RaceRef, m: RaceManifest, calls: LeagueCall[] = []): Row[] {
  if (aiJudged(calls) || aiOnly(race, m)) return rowsFromCalls(race, m, calls);
  const name = (car: number) => m.cars[String(car)]?.name ?? `Car ${car}`;
  const start = m.lap_starts?.[0] ?? chunkStart(m);
  const at = raceTime(race);
  return incidentsOf(m).map((inc0, k) => {
    const cars = carsOf(inc0);
    const names = cars.map(name);
    // GreMi, 6 Nov 2026: the viewer shows the same call as the safety rating and the staff page
    const fc = calls.length ? finalCall(inc0, cars, names, calls, chunkStart(m)) : null;
    let inc = inc0;
    if (fc && inc0.verdict) {
      const carOf = (n: string) => cars[names.findIndex((x) => driverKey(x) === driverKey(n))];
      const faultCars = fc.fault.map(carOf).filter((c): c is number => c !== undefined);
      inc = {
        ...inc0,
        verdict: {
          ...inc0.verdict,
          severity: fc.sev || inc0.verdict.severity,
          at_fault: faultCars[0] ?? null,
          rule: faultCars.length > 1 ? "R8" : inc0.verdict.rule,
          verdict: fc.fault.length ? `${fc.fault.join(" + ")} at fault` : inc0.verdict.at_fault == null ? inc0.verdict.verdict : "Nobody at fault",
          why: fc.why || inc0.verdict.why,
        },
      };
    }
    const kind = (fc?.call.type && TYPE_KIND[fc.call.type]) || kindOf(inc);
    return {
      id: `${race.uid}:${k}`,
      uid: race.uid,
      race,
      k,
      inc,
      sev: kind === "tap" ? Math.min(severityOf(inc), 1) : severityOf(inc),
      kind,
      tap: kind === "tap",
      cars,
      names,
      keys: names.map(driverKey),
      fault: fc ? fc.fault.map(driverKey) : atFaultOf(inc).map((c) => driverKey(name(c))),
      start,
      clock0: chunkStart(m),
      at,
      file: fc?.call.file,
      code: fc?.call.id,
      sid: fc?.call.sid,
      watchAt: watchTime(fc?.call.watch) ?? undefined,
      steps: oneCallPerTouch(fc?.call.steps),
    };
  });
}

/** The race viewer's incidents (panel, pop-ups, broadcast camera): the AI steward's calls for races it judged
 * and every finished race from November on; older races keep the bundle's incidents. */
export function viewerIncidents(m: RaceManifest, calls: LeagueCall[] | undefined): RaceIncident[] {
  const race = { uid: m.uid, session_uid: m.session_uid, started: m.started, track: m.track, session: m.session, laps: m.laps, cars: 0, base: "" } as RaceRef;
  const mine = callsOfRace(race, calls);
  if (aiJudged(mine) || aiOnly(race, m)) return rowsFromCalls(race, m, mine).map((r) => r.inc).sort((a, b) => a.t0 - b.t0);
  return incidentsOf(m);
}

export const biggestFirst = (a: Row, b: Row) => b.sev - a.sev || b.cars.length - a.cars.length || a.at - b.at || a.inc.t0 - b.inc.t0;
export const chronological = (a: Row, b: Row) => a.at - b.at || a.inc.t0 - b.inc.t0;
