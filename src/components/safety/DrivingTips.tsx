import { Check, ChevronDown, Clapperboard, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { cardClass } from "../Card";
import { SectionHeader } from "../ui/SectionHeader";
import { useTelemetry } from "../../context/TelemetryContext";
import { driverKey } from "../../league/league";
import type { SafetyData, SafetyDriver } from "../../league/safety";
import { driverTips, leagueRates, MIN_RACES, type Tip, type TipEvent } from "../../league/tips";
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

export function DrivingTips({ driver, data }: { driver: SafetyDriver; data: SafetyData }) {
  const { league } = useTelemetry();
  const perf = league?.performance.get(driverKey(driver.name));
  const perfData = league?.performanceData ?? null;
  const allRaces = league?.allRaces;
  const result = useMemo(() => {
    const laps = new Map<string, number>();
    for (const r of allRaces ?? []) {
      const tot = r.session?.["session-info"]?.["total-laps"];
      if (tot) laps.set(r.file.split("/").pop() ?? r.file, tot);
    }
    return driverTips(driver, ratesOf(data), perf, perfData, laps);
  }, [driver, data, perf, perfData, allRaces]);

  const open = result.tips.slice(0, OPEN_TIPS);
  const more = result.tips.slice(OPEN_TIPS);
  return (
    <section className={cardClass}>
      <SectionHeader title="Driving tips" hint={`From your last ${result.races} races · updated after every stream`} />
      {!result.enough ? (
        <p className="text-sm text-zinc-400">
          Tips show after {MIN_RACES} races. {driver.name} has {result.races} so far.
        </p>
      ) : (
        <>
          <p className="mb-4 max-w-[70ch] text-sm text-zinc-300">
            {open.length === 0
              ? "Nothing stands out: no habit costs you more SR than it does the rest of the league. Keep it up."
              : open.length === 1
                ? "One habit costs you more SR than it does most drivers. Fix this first."
                : <>Most of your lost SR comes from <b className="text-zinc-100">{open.length === 2 ? "two" : "three"} habits</b>. Fix these first.</>}{" "}
            {open.length > 0 && "Each tip is based on the incidents where you were (partly) at fault, compared with the rest of the league."}
          </p>
          {open.length > 0 && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {open.map((t, i) => (
                <TipCard key={t.id} tip={t} first={i === 0} driver={driver.name} />
              ))}
            </div>
          )}
          {more.length > 0 && <MoreTips tips={more} driver={driver.name} />}
          {result.good.length > 0 && (
            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {result.good.map((g) => (
                <div key={g.id} className="flex items-start gap-2.5 rounded-xl bg-emerald-400/10 px-3.5 py-3">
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
          <p className="mt-3.5 text-[11.5px] text-zinc-500">
            Tips use only incidents where you were (partly) at fault, penalties from the game and your telemetry.
            Racing incidents never count against you here, and light taps are left out.
          </p>
        </>
      )}
    </section>
  );
}

function label(t: Tip, first: boolean) {
  if (t.top) return { text: "Biggest habit", cls: "bg-red-500/10 text-red-300" };
  if (first) return { text: "Biggest SR cost", cls: "bg-red-500/10 text-red-300" };
  if (t.id === "A6") return { text: "Your trouble spot", cls: "bg-amber-500/10 text-amber-300" };
  if (t.league != null && t.count >= 2.5 * t.league) return { text: "Happens often", cls: "bg-red-500/10 text-red-300" };
  return { text: "Worth a look", cls: "bg-amber-500/10 text-amber-300" };
}

function TipCard({ tip, first, driver }: { tip: Tip; first: boolean; driver: string }) {
  const [showList, setShowList] = useState(false);
  const pill = label(tip, first);
  const max = Math.max(1, ...tip.spark);
  const recent = tip.spark.slice(-3).some((x) => x > 0);
  return (
    <article className="flex min-w-0 flex-col gap-2.5 rounded-xl bg-white/[0.04] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider", pill.cls)}>
          {pill.text}
        </span>
        {tip.cost > 0 && <span className="whitespace-nowrap font-mono text-xs text-red-300">−{pts(tip.cost)} SR</span>}
      </div>
      <h4 className="text-base font-semibold leading-snug text-zinc-100">{tip.title}</h4>
      <p className="text-[13px] text-zinc-400">{tip.why}</p>
      <ul className="list-disc space-y-0.5 pl-[18px] text-[13px] text-zinc-300">
        {tip.fix.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {tip.facts.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 rounded-lg bg-black/25 px-3 py-2.5 text-xs">
          {tip.facts.map((f) => (
            <div key={f.label} className="contents">
              <dt className="text-zinc-500">{f.label}</dt>
              <dd className="text-right tabular-nums text-zinc-300">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {tip.events.length > 0 && tip.spark.length >= 3 && (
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
          <div className="flex justify-between text-[10.5px] text-zinc-500">
            <span>{tip.spark.length} streams ago</span>
            <span>{recent ? "still happening" : "not lately"}</span>
          </div>
        </div>
      )}
      {tip.chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tip.chips.map((c) => (
            <span key={c} className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] text-zinc-300">
              {c}
            </span>
          ))}
        </div>
      )}
      {tip.events.length > 0 && (
        <div className="mt-auto">
          <button
            type="button"
            onClick={() => setShowList((s) => !s)}
            aria-expanded={showList}
            className="inline-flex h-[30px] w-full items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] text-xs font-medium text-zinc-200 transition-colors hover:bg-red-500/15 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/70"
          >
            <Clapperboard className="h-3.5 w-3.5 text-red-300" />
            {showList ? "Hide incidents" : `Watch ${tip.events.length} ${tip.events.length === 1 ? "incident" : "incidents"}`}
          </button>
          {showList && <EventList events={tip.events} driver={driver} />}
        </div>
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

function MoreTips({ tips, driver }: { tips: Tip[]; driver: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3.5 rounded-xl bg-black/20">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[13px] text-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/70 rounded-xl"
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
        <div className="grid grid-cols-1 gap-3 border-t border-white/[0.06] p-3 lg:grid-cols-3">
          {tips.map((t) => (
            <TipCard key={t.id} tip={t} first={false} driver={driver} />
          ))}
        </div>
      )}
    </div>
  );
}
