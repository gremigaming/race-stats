import {
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Flag,
  Search,
  ShieldAlert,
  Sparkles,
  Swords,
  TriangleAlert,
  Trophy,
} from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useRememberedState, useWasRemembered } from "../../hooks/usePageMemory";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { cardClass, cardHighlight } from "../Card";
import { SectionHeader } from "../ui/SectionHeader";
import { SegmentedControl } from "../ui/SegmentedControl";
import { useTelemetry } from "../../context/TelemetryContext";
import {
  rankOf,
  SAFETY_CATEGORIES,
  isCleanRace,
  SR_RANKS,
  SR_START,
  signedHalf,
  SR_SETTINGS_DEFAULT,
  srSettings,
  srWindowRaces,
  type SafetyCategory,
  type SafetyData,
  type SafetyDriver,
  type SrSettings,
  type SafetySession,
  type StreamParts,
  STAFF_URL,
} from "../../league/safety";
import { cn } from "../../utils/cn";
import { toSlug } from "../../utils/parseFilename";
import { sessionPath } from "../../utils/routes";
import { driverKey } from "../../league/league";
import { RaceIncidentList, useRaceIncidents } from "./RaceIncidents";
import { RankTile } from "./RankTile";
import { DrivingTips } from "./DrivingTips";
import { MonthPrizes } from "./MonthPrizes";

const half = (n: number) => Math.floor(n * 2 + 0.5) / 2;

export const changeClass = (n: number) =>
  n > 0 ? "text-emerald-300" : n < 0 ? "text-red-300" : "text-zinc-500";

/**
 * The incident viewer with this driver's incidents: one race (race order), or with `stream` the
 * whole evening that race was part of. The viewer finds the race from the file name.
 */
/** The race a link from the incident viewer points at (?file=Race_...json): its stream and race open. */
function useFocusFile(): string | null {
  const [params] = useSearchParams();
  const f = params.get("file");
  return f ? f.split("/").pop() ?? f : null;
}

export function useIncidentsLink() {
  const { formulaKey } = useParams<{ formulaKey: string }>();
  const { scopeKey } = useTelemetry();
  return (file: string, driver: string, stream = false) =>
    `/${formulaKey ?? scopeKey ?? "all"}/incidents?file=${encodeURIComponent(file.split("/").pop() ?? file)}` +
    `&d=${encodeURIComponent(driverKey(driver))}&sort=time${stream ? "&scope=range" : ""}`;
}

function IncidentsButton({ to, label, title }: { to: string; label: string; title: string }) {
  return (
    <Link
      to={to}
      title={title}
      aria-label={title}
      className="inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-md sm:w-[5.75rem] bg-white/[0.06] px-2 text-[11px] font-medium text-zinc-200 ring-1 ring-white/[0.06] transition-colors hover:bg-red-500/15 hover:text-red-200 hover:ring-red-400/30"
    >
      <Clapperboard className="h-3.5 w-3.5 text-red-300" />
      <span className="hidden sm:inline">{label}</span>
    </Link>
  );
}

/** Pulls track, kind and time out of a race file name. */
export function parseSessionFile(file: string) {
  const m = file.match(/(\d{4})_(\d{2})_(\d{2})_(\d{2})_(\d{2})/);
  const base = file.replace(/_Just_in_case/, "").replace(/_\d{4}_\d{2}_\d{2}_.*$/, "");
  const quali = /Qualifying/.test(base);
  const track = base.replace(/^(One_Shot_)?Qualifying_|^Race_/, "").replace(/_/g, " ");
  return { quali, track, time: m ? `${m[4]}:${m[5]}` : "" };
}

const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const CAT_COLOR: Record<SafetyCategory, string> = {
  contact: "#f87171",
  penalty: "#fb923c",
  retirement: "#a1a1aa",
  finish: "#86efac",
  clean: "#4ade80",
  quali: "#38bdf8",
  overtakes: "#c084fc",
  close: "#2dd4bf",
  stream: "#facc15",
  staff: "#e4e4e7",
};

type ItemFilter = "all" | "lost" | "gained";

export function SafetyPersonal({
  driver,
  data,
  position,
  of,
}: {
  driver: SafetyDriver;
  data: SafetyData;
  position: number;
  of: number;
}) {
  return (
    <div className="space-y-6">
      <Hero driver={driver} position={position} of={of} />
      {driver.flags.length > 0 && (
        <div className="space-y-1 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-300">
          {driver.flags.map((f) => (
            <p key={f} className="flex items-center gap-2">
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
              {f}
            </p>
          ))}
        </div>
      )}
      <Stats driver={driver} />
      <MonthPrizes name={driver.name} />
      <DrivingTips driver={driver} data={data} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <section className={cn(cardClass, "lg:col-span-3")}>
          <SectionHeader title="SR over time" hint="After every stream" />
          <SrChart driver={driver} />
        </section>
        <section className={cn(cardClass, "lg:col-span-2")}>
          <SectionHeader title="Where it comes from" hint="Counted points, by kind" />
          <Breakdown driver={driver} />
        </section>
      </div>
      <Sessions driver={driver} data={data} />
    </div>
  );
}

function Hero({ driver, position, of }: { driver: SafetyDriver; position: number; of: number }) {
  const rank = rankOf(driver.sr);
  const idx = SR_RANKS.indexOf(rank);
  const next = idx > 0 ? SR_RANKS[idx - 1] : null;
  const floor = Number.isFinite(rank.min) ? rank.min : 0;
  const progress = next ? Math.max(0, Math.min(1, (driver.sr - floor) / (next.min - floor))) : 1;
  return (
    <section
      className={cn("relative overflow-hidden rounded-2xl p-5 sm:p-6", cardHighlight)}
      style={{
        background: `linear-gradient(135deg, rgba(${rank.rgb},.16) 0%, rgba(24,24,27,.85) 45%, rgba(24,24,27,.6) 100%)`,
      }}
    >
      <div className="flex flex-wrap items-center gap-5">
        <RankTile rank={rank} size={64} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-xl font-bold text-zinc-100">{driver.name}</h3>
            {driver.provisional && (
              <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400">
                provisional until 3 races
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-zinc-400">
            <Trophy className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-zinc-500" />#{position} of {of}{" "}
            · rank {rank.rank} · {driver.races} {driver.races === 1 ? "race" : "races"} counted
          </p>
        </div>
        <div className="text-right">
          <div className="font-mono text-5xl font-bold leading-none tabular-nums text-zinc-100">
            {driver.sr.toFixed(1)}
          </div>
          <div className={cn("mt-1 text-sm", changeClass(driver.change))}>
            {signedHalf(driver.change)} last stream
          </div>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-1.5 flex justify-between text-[11px] text-zinc-500">
          <span>Rank {rank.rank}</span>
          <span>
            {next
              ? `${half(next.min - driver.sr).toFixed(1)} to rank ${next.rank}`
              : "Top rank, keep it clean to stay here"}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full"
            style={{
              width: `${progress * 100}%`,
              background: `linear-gradient(90deg, rgba(${rank.rgb},.5), ${(next ?? rank).color})`,
            }}
          />
        </div>
      </div>
    </section>
  );
}

function Stats({ driver }: { driver: SafetyDriver }) {
  let gained = 0;
  let lost = 0;
  let incidents = 0;
  let clean = 0;
  for (const s of driver.sessions) {
    for (const it of s.items) {
      if (it.pts > 0) gained += it.pts * s.weight;
      else lost -= it.pts * s.weight;
      if (it.pts < 0 && (it.cat === "contact" || it.cat === "penalty")) incidents++;
    }
    if (isCleanRace(s)) clean++;
  }
  const tiles = [
    { label: "Gained", value: `+${half(gained).toFixed(1)}`, tone: "text-emerald-300", icon: Sparkles },
    { label: "Lost", value: `−${half(lost).toFixed(1)}`, tone: "text-red-300", icon: ShieldAlert },
    {
      label: "Clean races",
      value: `${clean}/${driver.races}`,
      tone: "text-zinc-100",
      icon: Flag,
    },
    { label: "Incidents", value: String(incidents), tone: "text-zinc-100", icon: Swords },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className={cn("rounded-2xl bg-zinc-900/70 px-4 py-3", cardHighlight)}>
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
            <t.icon className="h-3 w-3" />
            {t.label}
          </div>
          <div className={cn("mt-1 font-mono text-2xl font-bold tabular-nums", t.tone)}>{t.value}</div>
        </div>
      ))}
    </div>
  );
}

/** SR after each stream, over rank-coloured bands with rank letters on the side. */
function SrChart({ driver }: { driver: SafetyDriver }) {
  const pts = [{ sr: SR_START, date: "" }, ...driver.history];
  const W = 640;
  const H = 200;
  const L = 28;
  const B = 20;
  const lo = Math.max(0, Math.min(...pts.map((p) => p.sr)) - 10);
  const hi = Math.min(100, Math.max(...pts.map((p) => p.sr)) + 10);
  const y = (v: number) => 6 + (H - B - 6) * (1 - (v - lo) / (hi - lo));
  const x = (i: number) => L + 8 + (i / Math.max(1, pts.length - 1)) * (W - L - 16);
  const bands = SR_RANKS.map((r, i) => ({
    r,
    top: Math.min(hi, i === 0 ? 100 : SR_RANKS[i - 1].min),
    bottom: Math.max(lo, Number.isFinite(r.min) ? r.min : lo),
  })).filter((b) => b.top > b.bottom);
  const labelEvery = Math.max(1, Math.ceil(pts.length / 6));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
      {bands.map((b) => (
        <g key={b.r.rank}>
          <rect
            x={L}
            width={W - L}
            y={y(b.top)}
            height={y(b.bottom) - y(b.top)}
            fill={`rgba(${b.r.rgb},.07)`}
          />
          <line x1={L} x2={W} y1={y(b.bottom)} y2={y(b.bottom)} stroke="rgba(255,255,255,.05)" />
          <text
            x={L - 6}
            y={(y(b.top) + y(b.bottom)) / 2 + 4}
            textAnchor="end"
            fontSize={11}
            fontWeight={700}
            fill={b.r.color}
          >
            {b.r.rank}
          </text>
        </g>
      ))}
      <polyline
        points={pts.map((p, i) => `${x(i)},${y(p.sr)}`).join(" ")}
        fill="none"
        stroke="#e4e4e7"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.sr)} r={i === pts.length - 1 ? 4.5 : 3} fill={rankOf(p.sr).color}>
            <title>{`${p.date ? fmtDate(p.date) : "Start"}: ${p.sr.toFixed(1)}`}</title>
          </circle>
          {(i % labelEvery === 0 || i === pts.length - 1) && (
            <text x={x(i)} y={H - 4} textAnchor="middle" fontSize={10} fill="#71717a">
              {p.date ? p.date.slice(5).replace("-", "/") : "start"}
            </text>
          )}
        </g>
      ))}
      <text
        x={x(pts.length - 1) - 8}
        y={y(pts[pts.length - 1].sr) - 9}
        textAnchor="end"
        fontSize={12}
        fontWeight={700}
        fill="#f4f4f5"
      >
        {pts[pts.length - 1].sr.toFixed(1)}
      </text>
    </svg>
  );
}

function Breakdown({ driver }: { driver: SafetyDriver }) {
  const sums = new Map<SafetyCategory, number>();
  for (const s of driver.sessions)
    for (const it of s.items) sums.set(it.cat, (sums.get(it.cat) ?? 0) + it.pts * s.weight);
  const rows = SAFETY_CATEGORIES.map((c) => ({ ...c, v: half(sums.get(c.cat) ?? 0) })).filter(
    (r) => r.v !== 0,
  );
  rows.sort((a, b) => b.v - a.v);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
  if (rows.length === 0) return <p className="text-sm text-zinc-500">No points yet.</p>;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-2 text-xs">
          <span className="truncate text-zinc-400">{r.label}</span>
          <div className="relative h-2.5">
            <div className="absolute inset-y-0 left-1/2 w-px bg-zinc-700" />
            <div
              className="absolute inset-y-0 rounded-sm"
              style={{
                left: r.v >= 0 ? "50%" : `${50 - (Math.abs(r.v) / max) * 50}%`,
                width: `${(Math.abs(r.v) / max) * 50}%`,
                background: CAT_COLOR[r.cat],
                opacity: 0.8,
              }}
            />
          </div>
          <span className={cn("text-right font-mono", changeClass(r.v))}>{signedHalf(r.v)}</span>
        </div>
      ))}
      <p className="pt-1 text-[11px] text-zinc-500">
        Older races count for less, so these are what's left of each kind today, before the SR's other rules (see How it works).
      </p>
    </div>
  );
}

function Sessions({ driver, data }: { driver: SafetyDriver; data: SafetyData }) {
  const sr = srSettings(data);
  const [filter, setFilter] = useRememberedState<ItemFilter>(`sr:${driver.name}:filter`, "all");
  const [query, setQuery] = useRememberedState(`sr:${driver.name}:query`, "");
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byStream = new Map<number, SafetySession[]>();
    for (const s of driver.sessions) {
      if (q && !parseSessionFile(s.file).track.toLowerCase().includes(q)) continue;
      const items = s.items.filter((it) =>
        filter === "all" ? true : filter === "lost" ? it.pts < 0 : it.pts > 0,
      );
      if (filter !== "all" && items.length === 0) continue;
      const list = byStream.get(s.stream) ?? [];
      list.push({ ...s, items });
      byStream.set(s.stream, list);
    }
    // SR v2.5: streams you skipped still move your SR (gravity), so they get a row too
    if (!q && filter === "all")
      for (const h of driver.history)
        if (!byStream.has(h.stream) && h.parts && Math.abs(h.parts.after - h.parts.before) >= 0.05)
          byStream.set(h.stream, []);
    return [...byStream.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([stream, sessions]) => ({ stream, sessions: sessions.reverse() }));
  }, [driver, filter, query]);

  const histIdx = new Map(driver.history.map((h, i) => [h.stream, i]));
  const hasLegacyBase = driver.history.some((h) => h.base != null);
  return (
    <section className={cardClass}>
      <SectionHeader title="Races" hint={`${driver.sessions.length} sessions, newest first`} />
      {(data.rules === "v2.5" || hasLegacyBase) && (
        <details className="group mb-3 overflow-hidden rounded-xl border border-white/[0.07] bg-zinc-950/45">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2.5 px-3 py-2 text-xs text-zinc-200 transition-colors hover:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-90" />
            <span className="font-medium">How a stream changes your rating</span>
            <span className="ml-auto hidden text-[11px] text-zinc-500 sm:inline">
              Formula and weighting
            </span>
          </summary>
          <div className="space-y-2 border-t border-white/[0.06] px-3 py-3">
            {data.rules === "v2.5" && <HowItAddsUp params={sr} />}
            {hasLegacyBase && (
              <p className="text-[11px] leading-relaxed text-zinc-400">
                SR = 50 + 25 × your average net score (at most 100), minus your stings. A race's net score (right of each race) is its bonus (max 4), minus half its incident points, minus track limits, pit exit and retirements. The other half of the incident points is the sting (red badge): it comes straight off your SR, the same for everyone however many races you've done, and fades as you race on. With an average above +2.0 you're at the 100 max, so then only new stings and old ones fading move your SR.
              </p>
            )}
          </div>
        </details>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SegmentedControl
          size="sm"
          value={filter}
          onChange={setFilter}
          ariaLabel="Show points"
          options={[
            { value: "all", label: "All" },
            { value: "lost", label: "Lost points" },
            { value: "gained", label: "Gained points" },
          ]}
        />
        <label className="relative ml-auto w-full sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a track"
            className="h-8 w-full rounded-lg bg-zinc-900/60 pl-8 pr-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-zinc-600"
          />
        </label>
      </div>
      {groups.length === 0 && <p className="text-sm text-zinc-500">Nothing matches.</p>}
      <div className="space-y-3">
        {groups.map((g, gi) => {
          const hi = histIdx.get(g.stream);
          const h = hi != null ? driver.history[hi] : undefined;
          const prev = hi != null && hi > 0 ? driver.history[hi - 1] : undefined;
          const before = prev?.sr ?? SR_START;
          return (
            <StreamGroup
              key={g.stream}
              date={data.streams[g.stream]?.date ?? ""}
              sr={h?.sr}
              change={h ? h.sr - before : undefined}
              perRace={h?.streamAvg ?? undefined}
              avgBefore={prev?.avg ?? 0}
              avg={h?.avg}
              base={h?.base}
              sting={h?.sting}
              stingBefore={prev?.sting ?? 0}
              drift={h?.drift}
              net={h?.net}
              gravity={h?.gravity}
              parts={h?.parts}
              params={sr}
              sessions={g.sessions}
              driver={driver.name}
              defaultOpen={query.trim() !== "" || (filter !== "all" && gi === 0)}
              resetKey={`${filter}:${query.trim() ? "search" : "browse"}`}
            />
          );
        })}
      </div>
    </section>
  );
}

function StreamGroup({
  date,
  sr,
  change,
  perRace,
  avgBefore,
  avg,
  base,
  sting,
  stingBefore,
  drift,
  net,
  gravity,
  parts,
  params,
  sessions,
  driver,
  defaultOpen,
  resetKey,
}: {
  date: string;
  sr?: number;
  change?: number;
  perRace?: number;
  avgBefore: number;
  avg?: number;
  base?: number;
  sting?: number;
  stingBefore: number;
  drift?: number;
  net?: number;
  gravity?: number;
  parts?: StreamParts;
  params?: SrSettings;
  sessions: SafetySession[];
  driver: string;
  defaultOpen: boolean;
  resetKey: string;
}) {
  // open cards come back open after Back from the incident viewer
  const memId = `sr:${driver}:stream:${date}:${sessions[0]?.file ?? ""}`;
  const focusFile = useFocusFile();
  const holdsFocus = !!focusFile && sessions.some((x) => x.file.split("/").pop() === focusFile);
  const [open, setOpen] = useRememberedState(memId, defaultOpen || holdsFocus);
  useEffect(() => {
    if (holdsFocus) setOpen(true);
  }, [holdsFocus]); // eslint-disable-line react-hooks/exhaustive-deps
  const restored = useWasRemembered(memId);
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      if (restored && !holdsFocus) return;
    }
    setOpen(defaultOpen || holdsFocus);
  }, [defaultOpen, resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const incidentsLink = useIncidentsLink();
  const weight = sessions[0]?.weight ?? 1;
  const skipped = sessions.length === 0;
  const firstRace = sessions.find((s) => !parseSessionFile(s.file).quali);
  // SR v2.5: the change from the exact split, so the header matches the sum in the box
  const shownChange = parts ? Math.round((parts.after - parts.before) * 10) / 10 : half(change ?? 0);
  return (
    <div className="overflow-hidden rounded-xl bg-zinc-950/50">
      <div className="flex items-center gap-2 pr-3 hover:bg-white/[0.02]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left"
      >
        <ChevronRight
          className={cn("h-4 w-4 shrink-0 text-zinc-500 transition-transform", open && "rotate-90")}
        />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-zinc-200">
            {date ? `Stream of ${fmtDate(date)}` : "Stream"}
          </div>
          <div className="text-[11px] text-zinc-500">
            {skipped
              ? `Skipped · ${parts?.skipped ?? 0} league ${parts?.skipped === 1 ? "race" : "races"}`
              : `${sessions.length} ${sessions.length === 1 ? "session" : "sessions"}`}
            {!skipped && weight < 1 && ` · counts ${Math.round(weight * 100)}% now`}
          </div>
          {perRace != null && (
            <div className="text-[11px] text-zinc-500">
              <span className={changeClass(perRace - avgBefore)}>{signedHalf(perRace).replace(/\.0$/, "")} per race</span>
              {` vs your average of ${signedHalf(avgBefore)} before it`}
            </div>
          )}
          {parts && <PartsLine parts={parts} />}
          {!parts && sr != null && (net != null || (gravity ?? 0) > 0) && (
            <div className="text-[11px] text-zinc-500">
              {net != null && (
                <span className={changeClass(net)}>{`${signedHalf(net).replace(/\.0$/, "")} net from races`}</span>
              )}
              {(gravity ?? 0) > 0 && <span>{`${net != null ? " · " : ""}gravity −${(gravity ?? 0).toFixed(1)}`}</span>}
            </div>
          )}
          {sr != null && base != null && sting != null && (
            <div className="text-[11px] text-zinc-500">
              <span title="50 + 25 × your average net score, at most 100">
                Average {avg != null ? `${avg >= 0 ? "+" : "−"}${Math.abs(avg).toFixed(2)}` : ""} → {base.toFixed(1)}
                {base >= 100 ? " (max)" : ""}
              </span>
              <span className="text-red-300/80" title="All your stings together, each fading as you race on">
                {" "}− sting {sting.toFixed(1)}
              </span>
              {drift != null && drift > 0 && <span>{` − ${drift.toFixed(1)} for streams skipped`}</span>}
              {` = ${sr.toFixed(1)}`}
              {Math.abs(sting - stingBefore) >= 0.05 && (
                <span>
                  {` · sting this stream ${sting > stingBefore ? "+" : "−"}${Math.abs(sting - stingBefore).toFixed(1)}`}
                  {sting < stingBefore ? " (old stings faded more than new ones came in)" : ""}
                </span>
              )}
            </div>
          )}
        </div>
        {sr != null && (
          <div className="flex items-center gap-2">
            <span className={cn("font-mono text-sm", changeClass(shownChange))}>
              {signedHalf(shownChange)}
            </span>
            <RankTile sr={sr} size={24} />
            <span className="w-10 text-right font-mono text-sm font-semibold text-zinc-200">
              {sr.toFixed(1)}
            </span>
          </div>
        )}
      </button>
      {firstRace && (
        <IncidentsButton
          to={incidentsLink(firstRace.file, driver, true)}
          label="Incidents"
          title={`Watch all of ${driver}'s incidents from this stream in the incident viewer`}
        />
      )}
      </div>
      {open && (
        <div className="space-y-1 px-2 pb-2">
          {parts && <PartsBox parts={parts} params={params} sessions={sessions} />}
          {sessions.map((s) => (
            <SessionRow key={s.file} session={s} driver={driver} params={params} />
          ))}
        </div>
      )}
    </div>
  );
}

function SessionRow({
  session,
  driver,
  params,
}: {
  session: SafetySession;
  driver: string;
  params?: SrSettings;
}) {
  const { scopeKey } = useTelemetry();
  const incidentsLink = useIncidentsLink();
  const focused = useFocusFile() === session.file.split("/").pop();
  const [open, setOpen] = useRememberedState(`sr:${driver}:session:${session.file}`, focused);
  useEffect(() => {
    if (focused) setOpen(true);
  }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps
  const { quali, track, time } = parseSessionFile(session.file);
  // contacts live in the incident list below, with both sides and the replay
  const points = session.items.filter((it) => it.cat !== "contact");
  const lost = session.items.filter((i) => i.pts < 0).length;
  // SR v2.2: the card shows what the race counts for (net) and its sting, not the raw sum of its points
  // SR v2.5: a race shows its net with its gravity in; a qualifying's points are inside its race's number
  const shown = session.netGrav ?? session.net ?? session.total;
  const intoRace = session.carry === true;
  const sting = session.sting ?? 0;
  const fmt = (x: number) => x.toFixed(1).replace(/\.0$/, "");
  return (
    <div className="rounded-lg bg-zinc-900/60">
      <div className="flex items-center gap-2 pr-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 text-left text-sm"
      >
        <span
          className={cn(
            "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold",
            quali ? "bg-sky-500/15 text-sky-300" : "bg-red-500/15 text-red-300",
          )}
        >
          {quali ? "Q" : "R"}
        </span>
        <span className="min-w-0 truncate text-zinc-200">{track}</span>
        <span className="font-mono text-[11px] text-zinc-600">{time}</span>
        <span className="ml-auto flex items-center gap-1">
          {session.items.slice(0, 8).map((it, i) => (
            <span
              key={i}
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: CAT_COLOR[it.cat], opacity: it.pts === 0 ? 0.3 : 0.9 }}
            />
          ))}
        </span>
        {lost > 0 && (
          <span className="hidden text-[11px] text-red-300/80 sm:inline">
            {lost} {lost === 1 ? "incident" : "incidents"}
          </span>
        )}
        {sting > 0 && (
          <span
            className="rounded bg-red-500/15 px-1 font-mono text-[11px] text-red-300"
            title="Sting: half of this race's incident points, straight off your SR"
          >
            −{fmt(sting)} SR
          </span>
        )}
        <span
          className={cn("w-12 text-right font-mono", intoRace ? "text-zinc-500" : changeClass(shown))}
          title={
            intoRace
              ? "Counted in the next race's number"
              : session.netGrav != null
                ? "Net score of this race, gravity in"
                : session.net != null
                  ? "Net score this race counts for in your average"
                  : undefined
          }
        >
          {intoRace ? `(${signedHalf(shown)})` : signedHalf(shown)}
        </span>
        <ChevronDown
          className={cn("h-3.5 w-3.5 shrink-0 text-zinc-600 transition-transform", open && "rotate-180")}
        />
      </button>
      {!quali ? (
        <IncidentsButton
          to={incidentsLink(session.file, driver)}
          label="Incidents"
          title={`Watch all of ${driver}'s incidents from this race in the incident viewer`}
        />
      ) : (
        <span className="w-7 shrink-0 sm:w-[5.75rem]" aria-hidden />
      )}
      </div>
      {open && (
        <div className="space-y-1.5 border-t border-white/[0.04] px-3 py-2.5 text-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Incidents</div>
          <SessionIncidents file={session.file} driver={driver} />
          <div className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Other points</div>
          {points.length === 0 && <p className="text-zinc-500">No other points in this session.</p>}
          {points.map((it, i) => (
            <div key={i}>
            <p className="flex items-start gap-2.5">
              <span
                className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: CAT_COLOR[it.cat] }}
              />
              <span className={cn("w-10 shrink-0 text-right font-mono", changeClass(it.pts))}>
                {signedHalf(it.pts)}
              </span>
              <span className="text-zinc-400">
                {it.lap != null && <span className="text-zinc-300">Lap {it.lap} · </span>}
                {it.text}
                {it.staff != null && (
                  <span className="mt-0.5 block text-sky-300/90">
                    {it.orig != null ? `Changed by staff (was ${signedHalf(it.orig)})` : "Added by staff"}
                    {it.staff ? `: ${it.staff}` : ""}
                  </span>
                )}
              </span>
              {it.pts < 0 && it.id && it.staff == null && (
                <a
                  href={`${STAFF_URL}/protest?item=${encodeURIComponent(it.id)}`}
                  target="_blank"
                  rel="noopener"
                  title="Don't agree? Protest this incident"
                  aria-label="Protest this incident"
                  className="ml-auto shrink-0 rounded p-0.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-300"
                >
                  <Flag className="h-3.5 w-3.5" />
                </a>
              )}
            </p>
            </div>
          ))}
          {session.netGrav != null && <RaceMath session={session} params={params} />}
          {intoRace && session.penalty != null && (
            <p className="mt-1 rounded-md bg-zinc-950/50 px-2.5 py-2 text-zinc-400">
              Qualifying points join your next race: they're in that race's number and its build-up.
            </p>
          )}
          {session.netGrav == null && !intoRace && session.net != null && (session.penalty != null) && (
            <div className="mt-1 space-y-0.5 rounded-md bg-zinc-950/50 px-2.5 py-2 text-zinc-400">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                How this {session.race ? "race" : "qualifying"} counts{session.withQuali ? " (with its qualifying)" : ""}
              </div>
              <p className="flex justify-between gap-3">
                <span>
                  Bonus
                  {session.race && session.dirty
                    ? ` ${fmt(session.bonus ?? 0)}: none in a dirty race`
                    : session.race && (session.bonusCut ?? 0) > 0
                      ? ` ${fmt(session.bonus ?? 0)}, ${Math.round((session.bonusCut ?? 0) * 100)}% less at your SR`
                      : ""}
                </span>
                <span className="font-mono text-emerald-300">+{fmt(session.bonusCounted ?? session.bonus ?? 0)}</span>
              </p>
              {(session.penalty ?? 0) > 0 && (
                <p className="flex justify-between gap-3">
                  <span>
                    Penalties
                    {session.race && (session.posMult ?? 1) * (session.streakMult ?? 1) > 1
                      ? ` ${fmt(session.penaltyBase ?? 0)}, x${fmt(session.posMult ?? 1)} at your SR` +
                        ((session.streakMult ?? 1) > 1 ? `, up to x${fmt(session.streakMult ?? 1)} dirty streak` : "")
                      : ""}
                  </span>
                  <span className="font-mono text-red-300">−{fmt(session.penalty ?? 0)}</span>
                </p>
              )}
              <p className="flex justify-between gap-3 border-t border-white/[0.06] pt-0.5 text-zinc-200">
                <span>{session.race ? (session.dirty ? "Net score (dirty race)" : "Net score") : "Joins your next race"}</span>
                <span className={cn("font-mono", changeClass(session.net))}>{signedHalf(session.net)}</span>
              </p>
              {(session.gravity ?? 0) > 0 && (
                <p className="flex justify-between gap-3">
                  <span>Gravity booked on this race (leaves with it)</span>
                  <span className="font-mono text-zinc-300">−{fmt(session.gravity ?? 0)}</span>
                </p>
              )}
            </div>
          )}
          {session.net != null && session.penalty == null && (
            <div className="mt-1 space-y-0.5 rounded-md bg-zinc-950/50 px-2.5 py-2 text-zinc-400">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                How this {session.race ? "race" : "qualifying"} counts{session.withQuali ? " (with its qualifying)" : ""}
              </div>
              <p className="flex justify-between gap-3">
                <span>
                  Bonus{session.race && (session.bonus ?? 0) > (session.bonusCounted ?? 0) ? ` ${fmt(session.bonus ?? 0)}, max 4 counts` : ""}
                </span>
                <span className="font-mono text-emerald-300">+{fmt(session.bonusCounted ?? session.bonus ?? 0)}</span>
              </p>
              {(session.incident ?? 0) > 0 && (
                <p className="flex justify-between gap-3">
                  <span>Incidents {fmt(session.incident ?? 0)}: half lowers the race</span>
                  <span className="font-mono text-red-300">−{fmt((session.incident ?? 0) / 2)}</span>
                </p>
              )}
              {(session.other ?? 0) > 0 && (
                <p className="flex justify-between gap-3">
                  <span>Track limits, pit exit, retirements (full)</span>
                  <span className="font-mono text-red-300">−{fmt(session.other ?? 0)}</span>
                </p>
              )}
              <p className="flex justify-between gap-3 border-t border-white/[0.06] pt-0.5 text-zinc-200">
                <span>{session.race ? "Net score in your average" : "Joins your next race"}</span>
                <span className={cn("font-mono", changeClass(session.net))}>{signedHalf(session.net)}</span>
              </p>
              {sting > 0 && (
                <p className="flex justify-between gap-3 text-red-300">
                  <span>Sting: other half of the incidents, straight off your SR (fades as you race on)</span>
                  <span className="font-mono">−{fmt(sting)} SR</span>
                </p>
              )}
            </div>
          )}
          <div className="flex items-center justify-between pt-1">
            <Link
              to={sessionPath(scopeKey ?? "all", toSlug(session.file))}
              className="text-red-300 hover:text-red-200"
            >
              Open this session
            </Link>
            {session.weight < 1 && (
              <span className="text-zinc-500">counts {Math.round(session.weight * 100)}% now</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Only mounted when the race is opened, so incidents.json loads on demand. */
function SessionIncidents({ file, driver }: { file: string; driver: string }) {
  const key = driverKey(driver);
  const incidents = useRaceIncidents([file], key);
  return <RaceIncidentList incidents={incidents} driver={key} />;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const f1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
const f2 = (x: number) => String(+x.toFixed(2));
const round1 = (x: number) => Math.round(x * 10) / 10;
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
        A race's net score (right of each race) is its bonus minus its penalties minus its gravity. Bonus drops{" "}
        {pct(p.bonus_cut)} for every 10 SR above 50{p.no_bonus_dirty ? ", and a dirty race gets none" : ""}. Each
        penalty is multiplied by your SR tier before the race ({tiers}) and, after a dirty race, by the dirty streak
        (x{f2(p.streak_first)}, then +{f2(p.streak_step)} for each dirty race in a row
        {p.streak_max > 0 ? `, at most x${f2(p.streak_max)}` : ""}). The incident that makes a race dirty counts at its
        normal value; only the penalties after it get the next step. A race is dirty after{" "}
        {p.dirty_big} big, {p.dirty_medium} medium or {p.dirty_small} small incidents. Gravity pulls you back towards
        50 after every league race: {pct(p.gravity_joined)} of the distance after a race you join, {pct(p.gravity_skipped)}{" "}
        after one you skip. Open a stream or a race to see every step.
      </p>
      {p.habit_on && (
        <p>
          Repeat habits: an incident that one of your top 3 driving tips already warned about (the tip was on your page
          for at least {f2(p.habit_hours ?? 24)} hours) costs x{f2(p.habit_x1 ?? 1.25)} once the habit happened in{" "}
          {p.habit_step1} of your last {p.habit_races} races, and x{f2(p.habit_x2 ?? 1.5)} from {p.habit_step2}. It comes on
          top of the SR tier and the dirty streak. The incident itself still shows the normal penalty. Stay clear of the
          habit for {p.habit_fixed_races} races in a row (over at least {p.habit_fixed_streams} streams, no dirty race) and
          it's fixed: +{f2(p.habit_fixed_bonus ?? 2)} SR, every repeat-habit extra of it in the races that still count is
          given back, and the count starts again.
        </p>
      )}
    </div>
  );
}

/** One line under the stream title: the parts of its SR change. */
function PartsLine({ parts }: { parts: StreamParts }) {
  const bits: { t: string; n: number }[] = [];
  if (parts.joined > 0) bits.push({ t: "races joined (gravity in)", n: parts.races - parts.gravJoined });
  if (parts.gravSkipped > 0.04)
    bits.push({ t: `${parts.skipped === 1 ? "skipped race" : "skipped races"} gravity`, n: -parts.gravSkipped });
  if (Math.abs(parts.habit ?? 0) >= 0.05) bits.push({ t: "habit fixed: extras back", n: parts.habit ?? 0 });
  if (Math.abs(parts.window) >= 0.05) bits.push({ t: "older races count less", n: parts.window });
  if (Math.abs(parts.limit) >= 0.05) bits.push({ t: "over the limit", n: parts.limit });
  return (
    <div className="text-[11px] text-zinc-500">
      {bits.map((b, i) => (
        <span key={b.t}>
          {i > 0 && " "}
          <span className={changeClass(b.n)}>{signed1(b.n)}</span>
          {` ${b.t}`}
        </span>
      ))}
      {`${partsHaveRoundingGap(parts) ? " ≈ " : " = "}${signed1(parts.after - parts.before)}`}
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
    <div className="mb-1 space-y-1 rounded-lg bg-zinc-900/60 px-3 py-2.5 text-xs text-zinc-400">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">How this stream adds up</div>
      <MathRow label="SR before this stream" value={f1(parts.before)} tone="text-zinc-200" />
      {parts.joined > 0 && (
        <MathRow
          label={`${parts.joined} ${parts.joined === 1 ? "race" : "races"} joined, gravity in (the race numbers below)`}
          value={signed1(parts.races - parts.gravJoined)}
          tone={changeClass(parts.races - parts.gravJoined)}
          hint={
            <>
              bonus +{f1(parts.bonus)}
              {(parts.fixed ?? 0) > 0 ? ` + habit fixed +${f1(parts.fixed ?? 0)}` : ""} − penalties {f1(parts.penalty)} − gravity{" "}
              {f1(parts.gravJoined)} (
              {pct(p.gravity_joined)} of your SR above 50, after each race)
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
    <div className="mt-1 space-y-1 rounded-md bg-zinc-950/50 px-2.5 py-2 text-zinc-400">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
        How this race counts{session.withQuali ? " (with its qualifying)" : ""}
      </div>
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
        if (c.streak !== 1) mult.push(`${f2(c.streak)} dirty streak`);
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
      {calc.length > 0 && (
        <MathRow label="Penalties" value={`−${f1(session.penalty ?? 0)}`} tone="text-red-300" />
      )}
      {(session.habitFixed ?? []).map((h, i) => (
        <MathRow
          key={`hf${i}`}
          label={`Habit fixed: ${h.tip}`}
          value={`+${f1(h.bonus)}`}
          tone="text-emerald-300"
          hint={`${p.habit_fixed_races} races in a row without it. Its repeat-habit extras in your counted races were given back too${
            h.refund ? ` (+${f1(h.refund)})` : ""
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
