import { Trophy } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { cardClass } from "../Card";
import { useTelemetry } from "../../context/TelemetryContext";
import { driverKey } from "../../league/league";
import { fmtChance, fmtPerRace, currentMonth, ordinal, personOf, timeLeft } from "../../league/prizes";
import { cn } from "../../utils/cn";

/** This month's prize standing for one driver, on their personal SR page (mockup "Driver prize card", 30 Nov 2026). */
export function MonthPrizes({ name }: { name: string }) {
  const { league } = useTelemetry();
  const { formulaKey } = useParams();
  const data = league?.prizesData ?? null;
  // The month that just ended stays on the card until its prizes are drawn and published (GreMi, 1 Dec 2026)
  const month = currentMonth(data);
  if (!data || !month || month.status === "locked") return null;
  const live = month.status === "live";
  if ((data.rules.exclude ?? []).some((x) => driverKey(x) === driverKey(name))) return null;
  const mine = personOf(month, driverKey(name));
  const min = data.rules.minRaces;
  const p = mine?.[1];
  const races = p?.races ?? 0;
  const short = month.label.split(" ")[0];
  const top = data.rules.drawTop ?? 5;
  const drawNote = (pos: number, chance?: number) =>
    !p?.qualified ? `would be ${ordinal(pos)}` : chance ? `${ordinal(pos)} · ${fmtChance(chance)} chance` : pos > top ? `${ordinal(pos)} · top ${top} drawn` : ordinal(pos);
  const rows: { dot: string; label: string; value: string; note: string; hot?: boolean }[] = p
    ? [
        {
          dot: "bg-purple-400",
          label: "Highest SR",
          value: p.sr.toFixed(1),
          note: drawNote(p.srPos, p.srChance),
          hot: !!p.srChance,
        },
        {
          dot: "bg-emerald-400",
          label: "Cleanest month",
          value: fmtPerRace(p.perRace),
          note: drawNote(p.cleanPos, p.cleanChance),
          hot: !!p.cleanChance,
        },
        {
          dot: "bg-cyan-400",
          label: "Lottery tickets",
          value: String(p.tickets),
          note: p.inPot
            ? `${((100 * p.tickets) / Math.max(1, month.lottery.total)).toFixed(1)}% chance`
            : p.lotteryBlock === "races"
              ? `on hold till ${min} races`
              : p.lotteryBlock === "sr"
                ? `on hold till SR ${data.rules.lotteryMinSr}+`
                : "no clean race yet",
        },
      ]
    : [];
  return (
    <section className={cn(cardClass, "flex flex-col gap-4")}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-semibold text-zinc-50">
            {short} prizes{month.test ? " (test month)" : ""}
          </h2>
        </div>
        <span className="text-xs text-amber-200">{live ? timeLeft(month.end) : "month over · draw soon"}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[13px]">
          <span className="text-zinc-300">{live ? "Races this month" : `Races in ${short}`}</span>
          <span className="font-mono font-semibold tabular-nums">
            {races} / {min}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full bg-amber-400" style={{ width: `${Math.min(100, (100 * races) / min)}%` }} />
        </div>
        <span className="text-xs text-zinc-400">
          {races >= min
            ? live
              ? "You're in for all three prizes."
              : "You're in the draw for all three prizes."
            : live
              ? `${min - races} more race${min - races === 1 ? "" : "s"} enter${min - races === 1 ? "s" : ""} you for all three prizes.`
              : `Not enough races in ${short} for the draw. A new month means a fresh start.`}
        </span>
      </div>
      {rows.length > 0 && (
        <div className="flex flex-col">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center gap-3 border-t border-white/[0.06] py-2.5">
              <span className={cn("h-2 w-2 rounded-full", r.dot)} />
              <span className="flex-1 text-sm">{r.label}</span>
              <span className="font-mono text-sm font-semibold tabular-nums">{r.value}</span>
              <span className={cn("w-36 text-right text-xs", r.hot ? "font-semibold text-amber-200" : "text-zinc-400")}>{r.note}</span>
            </div>
          ))}
        </div>
      )}
      <p className="rounded-lg bg-zinc-950/60 px-3.5 py-3 text-[13px] leading-relaxed text-zinc-300">
        Every clean race adds a lottery ticket. A contact you&apos;re to blame for adds penalty points and costs you that
        ticket.
      </p>
      <Link to={`/${formulaKey ?? "all"}/prizes`} className="text-[13px] font-medium text-rose-300 hover:text-rose-200">
        See all prize standings →
      </Link>
    </section>
  );
}
