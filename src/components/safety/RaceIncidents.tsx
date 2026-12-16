import { ChevronDown, Flag, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { useRememberedState } from "../../hooks/usePageMemory";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTelemetry } from "../../context/TelemetryContext";
import { driverKey } from "../../league/league";
import {
  scaleContactText,
  scaledPts,
  SEV_CLASS_META,
  sevClass,
  sevOfText,
  sevPoints,
  signedHalf,
  srNum,
  srSettings,
  STAFF_URL,
  type SafetyData,
  type SafetyItem,
  type SafetyScale,
} from "../../league/safety";
import { loadLeagueJson } from "../../league/liveData";
import { viewerQuery, watchTime } from "../incidents/data";
import { cn } from "../../utils/cn";
import { EditItemPoints } from "../staff/StaffEdit";

/**
 * The incidents of one driver in one race: every collision they were part of (also the ones
 * that cost nobody points), both sides with the verdict and the points, and a link that opens it
 * in the incident viewer (the small overhead replays were dropped 5 Nov 2026).
 * Shown on the driver's safety rating page (per race) and in their race history on the
 * dashboard. Replaces the old standalone Incidents tab (removed 2 Nov 2026).
 */

/** One side of a contact: a driver and what the safety rating made of it. */
interface Side {
  name: string;
  item?: SafetyItem;
}

export interface RaceIncident {
  key: string;
  /** The incident's one fixed id (league data): the same id in the incident viewer and on the staff page. */
  code?: string;
  /** Its race's game session uid. */
  sid?: string;
  file: string;
  lap: number | null;
  where: string;
  sides: Side[];
  replay?: string;
  /** ?inc= of the race viewer link (league data `watch`): which contact this is, for exact incident viewer links. */
  at?: number;
  /** The race viewer link itself: its recording names the race, its &car= the cars (slots) of the contact. */
  watch?: string;
  /** Game severity: LOW, MEDIUM or HIGH (only used when no call names a 1-10 severity). */
  sev?: string;
}

/** league/incidents.json (scripts/safety_rating.py): every collision, also the ones that cost nobody points. */
interface AllIncidents {
  incidents: {
    file: string;
    lap: number | null;
    where: string;
    sev: string;
    names: [string, string];
    lines: Record<string, [number, string]>;
    replay?: string;
    watch?: string;
    id?: string;
    sid?: string;
  }[];
  /** SR v2.5: line points are on the v2.2 scale, shown converted. */
  scale?: SafetyScale;
}

/** league/incidents.json, refreshed as the live analysis publishes. */
function useAllIncidents(): AllIncidents | null {
  const { data } = useQuery({
    queryKey: ["league-incidents"],
    queryFn: () =>
      loadLeagueJson<AllIncidents>("incidents.json").then((all) => {
        const sc = all.scale;
        if (sc)
          for (const inc of all.incidents)
            for (const line of Object.values(inc.lines)) {
              line[0] = scaledPts(line[0], "contact", sc, line[1]);
              line[1] = scaleContactText(line[1], sc);
            }
        return all;
      }),
    staleTime: 0,
    refetchInterval: 10_000,
  });
  return data ?? null;
}

const base = (file: string) => file.split("/").pop() ?? file;

const SEV: Record<string, { label: string; cls: string }> = {
  LOW: { label: "Light", cls: "bg-zinc-500/15 text-zinc-300" },
  MEDIUM: { label: "Medium", cls: "bg-amber-500/15 text-amber-300" },
  HIGH: { label: "Heavy", cls: "bg-red-500/15 text-red-300" },
};

/** "Turn 3, with Bob: heavy contact, to blame (...) 4; ..." -> where, other driver, reasons. */
export function splitText(text: string) {
  const m = text.match(/^(.*?), with (.*?): (.*)$/);
  return m ? { where: m[1], vs: m[2], why: m[3] } : { where: "", vs: "", why: text };
}

export function verdict(item?: SafetyItem): { label: string; cls: string } {
  const t = item?.text.toLowerCase() ?? "";
  if (!item || t.includes("not to blame")) return { label: "Not to blame", cls: "bg-emerald-500/15 text-emerald-300" };
  if (t.includes("shared blame")) return { label: "Shared blame", cls: "bg-amber-500/15 text-amber-300" };
  if (t.includes("to blame")) return { label: "To blame", cls: "bg-red-500/15 text-red-300" };
  return { label: "Points lost", cls: "bg-zinc-500/15 text-zinc-300" };
}

export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Every collision in these race files that involves this driver (by driverKey), in race order. */
export function raceIncidents(
  data: SafetyData | null,
  all: AllIncidents | null,
  files: string[],
  key: string,
): RaceIncident[] {
  const want = new Set(files.map(base));
  const byKey = new Map<string, RaceIncident>();
  for (const d of data?.drivers ?? []) {
    for (const s of d.sessions) {
      if (!want.has(base(s.file))) continue;
      for (const it of s.items) {
        if (it.cat !== "contact") continue;
        const { where, vs } = splitText(it.text);
        // GreMi, 1 Dec 2026: the incident's id is what makes two sides one incident
        const k = it.inc?.id ?? it.replay ?? `${s.file}|${it.lap}|${[d.name, vs].sort().join("|")}|${where}`;
        let inc = byKey.get(k);
        if (!inc) {
          inc = { key: k, code: it.inc?.id, sid: it.inc?.sid, file: s.file, lap: it.lap, where, sides: [], replay: it.replay };
          byKey.set(k, inc);
        }
        inc.at ??= watchTime(it.watch) ?? undefined;
        inc.watch ??= it.watch;
        const me = inc.sides.find((x) => x.name === d.name);
        if (me) me.item = it;
        else inc.sides.push({ name: d.name, item: it });
        if (vs && !inc.sides.some((x) => x.name === vs)) inc.sides.push({ name: vs });
      }
    }
  }
  // every other collision (no points for anyone, or AI and hidden-name cars)
  for (const c of all?.incidents ?? []) {
    if (!want.has(base(c.file))) continue;
    const k = c.id ?? c.replay ?? `${c.file}|${c.lap}|${[...c.names].sort().join("|")}|${c.where}`;
    const known = byKey.get(k);
    if (known) {
      known.sev = c.sev;
      known.code ??= c.id;
      known.sid ??= c.sid;
      known.at ??= watchTime(c.watch) ?? undefined;
      known.watch ??= c.watch;
      // a side without its own SR item (AI or hidden-name car) still shows its part of the call
      for (const side of known.sides) {
        const line = !side.item && c.lines[side.name];
        if (line) {
          const vs = c.names.find((n) => n !== side.name) ?? "";
          side.item = { pts: line[0], text: `${c.where}, with ${vs}: ${line[1]}`, lap: c.lap, cat: "contact" as const };
        }
      }
      continue;
    }
    byKey.set(k, {
      key: k,
      code: c.id,
      sid: c.sid,
      file: c.file,
      lap: c.lap,
      where: c.where,
      sev: c.sev,
      replay: c.replay,
      at: watchTime(c.watch) ?? undefined,
      watch: c.watch,
      sides: c.names.map((name, i) => {
        const line = c.lines[name];
        return {
          name,
          item: line && {
            pts: line[0],
            text: `${c.where}, with ${c.names[1 - i]}: ${line[1]}`,
            lap: c.lap,
            cat: "contact" as const,
          },
        };
      }),
    });
  }
  return [...byKey.values()]
    .filter((i) => i.sides.some((s) => driverKey(s.name) === key))
    .sort((a, b) => a.file.localeCompare(b.file) || (a.lap ?? 0) - (b.lap ?? 0));
}

/** The incidents of one driver in a race (or a few saves of it); the hook keeps the data shared. */
export function useRaceIncidents(files: string[], key: string): RaceIncident[] | null {
  const { league } = useTelemetry();
  const data = league?.safetyData ?? null;
  const all = useAllIncidents();
  const filesKey = files.join("|");
  return useMemo(
    () => (data || all ? raceIncidents(data, all, filesKey.split("|"), key) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, all, filesKey, key],
  );
}

/** The list itself, the driver's own side first in every incident. */
export function RaceIncidentList({
  incidents,
  driver,
}: {
  incidents: RaceIncident[] | null;
  /** driverKey of the driver whose race this is. */
  driver: string;
}) {
  if (!incidents) return <p className="text-xs text-zinc-500">Loading incidents…</p>;
  if (incidents.length === 0) return <p className="text-xs text-zinc-500">No incidents in this race.</p>;
  return (
    <div className="space-y-1.5">
      {incidents.map((inc) => (
        <IncidentCard
          key={inc.key}
          inc={{ ...inc, sides: [...inc.sides].sort((a, b) => +(driverKey(b.name) === driver) - +(driverKey(a.name) === driver)) }}
          driver={driver}
        />
      ))}
    </div>
  );
}

/** A link from the incident viewer (?file=&lap=&with=, or ?id=) points at this incident. */
export function focusMatch(
  params: URLSearchParams,
  file: string,
  lap: number | null | undefined,
  names: string[],
  at?: number,
  code?: string,
): boolean {
  // the incident's own id (GreMi, 1 Dec 2026): exactly this incident
  const id = params.get("id");
  if (id && code) return id === code;
  const f = params.get("file");
  if (!f || base(f) !== base(file)) return false;
  // ?at= names the exact contact (same number as this incident's race viewer link): nothing else of that lap matches
  const a = params.get("at");
  if (a && at != null) return Math.abs(Number(a) - at) < 0.15;
  const l = params.get("lap");
  if (l && lap != null && Number(l) !== lap) return false;
  const want = (params.get("with") ?? "").split("|").filter(Boolean).map(driverKey);
  return !want.length || names.some((n) => want.includes(driverKey(n)));
}

/** A link from the incident viewer points at this incident: open it and scroll to it. */
export function useFocusedIncident(file: string, lap: number | null | undefined, names: string[], at?: number, code?: string) {
  const [params] = useSearchParams();
  return focusMatch(params, file, lap, names, at, code);
}

function IncidentCard({ inc, driver }: { inc: RaceIncident; driver: string }) {
  const focused = useFocusedIncident(inc.file, inc.lap, inc.sides.map((s) => s.name), inc.at, inc.code);
  const [open, setOpen] = useRememberedState(`inc:${driver}:${inc.file}:${inc.lap ?? ""}:${inc.sides.map((s) => s.name).join("|")}`, focused);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focused) return;
    setOpen(true);
    const id = window.setTimeout(() => ref.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 250);
    return () => window.clearTimeout(id);
  }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps
  const { formulaKey } = useParams<{ formulaKey: string }>();
  const { scopeKey } = useTelemetry();
  const viewer = `/${formulaKey ?? scopeKey ?? "all"}/incidents?${viewerQuery(inc.file, inc.lap, inc.sides.map((s) => s.name), inc.watch, { id: inc.code, sid: inc.sid })}`;
  const mine = inc.sides.find((s) => driverKey(s.name) === driver)?.item?.pts ?? 0;
  const others = inc.sides.filter((s) => driverKey(s.name) !== driver).map((s) => s.name);
  const { league } = useTelemetry();
  const settings = srSettings(league?.safetyData);
  // the severity the call used (its points come from it), so the badge and the points always agree
  const sevs = inc.sides.map((s) => (s.item ? sevOfText(s.item.text) : null)).filter((x): x is number => x != null);
  const sev = sevs.length ? Math.max(...sevs) : null;

  return (
    <div ref={ref} className={cn("rounded-lg bg-black/25", focused && "ring-1 ring-red-400/50")}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left text-xs"
      >
        <span className="w-12 shrink-0 font-mono text-zinc-500">{inc.lap != null ? `Lap ${inc.lap}` : ""}</span>
        <span className="min-w-0 flex-1 truncate">
          <span className="text-zinc-200">with {others.join(", ") || "another car"}</span>
          {inc.where && <span className="text-zinc-500"> · {cap(inc.where)}</span>}
        </span>
        {sev != null ? (
          <span
            className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold", SEV_CLASS_META[sevClass(sev)].cls)}
            title={`Severity ${sev}/10: ${SEV_CLASS_META[sevClass(sev)].label.toLowerCase()} (${SEV_CLASS_META[sevClass(sev)].range}). The driver to blame loses ${srNum(sevPoints(sev, settings))}, shared blame half.`}
          >
            {sev}/10 · {SEV_CLASS_META[sevClass(sev)].label}
          </span>
        ) : (
          inc.sev &&
          SEV[inc.sev] && (
            <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold", SEV[inc.sev].cls)}>
              {SEV[inc.sev].label}
            </span>
          )
        )}
        <span className={cn("w-10 text-right font-mono", mine < 0 ? "text-red-300" : "text-zinc-500")}>{signedHalf(mine)}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-zinc-600 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-white/[0.04] px-3 py-3 text-xs">
          <div className="grid gap-2 sm:grid-cols-2">
            {inc.sides.map((s) => {
              const v = verdict(s.item);
              const why = s.item ? splitText(s.item.text).why : "No points lost";
              return (
                <div key={s.name} className="rounded-lg bg-black/25 p-2.5">
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className="min-w-0 truncate font-semibold text-zinc-100">{s.name}</span>
                    <span className={cn("ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold", v.cls)}>
                      {v.label}
                    </span>
                    <span className="w-9 shrink-0 text-right font-mono text-zinc-300">
                      {signedHalf(s.item?.pts ?? 0)}
                    </span>
                    <EditItemPoints item={s.item} driver={s.name} />
                  </div>
                  <p className="text-zinc-400">{cap(why)}</p>
                  {s.item?.staff != null && (
                    <p className="mt-1 text-sky-300/90">
                      {s.item.orig != null ? `Changed by staff (was ${signedHalf(s.item.orig)})` : "Added by staff"}
                      {s.item.staff ? `: ${s.item.staff}` : ""}
                    </p>
                  )}
                  {s.item && s.item.pts < 0 && s.item.id && s.item.staff == null && (
                    <a
                      href={`${STAFF_URL}/protest?item=${encodeURIComponent(s.item.id)}`}
                      target="_blank"
                      rel="noopener"
                      className="mt-1.5 inline-flex items-center gap-1 text-zinc-500 hover:text-red-300"
                    >
                      <Flag className="h-3 w-3" /> Protest
                    </a>
                  )}
                </div>
              );
            })}
          </div>
          <Link to={viewer} className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 font-medium text-zinc-100 hover:bg-white/15">
            <TriangleAlert className="h-3.5 w-3.5 text-amber-300" /> Watch it in the incident viewer
          </Link>
          {inc.code && (
            <span
              className="ml-2 font-mono text-[10px] text-zinc-500"
              title="This incident's id: the same incident in the incident viewer and on the staff page"
            >
              #{inc.code}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
