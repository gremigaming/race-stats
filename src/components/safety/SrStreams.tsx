import { ChevronLeft, ChevronRight, ChevronsRight, Clapperboard, Copy, Flag, TriangleAlert, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useRememberedState } from "../../hooks/usePageMemory";
import { useTelemetry } from "../../context/TelemetryContext";
import { driverKey } from "../../league/league";
import {
  SEV_CLASS_META,
  sevClass,
  sevOfText,
  signedHalf,
  SR_SETTINGS_DEFAULT,
  SR_START,
  srSettings,
  srWindowRaces,
  STAFF_URL,
  type SafetyCalc,
  type SafetyData,
  type SafetyDriver,
  type SafetyItem,
  type SafetySession,
  type SrSettings,
  type StreamParts,
} from "../../league/safety";
import { cn } from "../../utils/cn";
import { toSlug } from "../../utils/parseFilename";
import { sessionPath } from "../../utils/routes";
import { viewerQuery } from "../incidents/data";
import { cap, focusMatch, splitText, useRaceIncidents, verdict, type RaceIncident } from "./RaceIncidents";
import { EditItemPoints } from "../staff/StaffEdit";
import { canEdit } from "../../league/appEdits";

/**
 * The Streams tab of the personal SR page (GreMi picked option C, 1 Dec 2026): a big date bar with
 * back/next arrows and an always-present Latest button, a one-paragraph story of the stream, race tiles,
 * the incident rows of the picked race and a side panel with Protest, Watch and every detail.
 */

export const changeClass = (n: number) =>
  n > 0.04 ? "text-emerald-300" : n < -0.04 ? "text-red-300" : "text-zinc-500";

/** Pulls track, kind and time out of a race file name. */
export function parseSessionFile(file: string) {
  const m = file.match(/(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})/);
  const base = file.replace(/_Just_in_case/, "").replace(/_\d{4}_\d{2}_\d{2}_.*$/, "");
  const quali = /Qualifying/.test(base);
  const track = base.replace(/^(One_Shot_)?Qualifying_|^Race_(\d+_)?/, "").replace(/_/g, " ");
  return { quali, track, time: m ? `${m[4]}:${m[5]}` : "" };
}

export const fmtDate = (iso: string, long = true) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        ...(long ? { year: "numeric" as const } : {}),
      })
    : "";

const baseName = (file: string) => file.split("/").pop() ?? file;
const round1 = (x: number) => Math.round(x * 10) / 10;
const f1 = (x: number) => round1(x).toFixed(1);
const f2 = (x: number) => String(+x.toFixed(2));
const pct = (x: number) => `${Math.round(x * 100)}%`;
/** +1.2 / −1.2 / ±0.0 */
const sg = (x: number) => (x > 0.04 ? `+${f1(x)}` : x < -0.04 ? `−${f1(-x)}` : "±0.0");

export function useIncidentsLink() {
  const { formulaKey } = useParams<{ formulaKey: string }>();
  const { scopeKey } = useTelemetry();
  return (file: string, driver: string, stream = false) =>
    `/${formulaKey ?? scopeKey ?? "all"}/incidents?file=${encodeURIComponent(baseName(file))}` +
    `&d=${encodeURIComponent(driverKey(driver))}&sort=time${stream ? "&scope=range" : ""}`;
}

/** A race with the qualifying sessions that join it (their points are in the race's number). */
interface RaceGroup {
  key: string;
  race?: SafetySession;
  sessions: SafetySession[];
  track: string;
  time: string;
  /** What this race counts for in the SR (gravity in). */
  value: number;
}

function groupsOf(sessions: SafetySession[]): RaceGroup[] {
  const out: RaceGroup[] = [];
  let pending: SafetySession[] = [];
  const make = (list: SafetySession[], race?: SafetySession): RaceGroup => {
    const main = race ?? list[list.length - 1];
    const { track, time } = parseSessionFile(baseName(main.file));
    return {
      key: baseName(main.file),
      race,
      sessions: list,
      track,
      time,
      value: race ? (race.netGrav ?? race.net ?? race.total) : list.reduce((n, s) => n + (s.net ?? s.total), 0),
    };
  };
  for (const s of sessions) {
    if (!s.race) {
      pending.push(s);
      continue;
    }
    out.push(make([...pending, s], s));
    pending = [];
  }
  if (pending.length) out.push(make(pending));
  return out;
}

/** One row of the incident list: a contact (both sides, from the incident data) or another lost point. */
type Row =
  | { kind: "contact"; key: string; file: string; quali: boolean; lap: number | null; inc: RaceIncident; mine?: SafetyItem; calc?: SafetyCalc }
  | { kind: "item"; key: string; file: string; quali: boolean; lap: number | null; item: SafetyItem; calc?: SafetyCalc; session: SafetySession };

type Tone = "red" | "amber" | "em" | "zinc";
const TONE: Record<Tone, { bar: string; chip: string }> = {
  red: { bar: "bg-red-400", chip: "bg-red-500/15 text-red-300" },
  amber: { bar: "bg-amber-300", chip: "bg-amber-500/15 text-amber-300" },
  em: { bar: "bg-emerald-300", chip: "bg-emerald-500/15 text-emerald-300" },
  zinc: { bar: "bg-zinc-500", chip: "bg-zinc-500/15 text-zinc-300" },
};

/** The SR cost of a call as it counts now: with the repeat-habit extra, unless that went back when the habit was fixed. */
const costOf = (c?: SafetyCalc) => (c ? (c.habit && !c.habitRefunded ? c.cost : c.base * c.pos * c.streak) : null);

function rowInfo(row: Row, me: string) {
  if (row.kind === "item") {
    const cost = costOf(row.calc) ?? -row.item.pts;
    return {
      tone: (cost > 0 ? "red" : "zinc") as Tone,
      label: cost > 0 ? "Penalty" : "No points",
      title: cap(row.item.text.replace(/\s*\(.*\)\s*$/, "")),
      sub: row.item.cat === "retirement" ? "Retirement" : row.item.cat === "penalty" ? "Game penalty" : "Points lost",
      cost,
      sev: null as number | null,
      plain: "",
    };
  }
  const { inc, mine } = row;
  const others = inc.sides.filter((s) => driverKey(s.name) !== me);
  const v = verdict(mine);
  const sev = Math.max(...inc.sides.map((s) => (s.item ? (sevOfText(s.item.text) ?? 0) : 0)), 0) || null;
  const cost = costOf(row.calc) ?? Math.max(0, -(mine?.pts ?? 0));
  const typeOf = (it?: SafetyItem) => {
    if (!it) return "";
    if (it.type) return it.type;
    const why = splitText(it.text).why;
    return why.includes(";") ? why.slice(why.indexOf(";") + 1).trim() : why;
  };
  const withWho = others.map((s) => s.name).join(" & ") || "another car";
  if (v.label === "Not to blame") {
    const blamed = others.filter((s) => (s.item?.pts ?? 0) < 0 || (/to blame|shared blame/i.test(s.item?.text ?? "") && !/not to blame/i.test(s.item?.text ?? "")));
    const t = blamed.length ? typeOf(blamed[0].item) : "";
    return {
      tone: "em" as Tone,
      label: "Not your fault",
      title: blamed.length ? `${blamed.map((s) => s.name).join(" & ")} got the blame` : "Racing incident",
      sub: `Not your fault · with ${withWho}`,
      cost: 0,
      sev,
      plain: t ? `${cap(t)}. This cost you nothing.` : "This cost you nothing.",
    };
  }
  if (cost <= 0)
    return {
      tone: "zinc" as Tone,
      label: "Warning · no points",
      title: cap(typeOf(mine) || "Light touch"),
      sub: `Warning · no points · with ${withWho}`,
      cost: 0,
      sev,
      plain: "Very light touch. It's on your record but costs no SR.",
    };
  // both cars got a to-blame call: shared, even when each call says "to blame"
  const shared = v.label === "Shared blame" || others.some((s) => (s.item?.pts ?? 0) < 0);
  return {
    tone: (shared ? "amber" : "red") as Tone,
    label: shared ? "Shared blame" : "You're to blame",
    title: cap(typeOf(mine) || "Contact"),
    sub: `${shared ? "Shared blame" : "You're to blame"} · with ${withWho}`,
    cost,
    sev,
    plain: shared ? `${withWho} got part of the blame too.` : "",
  };
}

export function SrStreams({
  driver,
  data,
  index,
  onPick,
}: {
  driver: SafetyDriver;
  data: SafetyData;
  index: number;
  onPick: (i: number) => void;
}) {
  const hist = driver.history;
  const h = hist[index];
  const last = hist.length - 1;
  const prev = index > 0 ? hist[index - 1] : undefined;
  const parts = h?.parts;
  const before = parts?.before ?? prev?.sr ?? SR_START;
  const after = parts?.after ?? h?.sr ?? SR_START;
  const change = after - before;
  const sessions = useMemo(() => driver.sessions.filter((s) => s.stream === h?.stream), [driver, h]);
  const groups = useMemo(() => groupsOf(sessions), [sessions]);
  const raceCount = groups.filter((g) => g.race).length;
  const date = h?.date ?? data.streams[h?.stream ?? -1]?.date ?? "";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-xl bg-zinc-950/60 p-2 ring-1 ring-inset ring-white/[0.06] sm:gap-3 sm:p-2.5">
        <button
          type="button"
          onClick={() => onPick(index - 1)}
          disabled={index <= 0}
          aria-label="Previous stream"
          className="grid size-11 shrink-0 place-items-center rounded-lg bg-white/[0.08] text-zinc-100 transition-colors hover:bg-white/[0.14] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-white/[0.08]"
        >
          <ChevronLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">
            Stream {index + 1} of {hist.length}
            {index === last ? " · latest" : ""}
          </div>
          <div className="truncate text-base font-semibold text-zinc-100 sm:text-lg">{fmtDate(date)}</div>
          <div className="font-mono text-xs">
            <span className={changeClass(change)}>{sg(change)} SR</span>
            <span className="text-zinc-500">
              {" · "}
              {raceCount ? `${raceCount} ${raceCount === 1 ? "race" : "races"}` : "skipped"}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onPick(index + 1)}
          disabled={index >= last}
          aria-label="Next stream"
          className="grid size-11 shrink-0 place-items-center rounded-lg bg-white/[0.08] text-zinc-100 transition-colors hover:bg-white/[0.14] disabled:cursor-default disabled:opacity-30 disabled:hover:bg-white/[0.08]"
        >
          <ChevronRight className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => onPick(last)}
          disabled={index >= last}
          title="Jump to the newest stream"
          className="hidden h-11 w-24 shrink-0 items-center justify-center gap-0.5 rounded-lg bg-white/[0.08] text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.14] disabled:cursor-default disabled:opacity-35 disabled:hover:bg-white/[0.08] sm:inline-flex"
        >
          Latest <ChevronsRight className="size-4" />
        </button>
      </div>
      <button
        type="button"
        onClick={() => onPick(last)}
        disabled={index >= last}
        className="flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-white/[0.06] text-xs font-medium text-zinc-200 disabled:opacity-35 sm:hidden"
      >
        Latest stream <ChevronsRight className="size-4" />
      </button>

      {h && (
        <StreamBody
          key={h.stream}
          driver={driver}
          data={data}
          date={date}
          before={before}
          after={after}
          parts={parts}
          groups={groups}
        />
      )}
    </div>
  );
}

function StreamBody({
  driver,
  data,
  date,
  before,
  after,
  parts,
  groups,
}: {
  driver: SafetyDriver;
  data: SafetyData;
  date: string;
  before: number;
  after: number;
  parts?: StreamParts;
  groups: RaceGroup[];
}) {
  const me = driverKey(driver.name);
  const settings = srSettings(data);
  const [params] = useSearchParams();
  const files = useMemo(() => groups.flatMap((g) => g.sessions.map((s) => s.file)), [groups]);
  const incidents = useRaceIncidents(files, me);

  // every row of every race in this stream, so the tiles can show a dot per incident
  const rowsByGroup = useMemo(() => {
    const out = new Map<string, Row[]>();
    for (const g of groups) {
      const rows: Row[] = [];
      for (const s of g.sessions) {
        const quali = !s.race;
        const calcs = s.calc ?? [];
        const calcFor = (it: SafetyItem) => calcs.find((c) => c.text === it.text && c.lap === it.lap);
        for (const inc of incidents ?? []) {
          if (baseName(inc.file) !== baseName(s.file)) continue;
          const mine = inc.sides.find((x) => driverKey(x.name) === me)?.item;
          rows.push({
            kind: "contact",
            key: `c:${inc.key}`,
            file: s.file,
            quali,
            lap: inc.lap,
            inc: { ...inc, sides: [...inc.sides].sort((a, b) => +(driverKey(b.name) === me) - +(driverKey(a.name) === me)) },
            mine,
            calc: mine ? calcFor(mine) : undefined,
          });
        }
        s.items.forEach((it, i) => {
          if (it.cat === "contact" || it.pts >= 0) return;
          rows.push({ kind: "item", key: `i:${s.file}:${i}`, file: s.file, quali, lap: it.lap, item: it, calc: calcFor(it), session: s });
        });
      }
      rows.sort((a, b) => +b.quali - +a.quali || (a.lap ?? 0) - (b.lap ?? 0));
      out.set(g.key, rows);
    }
    return out;
  }, [groups, incidents, me]);

  // a link from the incident viewer (?id= or ?file=&lap=&with=) opens its race and its side panel
  const focusRow = useMemo(() => {
    for (const g of groups)
      for (const r of rowsByGroup.get(g.key) ?? [])
        if (
          r.kind === "contact" &&
          focusMatch(params, r.file, r.lap, r.inc.sides.map((s) => s.name), r.inc.at, r.inc.code)
        )
          return { group: g.key, row: r.key };
    const f = params.get("file");
    const g = f ? groups.find((x) => x.sessions.some((s) => baseName(s.file) === baseName(f))) : undefined;
    return g ? { group: g.key, row: null } : null;
  }, [groups, rowsByGroup, params]);

  const worst = groups.filter((g) => g.race).sort((a, b) => a.value - b.value)[0] ?? groups[0];
  const [picked, setPicked] = useRememberedState<string | null>(`sr:${driver.name}:race:${groups[0]?.key ?? ""}`, null);
  const [open, setOpen] = useState<string | null>(null);
  const focusKey = focusRow ? `${focusRow.group}|${focusRow.row ?? ""}` : "";
  useEffect(() => {
    if (!focusRow) return;
    setPicked(focusRow.group);
    if (focusRow.row) setOpen(focusRow.row);
  }, [focusKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!groups.length) {
    return (
      <div className="rounded-xl bg-zinc-950/50 p-4 text-sm leading-relaxed text-zinc-300">
        You didn't race on {fmtDate(date)}.{" "}
        {parts && parts.gravSkipped > 0.04
          ? `Skipped league races pull your SR a little toward 50: ${sg(-parts.gravSkipped)} this time.`
          : "Skipped streams pull your SR a little toward 50."}
        {parts && Math.abs(parts.window) >= 0.05 && ` Older races counting less moved you ${sg(parts.window)}.`}
      </div>
    );
  }

  const group = groups.find((g) => g.key === picked) ?? worst;
  const rows = rowsByGroup.get(group.key) ?? [];
  const openRow = open ? [...rowsByGroup.values()].flat().find((r) => r.key === open) : undefined;

  return (
    <>
      <Story driver={driver} date={date} before={before} after={after} parts={parts} groups={groups} rowsByGroup={rowsByGroup} />
      <div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Pick a race</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {groups.map((g) => {
            const on = g.key === group.key;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => setPicked(g.key)}
                aria-pressed={on}
                className={cn(
                  "grid min-w-0 gap-1 rounded-xl px-4 py-3 text-left ring-1 ring-inset transition-colors",
                  on
                    ? "bg-gradient-to-b from-red-950/40 to-zinc-900 ring-red-300/70"
                    : "bg-zinc-950/50 ring-white/[0.06] hover:bg-zinc-800/60",
                )}
              >
                <span className="truncate text-[13px] font-semibold text-zinc-200">
                  {!g.race && <span className="text-sky-300">Q · </span>}
                  {g.track}
                </span>
                <span className={cn("font-mono text-xl leading-tight", g.race ? changeClass(g.value) : "text-zinc-500")}>
                  {sg(g.value)}
                </span>
                <span className="flex min-h-2 flex-wrap gap-[3px]">
                  {(rowsByGroup.get(g.key) ?? []).map((r) => (
                    <i key={r.key} className={cn("size-2 rounded-[2px]", TONE[rowInfo(r, me).tone].bar)} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <RacePanel group={group} rows={rows} driver={driver.name} me={me} settings={settings} loading={!incidents} onOpen={setOpen} />
      {parts && (
        <details className="group rounded-xl bg-zinc-950/40 ring-1 ring-inset ring-white/[0.05]">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2.5 px-4 py-2.5 text-xs text-zinc-300 hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-90" />
            <span className="font-medium">How this stream adds up</span>
            <span className="ml-auto hidden text-[11px] text-zinc-500 sm:inline">Every step and the rules</span>
          </summary>
          <div className="space-y-3 border-t border-white/[0.06] p-4">
            <PartsBox parts={parts} params={settings} sessions={groups.flatMap((g) => g.sessions)} />
            {data.rules === "v2.5" && <HowItAddsUp params={settings} />}
          </div>
        </details>
      )}
      {openRow && (
        <Drawer
          row={openRow}
          track={groups.find((g) => (rowsByGroup.get(g.key) ?? []).includes(openRow))?.track ?? ""}
          me={me}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function Story({
  driver,
  date,
  before,
  after,
  parts,
  groups,
  rowsByGroup,
}: {
  driver: SafetyDriver;
  date: string;
  before: number;
  after: number;
  parts?: StreamParts;
  groups: RaceGroup[];
  rowsByGroup: Map<string, Row[]>;
}) {
  const me = driverKey(driver.name);
  const races = groups.flatMap((g) => g.sessions);
  const earned = parts?.bonus ?? races.reduce((n, s) => n + (s.bonusCounted ?? s.bonus ?? 0), 0);
  const lost = parts?.penalty ?? races.reduce((n, s) => n + (s.penalty ?? 0), 0);
  const costly = groups.flatMap((g) => (rowsByGroup.get(g.key) ?? []).map((r) => ({ r, g, info: rowInfo(r, me) }))).filter((x) => x.info.cost > 0);
  const top = [...costly].sort((a, b) => b.info.cost - a.info.cost)[0];
  const dirty = groups.filter((g) => g.race?.dirty).map((g) => g.track);
  const change = after - before;
  return (
    <div className="rounded-xl bg-zinc-950/50 px-4 py-3 text-sm leading-relaxed text-zinc-300">
      On {fmtDate(date, false)} your SR went from <b className="text-zinc-100">{f1(before)}</b> to{" "}
      <b className="text-zinc-100">{f1(after)}</b> (<span className={changeClass(change)}>{sg(change)}</span>). Clean
      driving earned you <b className="text-emerald-300">+{f1(earned)}</b>
      {costly.length > 0 ? (
        <>
          {" "}
          and <b className="text-zinc-100">{costly.length}</b> {costly.length === 1 ? "incident" : "incidents"} cost you{" "}
          <b className="text-red-300">−{f1(lost)}</b>.
        </>
      ) : (
        <> and you had no incidents that cost points.</>
      )}
      {dirty.length > 0 && ` ${dirty.join(" and ")} ${dirty.length === 1 ? "was a dirty race, so its" : "were dirty races, so their"} bonus didn't count.`}
      {top && ` Your most expensive one: ${top.info.title} in ${top.g.track} (−${f1(top.info.cost)}).`}
      {parts && Math.abs(parts.window) >= 0.5 && ` Older races counting less moved you ${sg(parts.window)}.`}
    </div>
  );
}

function RacePanel({
  group,
  rows,
  driver,
  me,
  settings,
  loading,
  onOpen,
}: {
  group: RaceGroup;
  rows: Row[];
  driver: string;
  me: string;
  settings: SrSettings;
  loading: boolean;
  onOpen: (key: string) => void;
}) {
  const { scopeKey } = useTelemetry();
  const incidentsLink = useIncidentsLink();
  const r = group.race;
  const bonusItems = group.sessions.flatMap((s) => s.items.filter((it) => it.pts > 0));
  const penalty = r?.penalty ?? group.sessions.reduce((n, s) => n + (s.penalty ?? 0), 0);
  const calcs = group.sessions.flatMap((s) => s.calc ?? []);
  const habitExtra = calcs.reduce((n, c) => n + (c.habit && !c.habitRefunded ? c.cost - c.cost / c.habit : 0), 0);
  const counted = r?.bonusCounted ?? r?.bonus ?? group.sessions.reduce((n, s) => n + (s.bonus ?? 0), 0);
  const grav = r?.gravity ?? 0;
  const cells = [
    {
      label: "Earned",
      value: `+${f1(counted)}`,
      tone: "text-emerald-300",
      hint: r?.dirty
        ? "dirty race: no bonus"
        : (r?.bonusCut ?? 0) > 0.01
          ? `${pct(r?.bonusCut ?? 0)} less at your SR`
          : "clean-driving bonus",
    },
    {
      label: "Lost",
      value: penalty > 0.04 ? `−${f1(penalty)}` : "±0.0",
      tone: penalty > 0.04 ? "text-red-300" : "text-zinc-500",
      hint: habitExtra >= 0.05 ? `incl. −${f1(habitExtra)} repeat habit` : "incidents and penalties",
    },
    {
      label: r ? "This race" : "Joins next race",
      value: sg(group.value),
      tone: changeClass(group.value),
      hint: grav > 0.04 ? `incl. −${f1(grav)} gravity` : r ? "into your SR" : "counted with the next race",
    },
  ];
  return (
    <section className="space-y-3 rounded-xl bg-zinc-950/40 p-4 ring-1 ring-inset ring-white/[0.05]">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "inline-flex size-5 shrink-0 items-center justify-center rounded text-[10px] font-bold",
            r ? "bg-red-500/15 text-red-300" : "bg-sky-500/15 text-sky-300",
          )}
        >
          {r ? "R" : "Q"}
        </span>
        <b className="text-[15px] text-zinc-100">{group.track}</b>
        <span className="font-mono text-[11px] text-zinc-500">{group.time}</span>
        {r && r.weight < 1 && <span className="text-[11px] text-zinc-500">counts {pct(r.weight)} now</span>}
        <span className="ml-auto flex items-center gap-1.5">
          {r && (
            <Link
              to={incidentsLink(r.file, driver)}
              title={`Watch all of ${driver}'s incidents from this race in the incident viewer`}
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-white/[0.06] px-2 text-[11px] font-medium text-zinc-200 hover:bg-red-500/15 hover:text-red-200"
            >
              <Clapperboard className="size-3.5 text-red-300" />
              <span className="hidden sm:inline">All incidents</span>
            </Link>
          )}
          <Link
            to={sessionPath(scopeKey ?? "all", toSlug(baseName((r ?? group.sessions[0]).file)))}
            className="inline-flex h-7 items-center rounded-md bg-white/[0.06] px-2 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1]"
          >
            Race page
          </Link>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {cells.map((c) => (
          <div key={c.label} className="min-w-0 rounded-lg bg-zinc-900/80 px-3 py-2">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">{c.label}</div>
            <div className={cn("font-mono text-lg leading-tight sm:text-xl", c.tone)}>{c.value}</div>
            <div className="truncate text-[11px] text-zinc-500">{c.hint}</div>
          </div>
        ))}
      </div>
      {bonusItems.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
          {bonusItems.map((it, i) => (
            <span key={i} className="inline-flex items-center gap-1.5" title={it.text}>
              <i className="size-1.5 rounded-full bg-emerald-400" />
              {cap(it.text.split(/[:(,]/)[0].trim())}
              <b className="font-mono font-normal text-emerald-300">+{f1(it.pts)}</b>
              <EditItemPoints item={it} driver={driver} className="size-5" />
            </span>
          ))}
        </div>
      )}
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
        Incidents · click one for everything
      </div>
      <div className="space-y-1.5">
        {loading && rows.length === 0 && <p className="text-xs text-zinc-500">Loading incidents…</p>}
        {!loading && rows.length === 0 && <p className="text-sm text-zinc-500">No incidents. Clean race.</p>}
        {rows.map((row) => {
          const info = rowInfo(row, me);
          return (
            <button
              key={row.key}
              type="button"
              data-incident-row
              onClick={() => onOpen(row.key)}
              className="grid w-full grid-cols-[4px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg bg-zinc-900/70 px-3 py-2 text-left text-[13.5px] transition-colors hover:bg-zinc-800/80 sm:grid-cols-[4px_3.5rem_minmax(0,1fr)_auto_4.5rem_auto]"
            >
              <span className={cn("h-7 w-1 rounded-sm", TONE[info.tone].bar)} />
              <span className="hidden font-mono text-xs text-zinc-500 sm:block">
                {row.quali ? "Q " : ""}
                {row.lap != null ? `Lap ${row.lap}` : ""}
              </span>
              <span className="min-w-0">
                <b className="block truncate font-medium text-zinc-100">{info.title}</b>
                <span className="block truncate text-xs text-zinc-500">
                  <span className="sm:hidden">
                    {row.quali ? "Q · " : ""}
                    {row.lap != null ? `Lap ${row.lap} · ` : ""}
                  </span>
                  {info.sub}
                </span>
              </span>
              {info.sev != null ? (
                <span className={cn("hidden rounded px-1.5 py-0.5 text-[10.5px] font-semibold sm:inline", SEV_CLASS_META[sevClass(info.sev)].cls)}>
                  {info.sev}/10
                </span>
              ) : (
                <span className="hidden sm:inline" />
              )}
              <span className={cn("text-right font-mono", info.cost > 0 ? "text-red-300" : "text-zinc-500")}>
                {info.cost > 0 ? `−${f1(info.cost)}` : "±0.0"}
              </span>
              <span className="hidden items-center gap-0.5 text-xs text-zinc-500 sm:flex">
                Open <ChevronRight className="size-3.5" />
              </span>
            </button>
          );
        })}
      </div>
      {r?.netGrav != null && (
        <details className="group rounded-lg bg-zinc-900/50">
          <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs text-zinc-300 hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-90" />
            How this race counts
          </summary>
          <div className="border-t border-white/[0.05] p-2">
            <RaceMath session={r} params={settings} />
          </div>
        </details>
      )}
    </section>
  );
}

function Drawer({
  row,
  track,
  me,
  onClose,
}: {
  row: Row;
  track: string;
  me: string;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const { formulaKey } = useParams<{ formulaKey: string }>();
  const { scopeKey } = useTelemetry();
  const scope = formulaKey ?? scopeKey ?? "all";
  const { league } = useTelemetry();
  const [copied, setCopied] = useState(false);
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeFn.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const info = rowInfo(row, me);
  const mine = row.kind === "contact" ? row.mine : row.item;
  const where = row.kind === "contact" ? row.inc.where : "";
  const place = [row.quali ? "Qualifying" : "", row.lap != null ? `Lap ${row.lap}` : "", where && !/^lap \d+$/i.test(where) ? cap(where) : ""]
    .filter(Boolean)
    .join(" · ");
  const canProtest = !!mine && mine.pts < 0 && !!mine.id && mine.staff == null;
  const code = row.kind === "contact" ? row.inc.code : undefined;
  const viewer =
    row.kind === "contact"
      ? `/${scope}/incidents?${viewerQuery(row.inc.file, row.inc.lap, row.inc.sides.map((s) => s.name), row.inc.watch, { id: row.inc.code, sid: row.inc.sid })}`
      : null;
  const c = row.calc;
  // the call's own words, without the "severity 4/10, to blame (AI steward) 3;" prefix the chips already show
  const plainWhy = (t: string) => t.replace(/^severity \d+\/10,[^;]*;\s*/i, "");
  const why = mine ? (row.kind === "contact" ? plainWhy(splitText(mine.text).why) : mine.text) : "";
  return (
    <>
      <div className="fixed inset-0 z-[60] bg-black/55" onClick={onClose} aria-hidden />
      <aside
        role="dialog"
        aria-label="Incident details"
        className="fixed inset-x-0 bottom-0 z-[70] max-h-[88vh] overflow-y-auto rounded-t-2xl bg-zinc-900 p-4 shadow-2xl ring-1 ring-white/[0.08] sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[440px] sm:rounded-none sm:p-5"
      >
        <div className="grid gap-3">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {track}
              {place ? ` · ${place}` : ""}
            </span>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid size-8 place-items-center rounded-lg bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold", TONE[info.tone].chip)}>{info.label}</span>
            {info.sev != null && (
              <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold", SEV_CLASS_META[sevClass(info.sev)].cls)}>
                {info.sev}/10 · {SEV_CLASS_META[sevClass(info.sev)].label}
              </span>
            )}
          </div>
          <div className="flex items-end gap-3">
            <h4 className="flex-1 text-lg font-semibold leading-snug text-zinc-100">{info.title}</h4>
            <span className={cn("font-mono text-3xl", info.cost > 0 ? "text-red-300" : "text-zinc-500")}>
              {info.cost > 0 ? `−${f1(info.cost)}` : "±0"}
            </span>
          </div>
          {info.plain && <p className="text-sm text-zinc-300">{info.plain}</p>}
          {c && info.cost > 0 && (
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs text-zinc-500">
              <span>
                {c.cls ? `${cap(c.cls)} incident` : "Penalty"}: <b className="font-mono text-zinc-300">{f2(c.base)}</b>
              </span>
              {c.pos !== 1 && (
                <span title="A higher SR loses a bit more per incident: the tier comes from your SR right before this incident">
                  × <b className="font-mono text-zinc-300">{f2(c.pos)}</b> your SR tier
                  {c.sr != null ? ` (SR ${f1(c.sr)} at that moment)` : ""}
                </span>
              )}
              {c.streak !== 1 && (
                <span title="Incidents after the race was already dirty count extra">
                  × <b className="font-mono text-zinc-300">{f2(c.streak)}</b> dirty multiplier
                </span>
              )}
              {c.habit && !c.habitRefunded && (
                <span title={`Driving tip: ${c.habitTip ?? ""}. ${c.habitRaces ?? ""} of your recent races had this habit`} className="text-orange-300">
                  × <b className="font-mono">{f2(c.habit)}</b> repeat habit{c.habitTip ? ` (${c.habitTip})` : ""}
                </span>
              )}
              <span className="font-mono text-red-300">= −{f1(info.cost)}</span>
              {c.trigger && <span className="text-amber-300">· made the race dirty</span>}
            </div>
          )}
          <div className="grid gap-2">
            {canEdit() && mine?.id && row.kind !== "contact" && (
              <div className="flex items-center justify-center gap-2 rounded-lg bg-white/[0.04] py-2 text-sm text-zinc-300">
                Change these points <EditItemPoints item={mine} driver={league?.safety.get(me)?.name ?? me} />
              </div>
            )}
            {canProtest && mine?.id && !canEdit() && (
              <a
                href={`${STAFF_URL}/protest?item=${encodeURIComponent(mine.id)}`}
                target="_blank"
                rel="noopener"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-red-950/60 text-sm font-medium text-red-100 ring-1 ring-inset ring-red-400/40 transition-colors hover:bg-red-900/60"
              >
                <Flag className="size-4" /> Protest this call
              </a>
            )}
            {viewer && (
              <Link
                to={viewer}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white/[0.08] text-sm font-medium text-zinc-100 transition-colors hover:bg-white/[0.14]"
              >
                <TriangleAlert className="size-4 text-amber-300" /> Watch in the incident viewer
              </Link>
            )}
          </div>
          {mine?.staff != null && (
            <p className="rounded-lg bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
              {mine.orig != null ? `Changed by staff (was ${signedHalf(mine.orig)})` : "Added by staff"}
              {mine.staff ? `: ${mine.staff}` : ""}
            </p>
          )}
          {why && (
            <Section title="What the steward saw">
              <p className="rounded-lg bg-zinc-950/60 px-3 py-2 text-sm text-zinc-300">{cap(why)}</p>
            </Section>
          )}
          {row.kind === "contact" && (
            <Section title="Drivers">
              <div className="grid gap-1.5">
                {row.inc.sides.map((s) => {
                  const v = verdict(s.item);
                  const isMe = driverKey(s.name) === me;
                  return (
                    <div key={s.name} className="rounded-lg bg-zinc-950/60 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <b className="min-w-0 truncate text-sm text-zinc-100">{s.name}</b>
                        <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-semibold", v.cls)}>{v.label}</span>
                        <span className="ml-auto font-mono text-sm text-zinc-300">
                          {isMe ? (info.cost > 0 ? `−${f1(info.cost)}` : "±0.0") : signedHalf(s.item?.pts ?? 0)}
                        </span>
                        <EditItemPoints item={s.item} driver={s.name} />
                      </div>
                      {!isMe && s.item && <p className="mt-0.5 text-xs text-zinc-500">{cap(plainWhy(splitText(s.item.text).why))}</p>}
                      {!isMe && s.item?.staff != null && (
                        <p className="mt-0.5 text-xs text-sky-300/90">
                          {s.item.orig != null ? `Changed by staff (was ${signedHalf(s.item.orig)})` : "Added by staff"}
                          {s.item.staff ? `: ${s.item.staff}` : ""}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </Section>
          )}
          {row.kind === "item" && (
            <p className="text-xs text-zinc-500">
              Game penalties, track limits and retirements come from the race data. Don't agree? Protest it and staff
              take a look.
            </p>
          )}
          {code && (
            <div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(code).then(() => setCopied(true), () => undefined);
                }}
                title="This incident's id: the same in the incident viewer and on the staff page. Click to copy."
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 font-mono text-[11px] text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300"
              >
                #{code}
                <Copy className="size-3" />
                {copied && <span className="font-sans text-emerald-300">copied</span>}
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{title}</div>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ the full accounting (kept) */

const signed1 = (x: number) => signedHalf(round1(x));

function partsValues(parts: StreamParts): number[] {
  return [
    ...(parts.joined > 0 ? [parts.races - parts.gravJoined] : []),
    ...(parts.gravSkipped > 0.04 ? [-parts.gravSkipped] : []),
    ...(Math.abs(parts.habit ?? 0) >= 0.05 ? [parts.habit ?? 0] : []),
    ...(Math.abs(parts.window) >= 0.05 ? [parts.window] : []),
    ...(Math.abs(parts.limit) >= 0.05 ? [parts.limit] : []),
  ];
}

function partsHaveRoundingGap(parts: StreamParts): boolean {
  const shownParts = partsValues(parts).reduce((sum, value) => sum + round1(value), 0);
  return Math.abs(round1(shownParts) - round1(parts.after - parts.before)) >= 0.05;
}

function joinedRaceHasRoundingGap(parts: StreamParts): boolean {
  const shownBreakdown = round1(parts.bonus) + round1(parts.fixed ?? 0) - round1(parts.penalty) - round1(parts.gravJoined);
  return Math.abs(round1(shownBreakdown) - round1(parts.races - parts.gravJoined)) >= 0.05;
}

/** The rules, with the values this build used (safety.json settings, so staff changes show up here). */
function HowItAddsUp({ params }: { params?: SrSettings }) {
  const p = params ?? SR_SETTINGS_DEFAULT;
  const window = srWindowRaces(p);
  const tiers = ([60, 70, 80, 90, 100] as const).map((from) => `x${f2(p[`tier_${from}`])} from ${from}`).join(", ");
  return (
    <div className="space-y-1.5 text-[11px] leading-relaxed text-zinc-400">
      <p>
        SR = 50 + the net scores of your last {window} races,
        between 0 and 100. Your newest {p.window_step} races count{" "}
        {p.window_weights.map((w, i) => (i === 0 ? `${pct(w)}` : `the ${p.window_step} before that ${pct(w)}`)).join(", ")}. So
        every race you join pushes your older races back a place, and every {p.window_step} places they count less: that's
        the "older races count less" line in each stream.
      </p>
      <p>
        A race's net score (the number on each race tile) is its bonus minus its penalties minus its gravity. Bonus drops{" "}
        {pct(p.bonus_cut)} for every 10 SR above 50{p.no_bonus_dirty ? ", and a dirty race gets none" : ""}. Each
        penalty is multiplied by your SR tier at the moment of that incident ({tiers}) and, after a dirty race, by the dirty multiplier
        (x{f2(p.streak_first)}, then +{f2(p.streak_step)} for each dirty race in a row
        {p.streak_max > 0 ? `, at most x${f2(p.streak_max)}` : ""}). The incident that makes a race dirty keeps the
        multiplier you already had; only the penalties after it get the next step. A race is dirty after{" "}
        {p.dirty_big} big, {p.dirty_medium} medium or {p.dirty_small} small incidents. Gravity pulls you back towards
        50 after every league race: {pct(p.gravity_joined)} of the distance after a race you join, {pct(p.gravity_skipped)}{" "}
        after one you skip.
      </p>
      {p.habit_on && (
        <p>
          Repeat habits: an incident that one of your top 3 driving tips already warned about (the tip was on your page
          for at least {f2(p.habit_hours ?? 24)} hours) costs x{f2(p.habit_x1 ?? 1.25)} once the habit happened in{" "}
          {p.habit_step1} of your last {p.habit_races} races, and x{f2(p.habit_x2 ?? 1.5)} from {p.habit_step2}. It comes on
          top of the SR tier and the dirty streak. The incident shows the extra in its breakdown. Stay clear of the
          habit for {p.habit_fixed_races} races in a row (over at least {p.habit_fixed_streams} streams, no dirty race) and
          it's fixed: +{f2(p.habit_fixed_bonus ?? 2)} SR, every repeat-habit extra of it in the races that still count is
          given back, and the count starts again.
        </p>
      )}
    </div>
  );
}

function MathRow({
  label,
  value,
  tone,
  hint,
  strong,
  indent,
}: {
  label: ReactNode;
  value: string;
  tone?: string;
  hint?: ReactNode;
  strong?: boolean;
  indent?: boolean;
}) {
  return (
    <div className={cn(indent && "pl-3", strong && "border-t border-white/[0.06] pt-1 text-zinc-200")}>
      <p className="flex justify-between gap-3">
        <span>{label}</span>
        <span className={cn("shrink-0 font-mono", tone)}>{value}</span>
      </p>
      {hint && <p className="text-[10.5px] text-zinc-500">{hint}</p>}
    </div>
  );
}

/** The stream's SR change, step by step: the rows add up to the SR after it. */
function PartsBox({
  parts,
  params,
  sessions,
}: {
  parts: StreamParts;
  params?: SrSettings;
  sessions: SafetySession[];
}) {
  const p = params ?? SR_SETTINGS_DEFAULT;
  const races = sessions.filter((s) => s.netGrav != null);
  const sumRows = races.reduce((n, s) => n + (s.netGrav ?? 0), 0);
  return (
    <div className="space-y-1 rounded-lg bg-zinc-900/60 px-3 py-2.5 text-xs text-zinc-400">
      <MathRow label="SR before this stream" value={f1(parts.before)} tone="text-zinc-200" />
      {parts.joined > 0 && (
        <MathRow
          label={`${parts.joined} ${parts.joined === 1 ? "race" : "races"} joined, gravity in (the race tiles)`}
          value={signed1(parts.races - parts.gravJoined)}
          tone={changeClass(parts.races - parts.gravJoined)}
          hint={
            <>
              bonus +{f1(parts.bonus)}
              {(parts.fixed ?? 0) > 0 ? ` + habit fixed +${f1(parts.fixed ?? 0)}` : ""} − penalties {f1(parts.penalty)} − gravity{" "}
              {f1(parts.gravJoined)} ({pct(p.gravity_joined)} of your SR above 50, after each race)
              {(joinedRaceHasRoundingGap(parts) || Math.abs(sumRows - (parts.races - parts.gravJoined)) >= 0.15) &&
                " · component values are rounded individually"}
            </>
          }
        />
      )}
      {parts.gravSkipped > 0.004 && (
        <MathRow
          label={`Gravity: ${parts.skipped} league ${parts.skipped === 1 ? "race" : "races"} you skipped`}
          value={`−${f1(parts.gravSkipped)}`}
          tone="text-red-300"
          hint={`${pct(p.gravity_skipped)} of your SR above 50 after each one`}
        />
      )}
      {Math.abs(parts.habit ?? 0) >= 0.05 && (
        <MathRow
          label="Habit fixed: repeat-habit extras given back"
          value={signed1(parts.habit ?? 0)}
          tone={changeClass(parts.habit ?? 0)}
          hint="You stopped a driving-tip habit, so its repeat-habit extras in the races that still count no longer count."
        />
      )}
      {Math.abs(parts.window) >= 0.05 && (
        <MathRow
          label="Older races count less now"
          value={signed1(parts.window)}
          tone={changeClass(parts.window)}
          hint={`These races pushed your earlier ones back. Every ${p.window_step} places back a race counts less (${p.window_weights
            .map(pct)
            .join(" → ")}, then it's gone), so part of what you earned before fades out of your SR.`}
        />
      )}
      {Math.abs(parts.limit) >= 0.05 && (
        <MathRow
          label={parts.limit < 0 ? "Above the 100 maximum (kept in reserve)" : "Below the 0 minimum"}
          value={signed1(parts.limit)}
          tone={changeClass(parts.limit)}
        />
      )}
      <MathRow
        label="SR after this stream"
        value={f1(parts.after)}
        strong
        hint={`Change ${signed1(parts.after - parts.before)}. Your SR is shown rounded to the nearest 0.5.`}
      />
      {(partsHaveRoundingGap(parts) || joinedRaceHasRoundingGap(parts)) && (
        <p className="pt-0.5 text-[10.5px] text-zinc-500">
          Values are rounded to 0.1 separately, so the displayed parts may not add up exactly.
        </p>
      )}
    </div>
  );
}

/** One race's net score, step by step: every penalty with its multipliers, the bonus cut and the gravity. */
function RaceMath({ session, params }: { session: SafetySession; params?: SrSettings }) {
  const p = params ?? SR_SETTINGS_DEFAULT;
  const calc = session.calc ?? [];
  const bonus = session.bonus ?? 0;
  const counted = session.bonusCounted ?? 0;
  const cut = session.bonusCut ?? 0;
  const grav = session.gravity ?? 0;
  return (
    <div className="space-y-1 rounded-md px-1.5 py-1 text-xs text-zinc-400">
      <MathRow
        label={
          session.dirty && p.no_bonus_dirty
            ? `Bonus ${f1(bonus)}: none in a dirty race`
            : cut > 0
              ? `Bonus ${f1(bonus)} − ${pct(cut)} at your SR`
              : "Bonus"
        }
        value={`+${f1(counted)}`}
        tone="text-emerald-300"
        hint={
          !session.dirty && cut > 0
            ? `${pct(p.bonus_cut)} less for every 10 SR above 50: ${f1(bonus)} × ${f2(1 - cut)} = ${f1(counted)}`
            : undefined
        }
      />
      {calc.map((c, i) => {
        const mult = [`${f2(c.base)}`];
        if (c.pos !== 1) mult.push(`${f2(c.pos)} SR tier`);
        if (c.streak !== 1) mult.push(`${f2(c.streak)} dirty multiplier`);
        if (c.habit) mult.push(`${f2(c.habit)} repeat habit`);
        return (
          <MathRow
            key={i}
            indent
            label={
              <>
                {c.quali && <span className="text-sky-300">Q · </span>}
                {c.lap != null && <span className="text-zinc-300">Lap {c.lap} · </span>}
                {c.cls ? `${c.cls} incident` : c.text}
                {c.trigger && <span className="text-amber-300"> · made the race dirty</span>}
                {c.habit && (
                  <span className={c.habitRefunded ? "text-emerald-300" : "text-orange-300"}>
                    {" "}
                    · x{f2(c.habit)} repeat habit: {c.habitTip}
                    {c.habitRefunded ? " (fixed later, extra given back)" : ""}
                  </span>
                )}
              </>
            }
            value={`−${f2(c.cost)}`}
            tone="text-red-300"
            hint={`${mult.join(" × ")}${mult.length > 1 ? ` = ${f2(c.cost)}` : ""}${
              c.habit ? ` · ${c.habitRaces} of your last ${p.habit_races} races had this habit` : ""
            }${c.cls ? ` · ${c.text}` : ""}`}
          />
        );
      })}
      {calc.length > 0 && <MathRow label="Penalties" value={`−${f1(session.penalty ?? 0)}`} tone="text-red-300" />}
      {(session.habitFixed ?? []).map((hf, i) => (
        <MathRow
          key={`hf${i}`}
          label={`Habit fixed: ${hf.tip}`}
          value={`+${f1(hf.bonus)}`}
          tone="text-emerald-300"
          hint={`${p.habit_fixed_races} races in a row without it. Its repeat-habit extras in your counted races were given back too${
            hf.refund ? ` (+${f1(hf.refund)})` : ""
          }.`}
        />
      ))}
      <MathRow
        label={session.dirty ? "Net score (dirty race)" : "Net score"}
        value={signedHalf(session.net ?? 0)}
        tone={changeClass(session.net ?? 0)}
        strong
      />
      {(session.habitBack ?? 0) > 0 && (
        <MathRow
          label="Repeat-habit extras given back later (habit fixed)"
          value={`+${f1(session.habitBack ?? 0)}`}
          tone="text-emerald-300"
          hint="Shown in the stream where you fixed the habit; from then on this race counts without them."
        />
      )}
      {grav > 0 && (
        <MathRow
          label="Gravity after this race"
          value={`−${f1(grav)}`}
          tone="text-red-300"
          hint={`${pct(p.gravity_joined)} of your SR above 50. It's booked on this race, so it fades out with it.`}
        />
      )}
      <MathRow
        label="Net with gravity (the race's number)"
        value={signedHalf(session.netGrav ?? 0)}
        tone={changeClass(session.netGrav ?? 0)}
        strong
        hint={
          <>
            {session.weight < 1 ? `Counts ${pct(session.weight)} in your SR now.` : "Counts in full in your SR now."}
            {(session.gravityLater ?? 0) >= 0.05 &&
              ` Gravity of −${f1(session.gravityLater ?? 0)} from league races you skipped later is booked on this race too (it shows in the stream where you skipped them).`}
          </>
        }
      />
    </div>
  );
}
