import { Flag, TrendingUp, TriangleAlert, Trophy } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useRememberedState } from "../../hooks/usePageMemory";
import { cardHighlight } from "../Card";
import { SegmentedControl } from "../ui/SegmentedControl";
import {
  dirtyStreak,
  rankOf,
  SAFETY_CATEGORIES,
  SR_RANKS,
  SR_START,
  signedHalf,
  srSettings,
  type DirtyStreak,
  type SafetyCategory,
  type SafetyData,
  type SafetyDriver,
} from "../../league/safety";
import { cn } from "../../utils/cn";
import { RankTile } from "./RankTile";
import { DrivingTips, useDriverTips } from "./DrivingTips";
import { MonthPrizes, usePrizeTeaser } from "./MonthPrizes";
import { changeClass, fmtDate, SrStreams } from "./SrStreams";
import { StatusBanners, StreakChip } from "./DirtyStreak";

export { changeClass, parseSessionFile, useIncidentsLink } from "./SrStreams";

/**
 * A driver's own safety rating page (GreMi picked option C, 1 Dec 2026): the driver card with a clickable SR
 * graph, then three preview cards as tabs (Streams, Driving tips, Prizes), each with a teaser number, and the
 * open tab joined to the panel below.
 */

const half = (n: number) => Math.floor(n * 2 + 0.5) / 2;
const f1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
const sg = (x: number) => (x > 0.04 ? `+${f1(x)}` : x < -0.04 ? `−${f1(-x)}` : "±0.0");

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

type PersonalTab = "streams" | "tips" | "prizes";

const base = (file: string) => file.split("/").pop() ?? file;

/** The stream a link from the incident viewer points at (?id= or ?file=), as an index in the driver's history. */
function useFocusStream(driver: SafetyDriver): number | null {
  const [params] = useSearchParams();
  const id = params.get("id");
  const file = params.get("file");
  return useMemo(() => {
    let stream: number | null = null;
    for (const s of driver.sessions) {
      if (id && s.items.some((it) => it.inc?.id === id)) {
        stream = s.stream;
        break;
      }
      if (file && base(s.file) === base(file)) stream = s.stream;
    }
    if (stream == null) return null;
    const i = driver.history.findIndex((h) => h.stream === stream);
    return i >= 0 ? i : null;
  }, [driver, id, file]);
}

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
  const last = driver.history.length - 1;
  const [tab, setTab] = useRememberedState<PersonalTab>(`sr:${driver.name}:tab`, "streams");
  const [pick, setPick] = useRememberedState<number>(`sr:${driver.name}:stream`, last);
  const focus = useFocusStream(driver);
  useEffect(() => {
    if (focus == null) return;
    setPick(focus);
    setTab("streams");
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps
  const index = Math.max(0, Math.min(last, pick));
  const openStream = (i: number) => {
    setPick(Math.max(0, Math.min(last, i)));
    setTab("streams");
  };

  const streak = dirtyStreak(driver, data);
  const tips = useDriverTips(driver, data);
  const prize = usePrizeTeaser(driver.name);
  const tabs: { key: PersonalTab; label: string; teaser: ReactNode; icon: typeof Flag }[] = [
    {
      key: "streams",
      label: "Streams",
      teaser: (
        <>
          <span className={changeClass(driver.change)}>{signedHalf(driver.change)}</span> last stream
        </>
      ),
      icon: TrendingUp,
    },
    {
      key: "tips",
      label: "Driving tips",
      teaser: !tips.enough ? (
        "after 5 races"
      ) : tips.tips.length ? (
        <>
          biggest <span className="text-red-300">−{half(tips.tips[0].cost).toFixed(1)} SR</span>
        </>
      ) : (
        "nothing stands out"
      ),
      icon: Flag,
    },
    { key: "prizes", label: "Prizes", teaser: prize ?? "3 monthly prizes", icon: Trophy },
  ];
  const selected = tabs.findIndex((t) => t.key === tab);

  return (
    <div className="space-y-5">
      <Hero driver={driver} position={position} of={of} streak={streak} selected={tab === "streams" ? index : null} onPick={openStream} />
      <StatusBanners
        driver={driver}
        streak={streak}
        settings={srSettings(data)}
        lastStreamDate={data.streams[data.streams.length - 1]?.date}
      />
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
      <div>
        <div role="tablist" aria-label="Your safety rating" className="relative z-10 grid grid-cols-3 items-end gap-1.5 sm:gap-2">
          {tabs.map((t) => {
            const on = t.key === tab;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTab(t.key)}
                className={cn(
                  "flex min-w-0 items-center gap-3 px-2.5 text-left transition-colors sm:px-3.5",
                  on
                    ? "-mb-px rounded-t-2xl bg-zinc-900 pb-[21px] pt-3 shadow-[inset_1px_0_0_rgba(252,165,165,.3),inset_-1px_0_0_rgba(252,165,165,.3),inset_0_1px_0_rgba(252,165,165,.3)] sm:pb-[23px] sm:pt-3.5"
                    : "mb-2 rounded-2xl bg-zinc-900/60 py-3 ring-1 ring-inset ring-white/[0.06] hover:bg-zinc-900 sm:py-3.5",
                )}
              >
                <span
                  className={cn(
                    "hidden size-9 shrink-0 place-items-center rounded-[10px] sm:grid",
                    on ? "bg-red-500/15 text-red-300" : "bg-white/[0.06] text-zinc-300",
                  )}
                >
                  <t.icon className="size-[18px]" />
                </span>
                <span className="grid min-w-0">
                  <b className="truncate text-sm font-semibold text-zinc-100 sm:text-[15px]">{t.label}</b>
                  <span className="truncate text-[11px] text-zinc-400 sm:text-[12.5px]">{t.teaser}</span>
                </span>
              </button>
            );
          })}
        </div>
        <div
          role="tabpanel"
          className={cn(
            "rounded-2xl bg-zinc-900 p-3 ring-1 ring-inset ring-red-300/30 sm:p-4",
            selected === 0 && "rounded-tl-none",
            selected === tabs.length - 1 && "rounded-tr-none",
          )}
        >
          {tab === "streams" &&
            (driver.history.length ? (
              <SrStreams driver={driver} data={data} index={index} onPick={openStream} />
            ) : (
              <p className="p-2 text-sm text-zinc-400">No streams yet.</p>
            ))}
          {tab === "tips" && <DrivingTips driver={driver} data={data} result={tips} />}
          {tab === "prizes" && <MonthPrizes name={driver.name} />}
        </div>
      </div>
    </div>
  );
}

function Hero({
  driver,
  position,
  of,
  streak,
  selected,
  onPick,
}: {
  driver: SafetyDriver;
  position: number;
  of: number;
  streak: DirtyStreak | null;
  selected: number | null;
  onPick: (i: number) => void;
}) {
  const rank = rankOf(driver.sr);
  const idx = SR_RANKS.indexOf(rank);
  const next = idx > 0 ? SR_RANKS[idx - 1] : null;
  const floor = Number.isFinite(rank.min) ? rank.min : 0;
  const progress = next ? Math.max(0, Math.min(1, (driver.sr - floor) / (next.min - floor))) : 1;
  const [mode, setMode] = useRememberedState<"time" | "kind">(`sr:${driver.name}:chart`, "time");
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
            {streak && <StreakChip streak={streak} />}
          </div>
          <p className="mt-0.5 text-sm text-zinc-400">
            #{position} of {of} · rank {rank.rank} · {driver.races} {driver.races === 1 ? "race" : "races"} counted
          </p>
        </div>
        <div className="text-right">
          <div className="font-mono text-5xl font-bold leading-none tabular-nums text-zinc-100">{driver.sr.toFixed(1)}</div>
          <div className={cn("mt-1 text-sm", changeClass(driver.change))}>{signedHalf(driver.change)} last stream</div>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-1.5 flex justify-between text-[11px] text-zinc-500">
          <span>Rank {rank.rank}</span>
          <span>
            {next ? `${half(next.min - driver.sr).toFixed(1)} to rank ${next.rank}` : "Top rank, keep it clean to stay here"}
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
      <div className="mt-5 border-t border-white/[0.06] pt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            {mode === "time" ? (
              <>
                SR after every stream<span className="hidden sm:inline"> · click a point to open that stream</span>
              </>
            ) : (
              "Counted points, by kind"
            )}
          </span>
          <SegmentedControl
            size="sm"
            value={mode}
            onChange={setMode}
            ariaLabel="Chart"
            options={[
              { value: "time", label: "SR over time" },
              { value: "kind", label: "Where it comes from" },
            ]}
          />
        </div>
        {mode === "time" ? <SrChart driver={driver} selected={selected} onPick={onPick} /> : <Breakdown driver={driver} />}
      </div>
    </section>
  );
}

/** SR after each stream, over rank-coloured bands. Hover a point for the stream, click it to open the stream. */
function SrChart({
  driver,
  selected,
  onPick,
}: {
  driver: SafetyDriver;
  selected: number | null;
  onPick: (i: number) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const pts = [{ sr: SR_START, date: "" }, ...driver.history];
  const W = 640;
  const H = 190;
  const L = 28;
  const B = 20;
  const lo = Math.max(0, Math.min(...pts.map((p) => p.sr)) - 8);
  const hi = Math.min(100, Math.max(...pts.map((p) => p.sr)) + 8);
  const y = (v: number) => 6 + (H - B - 6) * (1 - (v - lo) / Math.max(1, hi - lo));
  const x = (i: number) => L + 10 + (i / Math.max(1, pts.length - 1)) * (W - L - 28);
  const step = (W - L - 28) / Math.max(1, pts.length - 1);
  const bands = SR_RANKS.map((r, i) => ({
    r,
    top: Math.min(hi, i === 0 ? 100 : SR_RANKS[i - 1].min),
    bottom: Math.max(lo, Number.isFinite(r.min) ? r.min : lo),
  })).filter((b) => b.top > b.bottom);
  const labelEvery = Math.max(1, Math.ceil(pts.length / 6));
  // history index i is point i + 1
  const sel = selected != null ? selected + 1 : null;
  const hov = hover != null && hover > 0 ? hover : null;
  const tip = hov != null ? pts[hov] : null;
  const tipChange = hov != null ? pts[hov].sr - pts[hov - 1].sr : 0;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none" onMouseLeave={() => setHover(null)}>
        {bands.map((b) => (
          <g key={b.r.rank}>
            <rect x={L} width={W - L} y={y(b.top)} height={y(b.bottom) - y(b.top)} fill={`rgba(${b.r.rgb},.07)`} />
            <line x1={L} x2={W} y1={y(b.bottom)} y2={y(b.bottom)} stroke="rgba(255,255,255,.05)" />
            <text x={L - 6} y={(y(b.top) + y(b.bottom)) / 2 + 4} textAnchor="end" fontSize={11} fontWeight={700} fill={b.r.color}>
              {b.r.rank}
            </text>
          </g>
        ))}
        {sel != null && (
          <rect x={x(sel) - Math.min(18, step / 2)} width={Math.min(36, step)} y={2} height={H - B} rx={6} fill="rgba(252,165,165,.1)" />
        )}
        {hov != null && hov !== sel && (
          <rect x={x(hov) - Math.min(18, step / 2)} width={Math.min(36, step)} y={2} height={H - B} rx={6} fill="rgba(255,255,255,.05)" />
        )}
        <polyline
          points={pts.map((p, i) => `${x(i)},${y(p.sr)}`).join(" ")}
          fill="none"
          stroke="#e4e4e7"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {pts.map((p, i) => (
          <g key={i}>
            {i === sel && <circle cx={x(i)} cy={y(p.sr)} r={9} fill="none" stroke="rgba(252,165,165,.85)" strokeWidth={2} />}
            <circle cx={x(i)} cy={y(p.sr)} r={i === sel || i === hov ? 5 : i === pts.length - 1 ? 4.5 : 3.2} fill={i === 0 ? "#71717a" : rankOf(p.sr).color} />
            {(i % labelEvery === 0 || i === pts.length - 1 || i === sel) && (
              <text
                x={x(i)}
                y={H - 4}
                textAnchor="middle"
                fontSize={10}
                fontWeight={i === sel ? 700 : 400}
                fill={i === sel ? "#fca5a5" : "#71717a"}
              >
                {p.date ? p.date.slice(5).replace("-", "/") : "start"}
              </text>
            )}
          </g>
        ))}
        {/* wide hit areas, one per stream */}
        {pts.map((_, i) =>
          i === 0 ? null : (
            <rect
              key={`hit${i}`}
              x={x(i) - step / 2}
              width={step}
              y={0}
              height={H}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHover(i)}
              onClick={() => onPick(i - 1)}
            >
              <title>{`${fmtDate(pts[i].date)}: ${pts[i].sr.toFixed(1)}`}</title>
            </rect>
          ),
        )}
      </svg>
      {tip && hov != null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-zinc-950/95 px-2.5 py-1.5 text-xs shadow-lg ring-1 ring-white/10"
          style={{ left: `${Math.min(88, Math.max(12, (x(hov) / W) * 100))}%` }}
        >
          <div className="font-medium text-zinc-200">{fmtDate(tip.date, false)}</div>
          <div className="font-mono">
            <span className="text-zinc-100">{tip.sr.toFixed(1)}</span>{" "}
            <span className={changeClass(tipChange)}>{sg(tipChange)}</span>
          </div>
          <div className="text-[10.5px] text-zinc-500">Click to open</div>
        </div>
      )}
    </div>
  );
}

function Breakdown({ driver }: { driver: SafetyDriver }) {
  const sums = new Map<SafetyCategory, number>();
  for (const s of driver.sessions) for (const it of s.items) sums.set(it.cat, (sums.get(it.cat) ?? 0) + it.pts * s.weight);
  const rows = SAFETY_CATEGORIES.map((c) => ({ ...c, v: half(sums.get(c.cat) ?? 0) })).filter((r) => r.v !== 0);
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
        Older races count for less, so these are what's left of each kind today, before the SR's other rules.
      </p>
    </div>
  );
}
