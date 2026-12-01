import { ShieldCheck, Ticket, Trophy } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useTelemetry } from "../../context/TelemetryContext";
import { driverKey } from "../../league/league";
import {
  currentMonth,
  fmtChance,
  fmtPerRace,
  personOf,
  timeLeft,
  type PrizeData,
  type PrizeMonth,
} from "../../league/prizes";
import { cn } from "../../utils/cn";

/**
 * The Prizes tab of the personal SR page (option C, 1 Dec 2026): this month's progress, the three prizes in
 * one line each, and the standings with the driver highlighted.
 */

/** The running month (for the race count) and the month whose standings show (the ended one until it's drawn). */
function months(data: PrizeData | null) {
  if (!data) return { live: undefined, board: undefined };
  const live = data.months.find((m) => m.status === "live");
  const shown = currentMonth(data);
  const board = shown && shown.status !== "locked" && shown.people && Object.keys(shown.people).length ? shown : live;
  return { live: live ?? shown, board };
}

const excluded = (data: PrizeData, name: string) => (data.rules.exclude ?? []).some((x) => driverKey(x) === driverKey(name));

/** "3 / 10 races · 30 days left" for the tab's preview card. */
export function usePrizeTeaser(name: string): string | null {
  const { league } = useTelemetry();
  const data = league?.prizesData ?? null;
  const { live } = months(data);
  if (!data || !live || live.status === "locked") return null;
  if (excluded(data, name)) return "host: not in the draw";
  const races = personOf(live, driverKey(name))?.[1].races ?? 0;
  return `${races} / ${data.rules.minRaces} races · ${live.status === "live" ? timeLeft(live.end) : "draw soon"}`;
}

export function MonthPrizes({ name }: { name: string }) {
  const { league } = useTelemetry();
  const { formulaKey } = useParams();
  const data = league?.prizesData ?? null;
  const { live, board } = months(data);
  if (!data || !live || live.status === "locked")
    return <p className="p-2 text-sm text-zinc-400">The monthly prizes aren't running right now.</p>;
  const key = driverKey(name);
  const out = excluded(data, name);
  const min = data.rules.minRaces;
  const top = data.rules.drawTop ?? 5;
  const amount = data.rules.amount;
  const races = personOf(live, key)?.[1].races ?? 0;
  const left = Math.max(0, min - races);
  const isLive = live.status === "live";
  return (
    <div className="space-y-3.5">
      <section className="rounded-xl bg-gradient-to-br from-amber-500/10 via-zinc-950/50 to-zinc-950/50 p-4 ring-1 ring-inset ring-white/[0.05]">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-300">
            <Trophy className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {live.label}
              {live.test ? " (test month)" : ""} · {isLive ? timeLeft(live.end) : "month over, draw soon"}
            </div>
            <b className="block text-xl text-zinc-100">
              {races} of {min} races
            </b>
            <p className="text-sm text-zinc-300">
              {out
                ? "The host isn't in the prize draws."
                : races >= min
                  ? isLive
                    ? `You're in for all three €${amount} prizes. Every clean race from now on is one more lottery ticket.`
                    : `You're in the draw for all three €${amount} prizes.`
                  : isLive
                    ? `Race ${left} more ${left === 1 ? "time" : "times"} this month to enter all three €${amount} prizes. Every clean race is a lottery ticket.`
                    : `Not enough races for the draw this time. A new month means a fresh start.`}
            </p>
          </div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, (100 * races) / min)}%` }} />
        </div>
        <div className="mt-1 text-[11px] text-zinc-500">{left > 0 ? `${left} ${left === 1 ? "race" : "races"} to go` : "minimum reached"}</div>
      </section>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          { icon: Trophy, tone: "text-purple-300", title: "Highest SR", text: `The top ${top} at month end go into a draw. A higher SR gives a bigger chance.` },
          { icon: ShieldCheck, tone: "text-emerald-300", title: "Cleanest month", text: `Fewest penalty points per race. The top ${top} go into a draw.` },
          {
            icon: Ticket,
            tone: "text-cyan-300",
            title: "Clean-race lottery",
            text: `One ticket per clean race, if your SR is ${data.rules.lotteryMinSr}+ at the draw.`,
          },
        ].map((c) => (
          <div key={c.title} className="rounded-xl bg-zinc-950/50 p-3.5 ring-1 ring-inset ring-white/[0.05]">
            <c.icon className={cn("mb-2 size-5", c.tone)} />
            <b className="block text-sm text-zinc-100">{c.title}</b>
            <p className="text-[12.5px] leading-relaxed text-zinc-400">{c.text}</p>
          </div>
        ))}
      </div>

      {board && <Standings month={board} isLive={board === live && isLive} me={key} top={top} />}
      <Link to={`/${formulaKey ?? "all"}/prizes`} className="inline-block px-1 text-[13px] font-medium text-rose-300 hover:text-rose-200">
        Full prize page →
      </Link>
    </div>
  );
}

function Standings({ month, isLive, me, top }: { month: PrizeMonth; isLive: boolean; me: string; top: number }) {
  const mine = personOf(month, me);
  const p = mine?.[1];
  const lottery = [...month.lottery.drivers].sort((a, b) => b.tickets - a.tickets);
  const lotPos = lottery.findIndex((d) => driverKey(d.name) === me);
  const boards: { title: string; rows: { pos: number; name: string; value: string }[]; mine?: { pos: number; value: string } }[] = [
    {
      title: `Highest SR · top ${top} drawn`,
      rows: month.sr.slice(0, top).map((r, i) => ({ pos: i + 1, name: r.name, value: r.sr.toFixed(1) })),
      mine: p && p.srPos > 0 ? { pos: p.srPos, value: p.sr.toFixed(1) } : undefined,
    },
    {
      title: `Cleanest month · top ${top} drawn`,
      rows: month.clean.slice(0, top).map((r, i) => ({ pos: i + 1, name: r.name, value: fmtPerRace(r.perRace) })),
      mine: p && p.cleanPos > 0 ? { pos: p.cleanPos, value: fmtPerRace(p.perRace) } : undefined,
    },
    {
      title: `Lottery · ${month.lottery.total} tickets`,
      rows: lottery.slice(0, top).map((r, i) => ({ pos: i + 1, name: r.name, value: String(r.tickets) })),
      mine: lotPos >= 0 ? { pos: lotPos + 1, value: String(lottery[lotPos].tickets) } : undefined,
    },
  ];
  const empty = !month.sr.length && !month.clean.length && !lottery.length;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-2 px-1">
        <h4 className="text-base font-semibold text-zinc-100">
          {isLive ? `${month.label} standings` : `How you did in ${month.label.split(" ")[0]}`}
        </h4>
        <span className="text-xs text-zinc-500">
          {isLive ? "live, updated after every stream" : `${month.test ? "test month, " : ""}final standings`}
        </span>
      </div>
      {empty ? (
        <p className="px-1 text-sm text-zinc-500">No standings yet: they start after the first race of the month.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {boards.map((b) => {
            const inTop = b.rows.some((r) => driverKey(r.name) === me);
            return (
              <div key={b.title} className="rounded-xl bg-zinc-950/50 p-3 ring-1 ring-inset ring-white/[0.05]">
                <div className="mb-1.5 px-1 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-500">{b.title}</div>
                {b.rows.map((r) => (
                  <Row key={r.name} pos={r.pos} name={r.name} value={r.value} hot={driverKey(r.name) === me} />
                ))}
                {!inTop && b.mine && mine && <Row pos={b.mine.pos} name={mine[0]} value={b.mine.value} hot />}
              </div>
            );
          })}
        </div>
      )}
      {p && (p.srChance || p.cleanChance) ? (
        <p className="px-1 text-xs text-amber-200">
          Your chance in the draw:
          {p.srChance ? ` highest SR ${fmtChance(p.srChance)}` : ""}
          {p.srChance && p.cleanChance ? "," : ""}
          {p.cleanChance ? ` cleanest month ${fmtChance(p.cleanChance)}` : ""}.
        </p>
      ) : null}
    </div>
  );
}

function Row({ pos, name, value, hot }: { pos: number; name: string; value: string; hot?: boolean }) {
  return (
    <div
      className={cn(
        "grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-2 py-1.5 text-[13px]",
        hot ? "bg-red-950/50 ring-1 ring-inset ring-red-400/40" : "",
      )}
    >
      <span className="font-mono text-xs text-zinc-500">{pos}</span>
      <span className={cn("truncate", hot ? "font-semibold text-zinc-100" : "text-zinc-300")}>{name}</span>
      <span className="font-mono tabular-nums text-zinc-200">{value}</span>
    </div>
  );
}
