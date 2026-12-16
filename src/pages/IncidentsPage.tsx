import { ArrowLeft, ChevronDown, ChevronLeft, Clapperboard, Eye, EyeOff, Flame, PanelRight, Pause, Play, RotateCcw, ShieldCheck, SlidersHorizontal, Swords, TriangleAlert, Trophy, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useBackNavigation } from "../hooks/useBackNavigation";
import { useStewardSignal } from "../hooks/useStewardSignal";
import { aiJudged, aiOnly, callsOfRace, pickIncident, raceOfCall, raceOfFile, chronological, biggestFirst, chunkStart, raceTime, replayClock, rowsOf, streamOf, streamsOf, progressOf, progressText, useBeingJudged, useLeagueCalls, useStewardProgress, useManifests, useRaceIndex, type RaceRef, type Row } from "../components/incidents/data";
import { IncidentStrip } from "../components/incidents/IncidentStrip";
import { CAR_COLORS, IncidentMap, type Clock, type IncidentSeries } from "../components/incidents/IncidentMap";
import { KIND_META, KIND_ORDER, type IncidentKind } from "../viewer/incidentKinds";
import { IconButton } from "../viewer/panels";
import type { MapPin } from "../viewer/scene";
import { driverKey } from "../league/league";
import { SEV_CLASS_META, sevClass, sevPoints, srNum, srSettings, type SrSettings } from "../league/safety";
import { useTelemetry } from "../context/TelemetryContext";
import { AddPoints, EditItemPoints } from "../components/staff/StaffEdit";
import { canEdit } from "../league/appEdits";
import type { SafetyItem } from "../league/safety";

/**
 * The incident viewer (GreMi, 5 Nov 2026): every incident, easy to find. A race's full track with
 * its biggest incidents as coloured markers (by type), a list biggest-first or in race order,
 * filters for drivers (also driver vs driver), types and a time range, a few fun "awards" over
 * that range, and each incident replayed on the map with the cars' lines and inputs.
 */

type Range = "stream" | "week" | "month" | "all";
const RANGES: { key: Range; label: string }[] = [
  { key: "stream", label: "This stream" },
  { key: "week", label: "7 days" },
  { key: "month", label: "30 days" },
  { key: "all", label: "All" },
];
const TOP_PINS = 5;
const SPEEDS = [0.25, 0.5, 1];

const dateLabel = (r: RaceRef) =>
  new Date(raceTime(r)).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const short = (r: RaceRef) => `${r.track} · ${new Date(raceTime(r)).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;

/** "Severity 2/10 (small, 1-3): the driver to blame loses 0.5" from the live SR settings, so it matches the SR page. */
function sevCost(sev: number, settings: SrSettings) {
  const c = sevClass(sev);
  return `Severity ${sev}/10 (${SEV_CLASS_META[c].label.toLowerCase()}, ${SEV_CLASS_META[c].range}): the driver to blame loses ${srNum(sevPoints(sev, settings))} SR points, shared blame half`;
}

function SevBadge({ sev, big }: { sev: number; big?: boolean }) {
  const { league } = useTelemetry();
  const cls = sev >= 8 ? "bg-red-500 text-white" : sev >= 6 ? "bg-orange-500 text-black" : sev >= 4 ? "bg-amber-400/80 text-black" : "bg-zinc-600 text-zinc-100";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-md font-mono font-bold tabular-nums ${cls} ${big ? "h-9 w-9 text-base" : "h-6 w-6 text-xs"}`} title={sevCost(sev, srSettings(league?.safetyData))}>
      {sev}
    </span>
  );
}

function KindPill({ kind, nocontact }: { kind: IncidentKind; nocontact?: boolean }) {
  const m = KIND_META[kind];
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: m.color }} title={nocontact ? "The cars never touched: judged on the move itself" : m.hint}>
      <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
      {m.label}
      {nocontact && <span className="font-normal text-zinc-400">· no contact</span>}
    </span>
  );
}

export function IncidentsPage() {
  const { formulaKey } = useParams<{ formulaKey: string }>();
  const [params, setParams] = useSearchParams();
  const { league } = useTelemetry();
  // Back = the page the user came from (their SR page, a race, ...); home only when opened from a link
  const goBack = useBackNavigation(`/${formulaKey ?? ""}`);
  // GreMi's streaming PC only (opt-in): switches OBS to the steward scene while this page is open
  const steward = useStewardSignal();
  const index = useRaceIndex();
  const races = useMemo(() => (index.data ?? []).filter((r) => /race/i.test(r.session)), [index.data]);

  // ---- filters (in the URL, so a view can be shared)
  const set = (patch: Record<string, string | null>) =>
    setParams(
      (cur) => {
        const next = new URLSearchParams(cur);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === "") next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );
  const range = (params.get("range") as Range) || "stream";
  const raceUid = params.get("race") && races.some((r) => r.uid === params.get("race")) ? params.get("race")! : (races[0]?.uid ?? "");
  const race = races.find((r) => r.uid === raceUid) ?? null;
  const drivers = (params.get("d") ?? "").split(",").filter(Boolean);
  const sort = params.get("sort") === "time" ? "time" : "big";
  const scope = params.get("scope") === "range" ? "range" : "race";
  const hidden = new Set((params.get("hide") ?? "").split(",").filter(Boolean) as IncidentKind[]);
  const allPins = params.get("pins") === "all";
  const openId = params.get("inc");
  const track = params.get("track") ?? "";

  // ---- the races in the time range (and the race on the map)
  const inRange = useMemo(() => {
    if (!race) return [];
    const now = Date.now();
    let list: RaceRef[];
    if (range === "stream") list = streamOf(races, race.uid);
    else if (range === "all") list = races;
    else list = races.filter((r) => now - raceTime(r) <= (range === "week" ? 7 : 30) * 86400_000);
    if (track) list = list.filter((r) => r.track === track);
    return list;
  }, [races, race, range, track]);
  /** Every race of the selected race's stream (one evening, all tracks). */
  // (the newest stream by default, stepped with the arrows; never tied to the race or track picked below)
  const streams = useMemo(() => streamsOf(races), [races]);
  const streamParam = params.get("stream");
  const streamIdx = Math.max(0, streams.findIndex((g) => g.some((r) => r.uid === streamParam)));
  const streamRaces = useMemo(() => streams[streamIdx] ?? [], [streams, streamIdx]);
  const uids = useMemo(
    () => [...new Set([raceUid, ...inRange.map((r) => r.uid), ...streamRaces.map((r) => r.uid)].filter(Boolean))],
    [raceUid, inRange, streamRaces],
  );
  const { map: manifests, loading } = useManifests(uids);
  const { data: leagueCalls } = useLeagueCalls();
  // races the AI steward judged count its calls, not the fault engine's incidents of the race index
  const aiCount = useMemo(() => {
    const out = new Map<string, number>();
    if (!leagueCalls?.length) return out;
    for (const r of races) {
      const cs = callsOfRace(r, leagueCalls);
      if (aiJudged(cs) || aiOnly(r)) out.set(r.uid, cs.length);
    }
    return out;
  }, [races, leagueCalls]);
  const { data: beingJudged } = useBeingJudged();
  /** Races the live steward is still judging: no incidents shown until every call is in (GreMi 30 Nov 2026). */
  const judging = useMemo(() => {
    const out = new Set<string>();
    for (const f of beingJudged ?? []) {
      const r = raceOfFile(races, f);
      if (r) out.add(r.uid);
    }
    return out;
  }, [beingJudged, races]);
  /** Races of this page still being judged, with the steward's progress (GreMi 2026-12-09: show a percentage). */
  const judgingHere = useMemo(
    () => races.filter((r) => judging.has(r.uid) && (scope === "range" ? inRange.some((x) => x.uid === r.uid) : r.uid === raceUid)),
    [races, judging, scope, inRange, raceUid],
  );
  const { data: progress } = useStewardProgress(judgingHere.length > 0);
  // a race just came out of "being judged": load its calls now, not after the minute the calls are cached for
  const queryClient = useQueryClient();
  const judgedCount = beingJudged?.length ?? 0;
  const lastJudged = useRef(judgedCount);
  useEffect(() => {
    if (judgedCount < lastJudged.current) void queryClient.invalidateQueries({ queryKey: ["league-calls"] });
    lastJudged.current = judgedCount;
  }, [judgedCount, queryClient]);

  const rowsByRace = useMemo(() => {
    const out = new Map<string, Row[]>();
    for (const r of [...inRange, ...streamRaces, ...(race ? [race] : [])]) {
      const m = manifests.get(r.uid);
      if (m && !out.has(r.uid)) out.set(r.uid, judging.has(r.uid) ? [] : rowsOf(r, m.manifest, callsOfRace(r, leagueCalls)));
    }
    return out;
  }, [inRange, streamRaces, race, manifests, leagueCalls, judging]);
  const rangeRows = useMemo(() => inRange.flatMap((r) => rowsByRace.get(r.uid) ?? []), [inRange, rowsByRace]);
  const raceRows = rowsByRace.get(raceUid) ?? [];

  // ---- who's in there (for the driver filter)
  const driverOptions = useMemo(() => {
    const count = new Map<string, { name: string; n: number }>();
    for (const r of [...rangeRows, ...raceRows])
      r.keys.forEach((k, i) => {
        if (r.tap) return;
        const c = count.get(k) ?? { name: r.names[i], n: 0 };
        c.n++;
        count.set(k, c);
      });
    return [...count.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [rangeRows, raceRows]);
  const nameOf = (key: string) => driverOptions.find((d) => d.key === key)?.name ?? key;

  /** The filter: one driver = their incidents; two or more = incidents between them. Taps only between exactly the picked drivers. */
  const match = (r: Row) => {
    if (r.tap) return drivers.length >= 2 && r.keys.every((k) => drivers.includes(k));
    if (hidden.has(r.kind)) return false;
    if (!drivers.length) return true;
    const hit = r.keys.filter((k) => drivers.includes(k)).length;
    return drivers.length === 1 ? hit >= 1 : hit >= 2;
  };
  const order = sort === "time" ? chronological : biggestFirst;
  const listRows = useMemo(() => (scope === "range" ? rangeRows : raceRows).filter(match).sort(order), [scope, rangeRows, raceRows, params]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- markers: this race's incidents numbered biggest first; the top 5, or all that match a driver filter
  const raceRanked = useMemo(() => raceRows.filter(match).sort(biggestFirst), [raceRows, params]); // eslint-disable-line react-hooks/exhaustive-deps
  const rank = new Map(raceRanked.map((r, i) => [r.id, i + 1]));
  const open = [...rangeRows, ...raceRows].find((r) => r.id === openId) ?? null;
  const pinRows = drivers.length || allPins ? raceRanked : raceRanked.filter((r) => !r.tap).slice(0, TOP_PINS);
  if (open && open.uid === raceUid && !pinRows.includes(open)) pinRows.push(open);
  const pins: MapPin[] = pinRows.map((r) => ({
    id: r.id,
    x: r.inc.x,
    z: r.inc.z,
    color: KIND_META[r.kind].color,
    r: 11 + Math.round(r.sev * 1.3),
    label: String(rank.get(r.id) ?? ""),
    sev: r.sev,
    title: `#${rank.get(r.id)} ${r.names.slice(0, 3).join(" & ")} · ${KIND_META[r.kind].label} · ${r.sev}/10${r.inc.lap ? ` · lap ${r.inc.lap}` : ""}`,
    active: r.id === openId,
    dim: !!openId && r.id !== openId,
  }));

  /** First click: show it (data + where on the track). Clicking the same one again plays it. */
  const openRow = (r: Row) => {
    if (r.id === openId) {
      clockRef.current.run++;
      return;
    }
    set({ inc: r.id, race: r.uid !== raceUid ? r.uid : raceUid });
  };

  // ---- playback of the open incident
  const clockRef = useRef<Clock>({ t: 0, playing: false, rate: 0.5, run: 0 });
  const [tick, setTick] = useState<{ t: number; playing: boolean; phase: string }>({ t: 0, playing: false, phase: "done" });
  const [series, setSeries] = useState<IncidentSeries | null>(null);
  const [rate, setRate] = useState(0.5);
  useEffect(() => setSeries(null), [openId]);
  const mapRace = manifests.get(raceUid);
  const openHere = open && open.uid === raceUid ? open : null;
  const carOrder = openHere ? openHere.cars.slice(0, CAR_COLORS.length) : [];

  // ---- the fun bit: awards over the time range
  const filteredRange = rangeRows.filter(match);
  // the stream's biggest, over every track raced that evening
  const streamTop = streamRaces
    .flatMap((r) => rowsByRace.get(r.uid) ?? [])
    .filter((r) => !r.tap)
    .sort(biggestFirst)
    .slice(0, 10);
  const top = (rows: Row[]) => rows.filter((r) => !r.tap).sort(biggestFirst)[0] ?? null;
  const biggest = top(filteredRange);
  const wanted = useMemo(() => {
    const m = new Map<string, { n: number; sev: number }>();
    for (const r of filteredRange) for (const k of r.fault) m.set(k, { n: (m.get(k)?.n ?? 0) + 1, sev: (m.get(k)?.sev ?? 0) + r.sev });
    return [...m.entries()].sort((a, b) => b[1].sev - a[1].sev)[0] ?? null;
  }, [filteredRange]);
  const grudge = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of filteredRange) {
      if (r.tap || r.sev < 2) continue;
      const ks = [...new Set(r.keys)].sort();
      for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) m.set(`${ks[i]}|${ks[j]}`, (m.get(`${ks[i]}|${ks[j]}`) ?? 0) + 1);
    }
    const best = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    return best && best[1] >= 2 ? { pair: best[0].split("|"), n: best[1] } : null;
  }, [filteredRange]);
  const clean_ = useMemo(() => {
    // most races in range without being at fault once
    const racesOf = new Map<string, Set<string>>();
    for (const r of inRange)
      for (const d of r.drivers ?? []) {
        const k = driverKey(d);
        (racesOf.get(k) ?? racesOf.set(k, new Set()).get(k)!).add(r.uid);
      }
    const guilty = new Set(rangeRows.flatMap((r) => r.fault));
    const best = [...racesOf.entries()].filter(([k]) => !guilty.has(k)).sort((a, b) => b[1].size - a[1].size)[0];
    return best && best[1].size >= 2 ? { key: best[0], n: best[1].size } : null;
  }, [inRange, rangeRows]);
  const rangeLabel = RANGES.find((r) => r.key === range)?.label ?? "";

  // ---- driver vs driver: the open incident's first two drivers over the range
  const versus = useMemo(() => {
    if (!open || open.keys.length < 2) return null;
    const [a, b] = open.keys;
    const between = rangeRows.filter((r) => !r.tap && r.keys.includes(a) && r.keys.includes(b));
    return {
      a,
      b,
      n: between.length,
      fa: between.filter((r) => r.fault.includes(a)).length,
      fb: between.filter((r) => r.fault.includes(b)).length,
    };
  }, [open, rangeRows]);

  // ---- a link from a safety rating / staff incident (?rec=<recording>&file=Race_<track>_<date>.json&at=&car=&with=):
  // find the race (by its recording; the race file only for old links), then the incident at that contact
  const fileParam = params.get("file");
  const recParam = params.get("rec");
  const withParam = params.get("with");
  // GreMi, 1 Dec 2026: every incident has one id (?id=1128-SIL2-05) and its race the game's session uid (?sid=)
  const idParam = params.get("id");
  const sidParam = params.get("sid");
  const [lostLink, setLostLink] = useState<string | null>(null);
  useEffect(() => {
    if ((!fileParam && !recParam && !sidParam && !idParam) || !races.length) return;
    if (params.get("race") && !fileParam && !recParam && !sidParam) return;   // race already picked: only the incident is left
    // an id alone: its league call names the race
    const call = idParam ? leagueCalls?.find((c) => c.id === idParam) : undefined;
    if (idParam && !fileParam && !recParam && !sidParam && !call && !leagueCalls) return;   // still loading
    const sid = sidParam ?? call?.sid;
    const file = fileParam ?? call?.file ?? "";
    const watch = recParam ? `/race/${encodeURIComponent(recParam)}` : call?.watch;
    const best = sid || watch ? raceOfCall(races, file, watch, sid) : raceOfFile(races, file);
    // GreMi, 16 Nov 2026: never show another race instead; say this one is not in the viewer
    setLostLink(best ? null : `${(file || recParam || idParam || "").replace(/\.json$/, "").replace(/_/g, " ")} has no replay in the incident viewer.`);
    if (best) set({ race: best.uid, file: null, rec: null, sid: null, inc: null });
    else set({ file: null, rec: null, sid: null, id: null, with: null, lap: null, at: null, car: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileParam, recParam, sidParam, idParam, races, leagueCalls]);
  useEffect(() => {
    if (fileParam || recParam || sidParam || !(withParam || idParam) || !rowsByRace.has(raceUid)) return;
    const want = (withParam ?? "").split("|").filter(Boolean).map(driverKey);
    const slots = (params.get("car") ?? "").split(",").filter(Boolean).map(Number);
    const lap = Number(params.get("lap"));
    const atRaw = params.get("at");
    const at = atRaw == null || atRaw === "" ? NaN : Number(atRaw);
    const overlapOf = (r: Row) => (slots.length ? r.cars.filter((c) => slots.includes(c)).length : r.keys.filter((k) => want.includes(k)).length);
    // the incident's own id: exactly that incident, nothing else
    let best: Row | null = idParam ? (raceRows.find((r) => r.code === idParam) ?? null) : null;
    // GreMi, 16 Nov 2026: a link with ?at= (the contact's time) opens exactly that incident, never another one
    // of the same lap with the same drivers (Stepino vs Shwiks, lap 1: turn 15 opened turn 1); the car slots
    // (?car=) tell two incidents at the same moment apart, also for hidden-name cars
    if (!best && Number.isFinite(at)) best = pickIncident(raceRows, (r) => r.inc, at, raceRows[0]?.clock0 ?? 0, overlapOf);
    if (!best) {
      let bestScore = 0;
      for (const r of raceRows) {
        const overlap = r.keys.filter((k) => want.includes(k)).length;
        if (!overlap) continue;
        const score = overlap * 10 - (Number.isFinite(lap) && r.inc.lap ? Math.abs(r.inc.lap - lap) * 3 : 0) + r.sev * 0.1;
        if (score > bestScore) {
          best = r;
          bestScore = score;
        }
      }
    }
    clockRef.current.run++;
    setLostLink(best || (!Number.isFinite(at) && !idParam) ? null : "That incident is not in this race's replay, so it can't be played here.");
    set({ id: null, with: null, lap: null, at: null, car: null, inc: best?.id ?? null, scope: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileParam, recParam, sidParam, idParam, withParam, rowsByRace, raceUid]);

  const tracks = useMemo(() => [...new Set(races.map((r) => r.track))].sort(), [races]);
  const kindsHere = KIND_ORDER.filter((k) => k !== "tap" && (rangeRows.some((r) => r.kind === k) || raceRows.some((r) => r.kind === k)));

  // ---- the full-screen layout: folding side panel, filters on demand, the menu fades while an incident plays and the mouse rests
  const [sideOpen, setSideOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 768);
  const [sideTab, setSideTab] = useState<"list" | "stream" | "awards">("list");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [clean, setClean] = useState(false);
  const [idle, setIdle] = useState(false);
  const [cardOpen, setCardOpen] = useState(true);
  const [cardH, setCardH] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2500);
    };
    const key = (e: KeyboardEvent) => {
      wake();
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "h" || e.key === "H") setClean((c) => !c);
    };
    const evs = ["pointermove", "pointerdown", "wheel", "touchstart"] as const;
    evs.forEach((ev) => window.addEventListener(ev, wake, { passive: true }));
    window.addEventListener("keydown", key);
    wake();
    return () => {
      window.clearTimeout(timer);
      evs.forEach((ev) => window.removeEventListener(ev, wake));
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    const el = cardRef.current;
    if (!el) {
      setCardH(0);
      return;
    }
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight));
    ro.observe(el);
    setCardH(el.offsetHeight);
    return () => ro.disconnect();
  }, [openId, open?.uid === raceUid]); // eslint-disable-line react-hooks/exhaustive-deps
  const mapInset = useMemo(() => ({ top: 56, right: 0, bottom: cardH ? cardH + 12 : 0, left: 0 }), [cardH]);

  if (index.isLoading) return <Centered>Loading races…</Centered>;
  if (!races.length) return <Centered>No races yet.</Centered>;

  const viewerLink = open
    ? (() => {
        const m = manifests.get(open.uid)?.manifest;
        const at = m ? Math.round((open.inc.t0 - chunkStart(m)) * 10) / 10 : 0;
        return `/${formulaKey}/race/${encodeURIComponent(open.uid)}?inc=${at}${open.cars.length ? `&car=${open.cars.slice(0, 4).join(",")}` : ""}`;
      })()
    : "";
  /** Every contact of the open incident on the timeline: from the league call's steps, else the bundle's contacts. */
  const marks = open
    ? open.steps?.length
      ? open.steps.map((st) => ({ t: open.inc.t0 + st.dt, fault: !!st.fault }))
      : open.inc.contacts.filter((c, i, all) => i === 0 || c.t - all[i - 1].t >= 1).map((c) => ({ t: c.t }))
    : [];
  const seekTo = (t: number) => {
    clockRef.current.t = t;
    clockRef.current.playing = false;
    setTick((x) => ({ ...x, t, playing: false }));
  };
  /** A driver's safety rating page, opened at this incident (its stream and race open, the incident in view). */
  const srLink = (row: Row, name: string) => {
    const q = new URLSearchParams({ tab: "personal", driver: driverKey(name) });
    if (row.code) q.set("id", row.code);
    if (row.file) {
      q.set("file", row.file);
      if (row.inc.lap) q.set("lap", String(row.inc.lap));
      q.set("with", row.names.join("|"));
      if (row.watchAt != null) q.set("at", row.watchAt.toFixed(1));
    }
    return `/${formulaKey ?? "all"}/safety?${q.toString()}`;
  };
  const fade = idle && !!open && tick.playing && !filtersOpen;
  const menuCls = `transition-opacity duration-500 ${fade ? "pointer-events-none opacity-0" : "opacity-100"}`;
  const nFilters = (range !== "stream" ? 1 : 0) + (track ? 1 : 0) + drivers.length + hidden.size + (sort !== "big" ? 1 : 0);
  const sideShown = sideOpen && !clean;
  const realPins = raceRanked.filter((r) => !r.tap).length;

  const legend = (
    <div className="flex flex-wrap gap-1.5">
      {kindsHere.map((k) => {
        const off = hidden.has(k);
        return (
          <button
            key={k}
            type="button"
            title={`${KIND_META[k].hint} (click to ${off ? "show" : "hide"})`}
            onClick={() => {
              const next = new Set(hidden);
              if (off) next.delete(k);
              else next.add(k);
              set({ hide: [...next].join(",") || null });
            }}
            className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] ${off ? "border-white/10 text-zinc-600 line-through" : "border-white/15 text-zinc-300 hover:bg-white/5"}`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: off ? "#3f3f46" : KIND_META[k].color }} />
            {KIND_META[k].label}
          </button>
        );
      })}
      {drivers.length >= 2 && (
        <span className="flex items-center gap-1.5 px-2 py-0.5 text-[11px] text-zinc-500">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_META.tap.color }} />
          Taps between these drivers included
        </span>
      )}
    </div>
  );

  const list = (
    <div className="flex min-h-0 flex-1 flex-col">
      {lostLink && (
        <div className="flex items-start gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{lostLink}</span>
          <button type="button" aria-label="Close" onClick={() => setLostLink(null)} className="text-amber-200/70 hover:text-amber-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <div className="flex items-center gap-2 border-b border-white/10 p-2">
        <Seg
          value={scope}
          options={[
            { key: "race", label: "This race" },
            { key: "range", label: rangeLabel },
          ]}
          onChange={(v) => set({ scope: v === "race" ? null : v })}
        />
        <Seg
          value={sort}
          options={[
            { key: "big", label: "Biggest" },
            { key: "time", label: "Race order" },
          ]}
          onChange={(v) => set({ sort: v === "big" ? null : v })}
        />
        <span className="ml-auto text-xs text-zinc-500">{listRows.length}</span>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {judgingHere.length > 0 && (
          <li className="border-b border-amber-300/20 bg-amber-300/10 px-3 py-2 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-amber-300" />
              {scope === "range"
                ? "Some races are still being judged by the stewards. Their incidents show here once every call is in."
                : "Being judged: the stewards are still judging this race. Its incidents show here once every call is in."}
            </div>
            {judgingHere.map((r) => {
              const p = progressOf(r, progress);
              const text = progressText(p);
              if (!p || !text) return null;
              return (
                <div key={r.uid} className="mt-1.5 pl-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate">{scope === "range" ? `${r.track}: ${text}` : text}</span>
                  </div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-amber-300/15">
                    <div className="h-full rounded-full bg-amber-300 transition-[width] duration-700" style={{ width: `${p.pct}%` }} />
                  </div>
                </div>
              );
            })}
          </li>
        )}
        {listRows.map((r) => {
          const here = r.uid === raceUid;
          const on = r.id === openId;
          return (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => openRow(r)}
                className={`flex w-full items-start gap-2.5 border-b border-white/5 px-3 py-2 text-left hover:bg-white/5 ${on ? "bg-white/10" : ""}`}
                style={on ? { boxShadow: `inset 3px 0 0 ${KIND_META[r.kind].color}` } : undefined}
              >
                <SevBadge sev={r.sev} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{r.names.slice(0, 3).join(" & ")}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-zinc-500">
                    <KindPill kind={r.kind} nocontact={r.nocontact} />
                    <span>
                      {scope === "range" ? `${short(r.race)} · ` : ""}
                      {r.inc.lap ? `Lap ${r.inc.lap} · ` : ""}
                      {replayClock(r.inc.t0 - r.clock0)}
                    </span>
                    {r.inc.verdict?.verdict && <span className="truncate">{r.inc.verdict.verdict}</span>}
                  </span>
                </span>
                {here && rank.has(r.id) && <span className="mt-0.5 font-mono text-[11px] text-zinc-500">#{rank.get(r.id)}</span>}
              </button>
            </li>
          );
        })}
        {!listRows.length && (
          <li className="px-3 py-8 text-center text-sm text-zinc-500">
            {loading ? "Loading…" : drivers.length >= 2 ? "No incidents between these drivers here." : "No incidents match."}
          </li>
        )}
      </ul>
    </div>
  );

  const stream = (
    <div className="min-h-0 flex-1 overflow-y-auto p-2">
      <div className="mb-2 flex items-center gap-1">
        <button
          type="button"
          disabled={streamIdx >= streams.length - 1}
          onClick={() => set({ stream: streams[streamIdx + 1]?.[0]?.uid ?? null })}
          className="rounded px-2 py-0.5 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-30"
          aria-label="Previous stream"
        >
          ‹
        </button>
        <div className="min-w-0 flex-1 text-center">
          {streamRaces.length > 0 && (
            <>
              <div className="truncate text-xs font-semibold">{new Date(raceTime(streamRaces[0])).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</div>
              <div className="truncate text-[11px] text-zinc-500">{[...new Set(streamRaces.map((r) => r.track))].join(", ")}</div>
            </>
          )}
        </div>
        <button
          type="button"
          disabled={streamIdx <= 0}
          onClick={() => set({ stream: streamIdx - 1 <= 0 ? null : streams[streamIdx - 1][0].uid })}
          className="rounded px-2 py-0.5 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-30"
          aria-label="Next stream"
        >
          ›
        </button>
      </div>
      {streamTop.length ? (
        <ol className="space-y-1">
          {streamTop.map((r, i) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => openRow(r)}
                className={`flex w-full items-start gap-2 rounded-lg border p-2 text-left hover:bg-white/5 ${r.id === openId ? "border-white/40 bg-white/10" : "border-white/10"}`}
              >
                <span className="mt-0.5 w-5 shrink-0 text-center font-mono text-xs text-zinc-500">{i + 1}</span>
                <SevBadge sev={r.sev} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{r.names.slice(0, 2).join(" & ")}</span>
                  <span className="block truncate text-[11px] text-zinc-500">
                    <span style={{ color: KIND_META[r.kind].color }}>{KIND_META[r.kind].label}{r.nocontact ? " (no contact)" : ""}</span> · {r.race.track}
                    {r.inc.lap ? ` · lap ${r.inc.lap}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="px-1 text-xs text-zinc-500">{loading ? "Loading the stream's races…" : "No incidents in this stream match the filters."}</p>
      )}
    </div>
  );

  const awards = (
    <div className="grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto p-2">
      <Award icon={<Trophy className="h-4 w-4 text-amber-300" />} title={`Biggest · ${rangeLabel}`} empty={!biggest} onClick={biggest ? () => openRow(biggest) : undefined}>
        {biggest && (
          <>
            <b>{biggest.names.slice(0, 2).join(" & ")}</b>
            <span>
              {KIND_META[biggest.kind].label} · {biggest.sev}/10 · {short(biggest.race)}
            </span>
          </>
        )}
      </Award>
      <Award icon={<TriangleAlert className="h-4 w-4 text-orange-400" />} title="Most wanted" empty={!wanted} onClick={wanted ? () => set({ d: wanted[0], inc: null, scope: "range" }) : undefined}>
        {wanted && (
          <>
            <b>{nameOf(wanted[0])}</b>
            <span>
              At fault {wanted[1].n}× · total severity {wanted[1].sev}
            </span>
          </>
        )}
      </Award>
      <Award icon={<Swords className="h-4 w-4 text-sky-300" />} title="Grudge match" empty={!grudge} onClick={grudge ? () => set({ d: grudge.pair.join(","), inc: null, scope: "range" }) : undefined}>
        {grudge && (
          <>
            <b>{grudge.pair.map(nameOf).join(" vs ")}</b>
            <span>{grudge.n} incidents together</span>
          </>
        )}
      </Award>
      <Award icon={<ShieldCheck className="h-4 w-4 text-emerald-400" />} title="Clean sheet" empty={!clean_} onClick={clean_ ? () => set({ d: clean_.key, inc: null, scope: "range" }) : undefined}>
        {clean_ && (
          <>
            <b>{nameOf(clean_.key)}</b>
            <span>{clean_.n} races, never at fault</span>
          </>
        )}
      </Award>
      <p className="px-1 text-[11px] text-zinc-600">Over {rangeLabel.toLowerCase()}{track ? ` at ${track}` : ""}, with the filters applied.</p>
    </div>
  );

  return (
    <div className="fixed inset-0 flex flex-col bg-[#0c0e11] text-zinc-100 md:flex-row">
      {steward !== "off" && (
        <div
          className={`pointer-events-none fixed bottom-2 left-2 z-50 rounded-md px-2 py-1 text-[11px] font-semibold ${steward === "linked" ? "bg-emerald-600/80 text-white" : "bg-zinc-700/80 text-zinc-300"}`}
          title="This browser switches OBS to the steward scene through Streamer.bot (?steward=off turns it off)"
        >
          {steward === "linked" ? "Steward scene on stream" : steward === "connecting" ? "Connecting to Streamer.bot…" : "Streamer.bot not reachable"}
        </div>
      )}
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className="absolute inset-0">
          {mapRace ? (
            <IncidentMap
              key={raceUid}
              manifest={mapRace.manifest}
              base={mapRace.base}
              pins={pins}
              open={openHere?.inc ?? null}
              cars={carOrder}
              clock={clockRef}
              inset={mapInset}
              onPin={(id) => {
                const r = raceRows.find((x) => x.id === id);
                if (r) openRow(r);
              }}
              onTick={(t, playing, phase) => setTick({ t, playing, phase })}
              onSeries={setSeries}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-zinc-500">Loading the race…</div>
          )}
        </div>

        {/* ---- the menu: back, the race on the map, filters, view buttons */}
        {!clean && (
          <div className={`pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-2 md:p-3 ${menuCls}`}>
            <div className="flex items-start gap-2">
              <button
                type="button"
                onClick={goBack}
                title="Go back to the previous page"
                aria-label="Go back to the previous page"
                className="pointer-events-auto flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0c0e11]/85 px-2 text-sm text-zinc-300 backdrop-blur hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Back</span>
              </button>
              <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-[#0c0e11]/85 px-2 py-1 backdrop-blur">
                <TriangleAlert className="hidden h-4 w-4 shrink-0 text-amber-400 sm:block" />
                <select
                  value={raceUid}
                  onChange={(e) => set({ race: e.target.value, inc: null })}
                  className="h-7 min-w-0 max-w-[16rem] rounded-md border-0 bg-transparent pr-1 text-sm font-semibold text-zinc-100 focus:outline-none sm:max-w-[22rem]"
                  aria-label="Race on the map"
                >
                  {(track ? races.filter((r) => r.track === track || r.uid === raceUid) : races).map((r) => (
                    <option key={r.uid} value={r.uid} className="bg-zinc-900">
                      {r.track} · {dateLabel(r)}
                      {(aiCount.get(r.uid) ?? r.incidents) ? ` · ${aiCount.get(r.uid) ?? r.incidents} incidents` : ""}
                    </option>
                  ))}
                </select>
                {realPins > TOP_PINS && !drivers.length && (
                  <button type="button" onClick={() => set({ pins: allPins ? null : "all" })} className="hidden shrink-0 rounded bg-white/10 px-2 py-0.5 text-xs text-zinc-200 hover:bg-white/15 sm:block">
                    {allPins ? `Top ${TOP_PINS} only` : `All ${realPins} markers`}
                  </button>
                )}
              </div>
              <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-0.5 rounded-lg border border-white/10 bg-[#0c0e11]/85 p-0.5 backdrop-blur">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((o) => !o)}
                  className={`flex h-8 items-center gap-1.5 rounded-md px-2 text-sm ${filtersOpen ? "bg-white/90 text-black" : "text-zinc-200 hover:bg-white/10"}`}
                  title="Filters: time range, track, drivers, types"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span className="hidden sm:inline">Filters</span>
                  {nFilters > 0 && <span className={`rounded-full px-1.5 text-[10px] font-bold ${filtersOpen ? "bg-black text-white" : "bg-red-500 text-white"}`}>{nFilters}</span>}
                </button>
                <IconButton label="Clean view: hide the menu and side panel (H)" onClick={() => setClean(true)}>
                  <EyeOff className="h-4 w-4" />
                </IconButton>
                <IconButton label={sideOpen ? "Hide the side panel" : "Show the side panel"} active={sideOpen} onClick={() => setSideOpen((o) => !o)}>
                  <PanelRight className="h-4 w-4" />
                </IconButton>
              </div>
            </div>
            {drivers.length > 0 && !filtersOpen && (
              <div className="pointer-events-auto flex flex-wrap gap-1.5">
                {drivers.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => set({ d: drivers.filter((x) => x !== k).join(",") || null })}
                    className="flex h-7 items-center gap-1 rounded-full bg-white/90 px-3 text-xs font-medium text-black hover:bg-white"
                    title="Remove this driver"
                  >
                    {nameOf(k)} <X className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            )}
            {filtersOpen && (
              <div className="pointer-events-auto max-h-[60vh] w-full max-w-2xl space-y-2.5 self-end overflow-y-auto rounded-xl border border-white/10 bg-[#0c0e11]/95 p-3 shadow-2xl backdrop-blur">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Filters</span>
                  <IconButton label="Close the filters" onClick={() => setFiltersOpen(false)}>
                    <X className="h-4 w-4" />
                  </IconButton>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Seg value={range} options={RANGES} onChange={(v) => set({ range: v === "stream" ? null : v })} />
                  <select
                    value={track}
                    onChange={(e) => set({ track: e.target.value || null })}
                    className="h-8 rounded-md border border-white/10 bg-zinc-900 px-2 text-sm text-zinc-200"
                    aria-label="Track"
                  >
                    <option value="">All tracks</option>
                    {tracks.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value=""
                    onChange={(e) => e.target.value && set({ d: [...drivers, e.target.value].join(","), inc: null })}
                    className="h-8 rounded-md border border-white/10 bg-zinc-900 px-2 text-sm text-zinc-200"
                    aria-label="Add a driver"
                  >
                    <option value="">{drivers.length ? "Add a driver…" : "Filter by driver…"}</option>
                    {driverOptions
                      .filter((d) => !drivers.includes(d.key))
                      .map((d) => (
                        <option key={d.key} value={d.key}>
                          {d.name} ({d.n})
                        </option>
                      ))}
                  </select>
                  {drivers.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => set({ d: drivers.filter((x) => x !== k).join(",") || null })}
                      className="flex h-8 items-center gap-1 rounded-full bg-white/90 px-3 text-sm font-medium text-black hover:bg-white"
                      title="Remove this driver"
                    >
                      {nameOf(k)} <X className="h-3.5 w-3.5" />
                    </button>
                  ))}
                  {drivers.length === 1 && <span className="text-xs text-zinc-500">Add a second driver to see only incidents between them.</span>}
                </div>
                <div>
                  <div className="mb-1 text-[11px] text-zinc-500">Types (click to hide or show)</div>
                  {legend}
                </div>
                {loading > 0 && <p className="text-xs text-zinc-500">Loading {loading} more race{loading > 1 ? "s" : ""}…</p>}
              </div>
            )}
          </div>
        )}
        {clean && (
          <div className={`absolute right-2 top-2 md:right-3 md:top-3 ${menuCls}`}>
            <div className="rounded-lg border border-white/10 bg-[#0c0e11]/85 p-0.5 backdrop-blur">
              <IconButton label="Show the menu and side panel again (H)" onClick={() => setClean(false)}>
                <Eye className="h-4 w-4" />
              </IconButton>
            </div>
          </div>
        )}
        {!clean && sideOpen && (
          <button
            type="button"
            onClick={() => setSideOpen(false)}
            aria-label="Hide the side panel"
            title="Hide the side panel"
            className={`absolute right-0 top-1/2 hidden h-14 w-5 -translate-y-1/2 items-center justify-center rounded-l-md border border-r-0 border-white/10 bg-[#0c0e11]/85 text-zinc-400 backdrop-blur hover:text-white md:flex ${menuCls}`}
          >
            <ChevronLeft className="h-4 w-4 rotate-180" />
          </button>
        )}
        {!clean && !sideOpen && (
          <button
            type="button"
            onClick={() => setSideOpen(true)}
            aria-label="Show the side panel"
            title="Show the side panel"
            className={`absolute right-0 top-1/2 hidden h-14 w-5 -translate-y-1/2 items-center justify-center rounded-l-md border border-r-0 border-white/10 bg-[#0c0e11]/85 text-zinc-400 backdrop-blur hover:text-white md:flex ${menuCls}`}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        {/* ---- nothing open: a hint and the legend */}
        {!open && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-3">
            <div className="pointer-events-auto rounded-xl border border-white/10 bg-[#0c0e11]/85 px-3 py-2 backdrop-blur">{legend}</div>
            <div className="rounded-lg bg-[#0c0e11]/70 px-3 py-1 text-xs text-zinc-400 backdrop-blur">
              {drivers.length || allPins ? `${pinRows.length} incident${pinRows.length === 1 ? "" : "s"} on the map` : `The ${Math.min(TOP_PINS, pinRows.length)} biggest on the map`} · click a marker or pick one from the list
            </div>
          </div>
        )}

        {/* ---- the open incident: who, the call, playback and what the two main drivers did */}
        {open && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-2 md:p-3">
            <div ref={cardRef} className="pointer-events-auto w-full max-w-3xl rounded-xl border border-white/10 bg-[#0c0e11]/90 p-3 shadow-2xl backdrop-blur">
              <div className="flex items-start gap-3">
                <SevBadge sev={open.sev} big />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <KindPill kind={open.kind} nocontact={open.nocontact} />
                    <span className="text-[11px] text-zinc-500">
                      {short(open.race)}
                      {open.inc.lap ? ` · lap ${open.inc.lap}` : ""} · at {replayClock((open.inc.focus ?? open.inc.t0) - open.clock0)}
                    </span>
                    {open.code && (
                      <span
                        className="font-mono text-[10px] text-zinc-500"
                        title="This incident's id: the same incident on the drivers' safety rating pages and the staff page"
                      >
                        #{open.code}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm font-semibold md:text-base">
                    {open.cars.slice(0, CAR_COLORS.length).map((c, i) => (
                      <span key={c} className="inline-flex items-center gap-1.5">
                        {i > 0 && <span className="text-sm font-normal text-zinc-500">&</span>}
                        <span className="h-3 w-3 rounded-full" style={{ background: CAR_COLORS[i] }} />
                        {/^Car \d+$|#\d+$/.test(open.names[i]) ? (
                          open.names[i]
                        ) : (
                          // GreMi, 6 Nov 2026: the name opens that driver's safety rating at this incident
                          <Link
                            to={srLink(open, open.names[i])}
                            title={`${open.names[i]}'s safety rating, at this incident`}
                            className="underline decoration-white/20 underline-offset-4 hover:text-red-200 hover:decoration-red-300/60"
                          >
                            {open.names[i]}
                          </Link>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
                <IconButton label={cardOpen ? "Fold the details" : "Show the details"} onClick={() => setCardOpen((o) => !o)}>
                  <ChevronDown className={`h-4 w-4 transition-transform ${cardOpen ? "" : "rotate-180"}`} />
                </IconButton>
                <IconButton label="Close" onClick={() => set({ inc: null })}>
                  <X className="h-4 w-4" />
                </IconButton>
              </div>
              {cardOpen && open.inc.verdict?.verdict && (
                <div className="mt-2 rounded-lg bg-white/[0.04] px-3 py-1.5 text-xs md:text-sm">
                  <span className="font-semibold">{open.inc.verdict.verdict}</span>
                  {open.inc.verdict.why && <span className="text-zinc-400">: {open.inc.verdict.why}</span>}
                  {open.fault.length > 0 && !open.tap && (
                    <div className="mt-0.5 text-[11px] text-zinc-500">{sevCost(open.sev, srSettings(league?.safetyData))}.</div>
                  )}
                </div>
              )}
              {cardOpen && canEdit() && <StaffIncidentPoints row={open} />}
              {/* GreMi, 16 Nov 2026: an incident with more than one contact lists them all, so a small tap
                  before the real crash is not taken for the incident; click one to jump to it */}
              {cardOpen && open.steps && open.steps.length > 1 && (
                <div className="mt-1.5 space-y-0.5">
                  <div className="px-1 text-[10px] uppercase tracking-wide text-zinc-500">{open.steps.length} contacts in this incident</div>
                  {open.steps.map((st, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => open.uid === raceUid && seekTo(open.inc.t0 + st.dt)}
                      title="Jump to this contact"
                      className={`flex w-full items-baseline gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-white/[0.06] ${st.fault ? "bg-red-500/[0.08]" : ""}`}
                    >
                      <span className={`h-2 w-2 shrink-0 self-center rounded-full ${st.fault ? "bg-red-400" : "bg-amber-400"}`} />
                      <span className="w-12 shrink-0 font-mono tabular-nums text-zinc-400">{replayClock(open.inc.t0 + st.dt - open.clock0)}</span>
                      <span className="min-w-0 flex-1">
                        <span className={st.fault ? "font-semibold text-red-200" : "text-zinc-200"}>{st.call.charAt(0).toUpperCase() + st.call.slice(1)}</span>
                        {/* GreMi, 1 Dec 2026: every touch shows its own severity for the driver at fault in it */}
                        {st.fault && st.sev != null && (
                          <span className="ml-1.5 rounded bg-red-500/15 px-1 py-px font-mono text-[10px] text-red-200">{st.sev}/10</span>
                        )}
                        <span className="text-zinc-500"> · {st.cars.join(" & ")}</span>
                        {st.why && <span className="block text-[11px] text-zinc-500">{st.why}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {open.uid === raceUid ? (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <CtlButton
                      onClick={() => {
                        const c = clockRef.current;
                        // shown but not played yet (or played out): play it from the start
                        if (tick.phase === "preview" || tick.phase === "done") {
                          c.run++;
                          return;
                        }
                        c.playing = !c.playing;
                        setTick((x) => ({ ...x, playing: c.playing }));
                      }}
                    >
                      {tick.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      {tick.playing ? "Pause" : "Play"}
                    </CtlButton>
                    <CtlButton onClick={() => clockRef.current.run++}>
                      <RotateCcw className="h-4 w-4" /> <span className="hidden sm:inline">Replay</span>
                    </CtlButton>
                    <div className="flex items-center gap-0.5">
                      {SPEEDS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            clockRef.current.rate = s;
                            setRate(s);
                          }}
                          className={`rounded px-1.5 py-0.5 font-mono text-xs ${s === rate ? "bg-white/90 text-black" : "text-zinc-400 hover:bg-white/10"}`}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>
                    {/* the race timer (GreMi, 12 Nov 2026): the replay clock, as typed in the grading form's split windows */}
                    <span
                      className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-sm font-semibold tabular-nums text-white"
                      title="Race timer: the replay clock, the same time as in the race viewer and the grading form (minutes:seconds)"
                    >
                      {replayClock((tick.phase === "loading" || tick.phase === "preview" ? (open.inc.focus ?? open.inc.t0) : tick.t) - open.clock0)}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-zinc-400">
                      {tick.phase === "loading"
                        ? "Loading the cars…"
                        : tick.phase === "preview"
                          ? "Click the marker again (or Play) to watch it"
                          : `${tick.t - (open.inc.focus ?? open.inc.t0) >= 0 ? "+" : ""}${(tick.t - (open.inc.focus ?? open.inc.t0)).toFixed(1)} s from the ${open.nocontact ? "closest moment" : open.inc.focus != null ? "touch that got the call" : "contact"}`}
                    </span>
                    <Link to={viewerLink} className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-zinc-300 hover:bg-white/10 hover:text-white">
                      <Clapperboard className="h-4 w-4" /> <span className="hidden sm:inline">Open in the race viewer</span>
                    </Link>
                  </div>
                  {cardOpen && (
                    <div className="mt-2.5">
                      {series ? (
                        <IncidentStrip
                          series={series}
                          names={(car) => mapRace?.manifest.cars[String(car)]?.name ?? `Car ${car}`}
                          t={tick.t}
                          contact={open.inc.t0}
                          marks={marks}
                          onSeek={seekTo}
                        />
                      ) : (
                        <p className="text-xs text-zinc-500">Loading the cars around this incident…</p>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <p className="mt-2 text-xs text-zinc-500">Loading this race on the map…</p>
              )}
              {cardOpen && versus && versus.n > 1 && (
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2 text-[11px]">
                  <Swords className="h-3.5 w-3.5 text-sky-300" />
                  <span className="font-semibold">
                    {nameOf(versus.a)} vs {nameOf(versus.b)}
                  </span>
                  <span className="text-zinc-400">
                    {versus.n} incidents together ({rangeLabel.toLowerCase()}) · at fault {versus.fa}× / {versus.fb}×
                  </span>
                  <button type="button" onClick={() => set({ d: `${versus.a},${versus.b}`, scope: "range" })} className="ml-auto rounded bg-white/10 px-2 py-0.5 text-zinc-200 hover:bg-white/15">
                    Show them all
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ---- the side panel: the list, the stream's top 10, the awards */}
      {sideShown && (
        <aside className="flex h-[42vh] min-h-0 shrink-0 flex-col border-t border-white/10 bg-[#0c0e11] md:h-auto md:w-[22rem] md:border-l md:border-t-0">
          <div className="flex items-center gap-1 border-b border-white/10 p-1.5">
            {(
              [
                { key: "list", label: "Incidents", icon: <TriangleAlert className="h-3.5 w-3.5" /> },
                { key: "stream", label: "Stream top 10", icon: <Flame className="h-3.5 w-3.5" /> },
                { key: "awards", label: "Awards", icon: <Trophy className="h-3.5 w-3.5" /> },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSideTab(t.key)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium ${sideTab === t.key ? "bg-white/90 text-black" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"}`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          {sideTab === "list" ? list : sideTab === "stream" ? stream : awards}
        </aside>
      )}
    </div>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="flex h-full min-h-[50vh] items-center justify-center text-zinc-500">{children}</div>;
}

function Seg<T extends string>(props: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-md border border-white/10 p-0.5">
      {props.options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => props.onChange(o.key)}
          className={`whitespace-nowrap rounded px-2 py-1 text-xs font-medium ${o.key === props.value ? "bg-white/90 text-black" : "text-zinc-400 hover:text-zinc-100"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Award(props: { icon: ReactNode; title: string; empty: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={!props.onClick}
      onClick={props.onClick}
      className="flex min-w-0 flex-col items-start gap-0.5 rounded-xl border border-white/10 bg-zinc-900/40 p-3 text-left enabled:hover:border-white/25 enabled:hover:bg-zinc-900/70"
    >
      <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
        {props.icon}
        {props.title}
      </span>
      {props.empty ? <span className="text-sm text-zinc-600">Nothing yet</span> : <span className="flex min-w-0 max-w-full flex-col text-sm [&>b]:truncate [&>span]:truncate [&>span]:text-xs [&>span]:text-zinc-400">{props.children}</span>}
    </button>
  );
}

function CtlButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-8 items-center gap-1.5 rounded-md bg-white/10 px-3 text-sm font-medium text-zinc-100 hover:bg-white/15">
      {children}
    </button>
  );
}


/** GridMi app (GreMi, 16 Dec 2026): each driver's SR points for this incident, changeable right here. */
function StaffIncidentPoints({ row }: { row: Row }) {
  const { league } = useTelemetry();
  if (!row.file) return null;
  const items = new Map<string, SafetyItem>();
  for (const d of league?.safetyData?.drivers ?? []) {
    for (const s of d.sessions) {
      if (s.file !== row.file) continue;
      for (const it of s.items) if (row.code && it.inc?.id === row.code) items.set(driverKey(d.name), it);
    }
  }
  return (
    <div className="mt-2 rounded-lg bg-white/[0.04] px-3 py-2 text-xs md:text-sm">
      <div className="mb-1 text-[10px] uppercase tracking-wide text-zinc-500">SR points for this incident</div>
      {row.names.map((name, i) => {
        const it = items.get(driverKey(name));
        return (
          <div key={name} className="flex items-center gap-2 py-0.5">
            <span className="min-w-0 flex-1 truncate text-zinc-200">{name}</span>
            <span className={`font-mono ${it && it.pts < 0 ? "text-red-300" : "text-zinc-500"}`}>{it ? srNum(it.pts) : "0"}</span>
            {it ? (
              <EditItemPoints item={it} driver={name} />
            ) : (
              <AddPoints
                file={row.file!}
                car={row.cars[i]}
                driver={name}
                lap={row.inc.lap ?? null}
                about={`Incident ${row.code ?? ""} with ${row.names.filter((n) => n !== name).join(", ")}`.trim()}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
