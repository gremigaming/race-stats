import { Check, ChevronDown, Clapperboard, TrendingUp } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useTelemetry } from "../../context/TelemetryContext";
import { driverKey } from "../../league/league";
import { srSettings, type SafetyData, type SafetyDriver, type SrSettings } from "../../league/safety";
import { driverTips, leagueRates, MIN_RACES, type DriverTips, type Tip, type TipEvent } from "../../league/tips";
import { cn } from "../../utils/cn";
import { viewerQuery } from "../incidents/data";

/** How many tips stay open; the rest fold under "more tips" (GreMi approved 3, 30 Nov 2026). */
const OPEN_TIPS = 3;

const pts = (n: number) => (Math.round(n * 2) / 2).toFixed(1);

/** League rates are the same for every driver: worked out once per safety.json. */
const ratesCache = new WeakMap<SafetyData, ReturnType<typeof leagueRates>>();
function ratesOf(data: SafetyData) {
  const known = ratesCache.get(data);
  if (known) return known;
  const r = leagueRates(data);
  ratesCache.set(data, r);
  return r;
}

/** The driver's tips (shared by the tab and its teaser number). */
export function useDriverTips(driver: SafetyDriver, data: SafetyData): DriverTips {
  const { league } = useTelemetry();
  const perf = league?.performance.get(driverKey(driver.name));
  const perfData = league?.performanceData ?? null;
  const allRaces = league?.allRaces;
  return useMemo(() => {
    const laps = new Map<string, number>();
    for (const r of allRaces ?? []) {
      const tot = r.session?.["session-info"]?.["total-laps"];
      if (tot) laps.set(r.file.split("/").pop() ?? r.file, tot);
    }
    return driverTips(driver, ratesOf(data), perf, perfData, laps);
  }, [driver, data, perf, perfData, allRaces]);
}

/** Tips that never get the repeat-habit extra: they cover every incident (scripts/sr_habit.py GENERAL). */
const GENERAL = new Set(["A1", "A2"]);

/**
 * The live repeat-habit multiplier of one of the first three tips: how many of the driver's last `habit_races`
 * counted races had this habit, and what the next incident of it would cost (that race counts too).
 */
function habitOf(tip: Tip, index: number, races: number, s: SrSettings) {
  if (!s.habit_on || index >= OPEN_TIPS || GENERAL.has(tip.id) || !tip.events.length) return null;
  const window = s.habit_races ?? 40;
  const seen = new Set(tip.events.filter((e) => e.race >= races - window).map((e) => e.race)).size;
  const next = seen + 1;
  const x = next >= (s.habit_step2 ?? 6) ? (s.habit_x2 ?? 1.5) : next >= (s.habit_step1 ?? 3) ? (s.habit_x1 ?? 1.25) : null;
  return { seen, window, x };
}

const WORDS = ["", "one", "two", "three"];

export function DrivingTips({ driver, data, result }: { driver: SafetyDriver; data: SafetyData; result: DriverTips }) {
  const settings = srSettings(data);
  const open = result.tips.slice(0, OPEN_TIPS);
  const more = result.tips.slice(OPEN_TIPS);
  if (!result.enough)
    return (
      <p data-driving-tips className="p-2 text-sm text-zinc-400">
        Tips show after {MIN_RACES} races. {driver.name} has {result.races} so far.
      </p>
    );
  return (
    <div data-driving-tips className="space-y-4">
      <p className="max-w-[90ch] text-sm leading-relaxed text-zinc-300">
        {open.length === 0 ? (
          "Nothing stands out: no habit costs you more SR than it does the rest of the league. Keep it up."
        ) : (
          <>
            Most of your lost SR comes from{" "}
            <b className="text-zinc-100">
              {open.length === 1 ? "one habit" : `${WORDS[open.length]} habits`}
            </b>
            . Start with number 1. Each tip compares your at-fault incidents from the last {result.races} races with the
            rest of the league.
          </>
        )}
      </p>
      {open.length > 0 && (
        <div className={TIP_GRID}>
          {open.map((t, i) => (
            <TipCard key={t.id} tip={t} n={i + 1} first={i === 0} driver={driver.name} habit={habitOf(t, i, result.races, settings)} settings={settings} />
          ))}
        </div>
      )}
      {more.length > 0 && <MoreTips tips={more} driver={driver.name} settings={settings} />}
      {result.good.length > 0 && (
        <div className="grid grid-cols-1 gap-3">
          {result.good.map((g) => (
            <div key={g.id} className="flex items-start gap-2.5 rounded-xl bg-emerald-400/10 px-4 py-3">
              {g.kind === "better" ? (
                <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              ) : (
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              )}
              <div>
                <p className="text-[13.5px] font-semibold text-emerald-300">{g.title}</p>
                <p className="text-[12.5px] text-zinc-300">{g.text}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11.5px] leading-relaxed text-zinc-500">
        Tips use only incidents where you were (partly) at fault, penalties from the game and your telemetry. Racing
        incidents never count against you here, and light taps are left out. Updated after every stream.
        {settings.habit_on &&
          ` A habit from your top 3 tips that shows up in ${settings.habit_step1} to ${(settings.habit_step2 ?? 6) - 1} of your last ${settings.habit_races} races makes its incidents cost x${settings.habit_x1} in your SR, ${settings.habit_step2}+ races x${settings.habit_x2}. Go ${settings.habit_fixed_races} races without it and you get +${settings.habit_fixed_bonus} SR and those extras back.`}
      </p>
    </div>
  );
}

/**
 * Tip cards line up row by row on wide screens: each card is a subgrid with the same 8 slots
 * (header, cost, title + why, fixes, facts, trend, chips, watch), so a short "why" never shifts the rest.
 */
const TIP_GRID = "grid grid-cols-1 gap-3 lg:grid-cols-3"; // cards use lg:row-span-8

function label(t: Tip, first: boolean) {
  if (t.top) return { text: "Biggest habit", cls: "bg-red-500/10 text-red-300" };
  if (first) return { text: "Biggest SR cost", cls: "bg-red-500/10 text-red-300" };
  if (t.id === "A6") return { text: "Your trouble spot", cls: "bg-amber-500/10 text-amber-300" };
  if (t.league != null && t.count >= 2.5 * t.league) return { text: "Happens often", cls: "bg-red-500/10 text-red-300" };
  return { text: "Worth a look", cls: "bg-amber-500/10 text-amber-300" };
}

function TipCard({
  tip,
  n,
  first,
  driver,
  habit,
  settings,
}: {
  tip: Tip;
  n?: number;
  first: boolean;
  driver: string;
  habit?: ReturnType<typeof habitOf>;
  settings: SrSettings;
}) {
  const [showList, setShowList] = useState(false);
  const pill = label(tip, first);
  const max = Math.max(1, ...tip.spark);
  const recent = tip.spark.slice(-3).some((x) => x > 0);
  const slot = (show: boolean, node: ReactNode) => (show ? node : <div aria-hidden className="hidden lg:block" />);
  return (
    <article
      className="flex min-w-0 flex-col gap-3 rounded-xl bg-zinc-950/50 p-4 ring-1 ring-inset ring-white/[0.05] lg:row-span-8 lg:grid lg:grid-rows-subgrid"
    >
      <div className="flex min-h-7 flex-wrap items-center gap-2">
        {n != null && (
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-red-500/10 font-mono text-xs font-semibold text-red-200 ring-1 ring-inset ring-red-400/25">
            {n}
          </span>
        )}
        <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider", pill.cls)}>
          {pill.text}
        </span>
        {habit?.x != null ? (
          <span
            className="whitespace-nowrap rounded-full bg-orange-500/15 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-orange-300"
            title={`Seen in ${habit.seen} of your last ${habit.window} races. Your next incident of this habit costs x${habit.x} in your SR. Go ${settings.habit_fixed_races} races without it to get +${settings.habit_fixed_bonus} SR.`}
          >
            x{habit.x} repeat habit
          </span>
        ) : habit ? (
          <span
            className="whitespace-nowrap rounded-full bg-white/[0.05] px-2 py-0.5 text-[10.5px] text-zinc-400"
            title={`From ${settings.habit_step1} races with this habit its incidents cost x${settings.habit_x1}.`}
          >
            Seen in {habit.seen} of {habit.window} races
          </span>
        ) : null}
      </div>
      {slot(
        tip.cost > 0,
        <div className="font-mono text-3xl leading-none text-red-300">
          −{pts(tip.cost)}
          <small className="ml-1 text-xs text-zinc-500">SR</small>
        </div>,
      )}
      <div className="space-y-1.5">
        <h4 className="text-base font-semibold leading-snug text-zinc-100">{tip.title}</h4>
        <p className="text-[13.5px] leading-relaxed text-zinc-300">{tip.why}</p>
      </div>
      <div className="space-y-1.5">
        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">How to fix it</div>
        <ul className="list-disc space-y-0.5 pl-[18px] text-[13px] text-zinc-300">
          {tip.fix.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </div>
      {slot(
        tip.facts.length > 0,
        <div className="grid grid-cols-2 content-start gap-2">
          {tip.facts.map((f, i) => (
            <div
              key={f.label}
              className={cn(
                "min-w-0 rounded-lg bg-black/30 px-3 py-2",
                tip.facts.length % 2 === 1 && i === tip.facts.length - 1 && "col-span-2",
              )}
            >
              <div className="truncate font-mono text-base tabular-nums text-zinc-100">{f.value}</div>
              <div className="text-[11px] text-zinc-500">{f.label}</div>
            </div>
          ))}
        </div>,
      )}
      {slot(
        tip.events.length > 0 && tip.spark.length >= 3,
        <div>
          <div className="flex h-[26px] items-end gap-[3px]" aria-label="Times per stream, last streams">
            {tip.spark.map((v, i) => (
              <i
                key={i}
                className={cn("min-h-[2px] flex-1 rounded-t-sm", v > 0 ? "bg-red-400" : "bg-zinc-700")}
                style={{ height: `${v > 0 ? 25 + (75 * v) / max : 8}%` }}
                title={`${v} in this stream`}
              />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10.5px] text-zinc-500">
            <span>{tip.spark.length} streams ago</span>
            <span>{recent ? "still happening" : "not lately"}</span>
          </div>
        </div>,
      )}
      {slot(
        tip.chips.length > 0,
        <div className="flex flex-wrap content-start gap-1.5">
          {tip.chips.map((c) => (
            <span key={c} className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] text-zinc-300">
              {c}
            </span>
          ))}
        </div>,
      )}
      {slot(
        tip.events.length > 0,
        <div className="mt-auto lg:mt-0 lg:self-end">
          <button
            type="button"
            onClick={() => setShowList((s) => !s)}
            aria-expanded={showList}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-white/[0.07] text-[13px] font-medium text-zinc-200 transition-colors hover:bg-red-500/15 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/70"
          >
            <Clapperboard className="h-3.5 w-3.5 text-red-300" />
            {showList ? "Hide incidents" : `Watch ${tip.events.length} ${tip.events.length === 1 ? "incident" : "incidents"}`}
          </button>
          {showList && <EventList events={tip.events} driver={driver} />}
        </div>,
      )}
    </article>
  );
}

function EventList({ events, driver }: { events: TipEvent[]; driver: string }) {
  const { formulaKey } = useParams<{ formulaKey: string }>();
  const { scopeKey } = useTelemetry();
  const scope = formulaKey ?? scopeKey ?? "all";
  const rows = [...events].sort((a, b) => b.race - a.race);
  return (
    <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
      {rows.map((e, i) => (
        <li key={i}>
          <Link
            to={`/${scope}/incidents?${viewerQuery(e.file, e.lap, [driver, ...e.vs], e.item.watch, e.item.inc)}`}
            className="flex items-center gap-2 rounded-md bg-black/25 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-red-500/10 hover:text-red-100"
          >
            <span className="w-28 shrink-0 truncate text-zinc-200">{e.track}</span>
            <span className="min-w-0 flex-1 truncate">
              {e.lap != null ? `Lap ${e.lap}` : ""}
              {e.where && !/^lap \d+$/i.test(e.where) ? ` · ${e.where}` : ""}
              {e.vs.length ? ` · with ${e.vs.join(", ")}` : ""}
            </span>
            <span className="shrink-0 font-mono text-red-300">−{pts(e.cost)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function MoreTips({ tips, driver, settings }: { tips: Tip[]; driver: string; settings: SrSettings }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-xl bg-zinc-950/50 px-4 py-3 text-left text-[13px] text-zinc-300 ring-1 ring-inset ring-white/[0.05] transition-colors hover:bg-zinc-950/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/70"
      >
        <span>
          {tips.length} more {tips.length === 1 ? "tip" : "tips"}
        </span>
        <span className="flex items-center gap-1.5 text-zinc-500">
          smaller SR cost
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <div className={TIP_GRID}>
          {tips.map((t) => (
            <TipCard key={t.id} tip={t} first={false} driver={driver} settings={settings} />
          ))}
        </div>
      )}
    </>
  );
}
