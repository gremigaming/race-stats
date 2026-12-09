import { Flame } from "lucide-react";
import type { DirtyStreak, SrSettings } from "../../league/safety";
import { cn } from "../../utils/cn";

/**
 * Dirty streak highlight (GreMi, 9 Dec 2026): drivers whose last races were dirty get a flame chip on the SR
 * ranking and a banner on their own SR page with the multiplier their next race's penalties (and kick points)
 * start at. Numbers come from safety.json (scripts/safety_rating.py, same steps as the SR itself).
 */

export const fmtMult = (v: number) => `x${Number.isInteger(Math.round(v * 100) / 10) ? v.toFixed(1) : v.toFixed(2)}`;

/** 1 dirty race = orange, 2+ in a row = red. */
const tone = (races: number) =>
  races >= 2
    ? "bg-red-500/15 text-red-300 ring-red-400/35"
    : "bg-orange-500/15 text-orange-300 ring-orange-400/30";

export function streakTitle(s: DirtyStreak) {
  return `Dirty streak: ${s.races} dirty ${s.races === 1 ? "race" : "races"} in a row. Penalties and kick points in the next race count ${fmtMult(s.next)}.`;
}

/** Compact chip for tables: flame, races in a row, next race multiplier. */
export function StreakChip({ streak, className }: { streak: DirtyStreak; className?: string }) {
  return (
    <span
      title={streakTitle(streak)}
      aria-label={streakTitle(streak)}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 align-middle text-[10.5px] font-semibold ring-1 ring-inset",
        tone(streak.races),
        className,
      )}
    >
      <Flame className="size-3" aria-hidden />
      {streak.races}
      <span className="font-normal opacity-70">·</span>
      <span className="font-mono">{fmtMult(streak.next)}</span>
      <span className="font-normal opacity-80">next race</span>
    </span>
  );
}

/** Ranking row on a dirty streak (GreMi, 9 Dec 2026: option B toned down): thin edge line and a fade from the left. */
export const streakRowClass = (s: DirtyStreak) =>
  s.races >= 2
    ? "bg-gradient-to-r from-red-500/[0.10] to-transparent to-55% shadow-[inset_2px_0_0_rgba(248,113,113,.6)]"
    : "bg-gradient-to-r from-orange-500/[0.10] to-transparent to-55% shadow-[inset_2px_0_0_rgba(251,146,60,.6)]";

/** Short mark right after the driver's name in the ranking: flame + next race multiplier. */
export function StreakMark({ streak }: { streak: DirtyStreak }) {
  const hot = streak.races >= 2;
  return (
    <span
      title={streakTitle(streak)}
      aria-label={streakTitle(streak)}
      className="ml-2 inline-flex items-center gap-[3px] align-middle text-[11px] font-normal"
    >
      <Flame className={cn("size-[11px]", hot ? "text-red-400/85" : "text-orange-400/85")} aria-hidden />
      <span className={cn("font-mono", hot ? "text-red-300" : "text-orange-300")}>{fmtMult(streak.next)}</span>
    </span>
  );
}

/** Line under the ranking that explains the marked rows. */
export function StreakLegend({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <p className={cn("flex items-center gap-2 text-xs text-zinc-400", className)}>
      <span className="size-3 shrink-0 rounded-sm bg-gradient-to-r from-orange-500/25 to-transparent shadow-[inset_2px_0_0_rgba(251,146,60,.6)]" />
      <Flame className="size-[11px] shrink-0 text-orange-400/85" aria-hidden />
      Dirty streak: that driver's penalties in their next race count at the multiplier shown (higher after more dirty
      races in a row). One clean race ends it.
    </p>
  );
}

/** Banner on a driver's own SR page. */
export function StreakBanner({ streak, settings }: { streak: DirtyStreak; settings: SrSettings }) {
  const hot = streak.races >= 2;
  const dirty = `${settings.dirty_big} big, ${settings.dirty_medium} medium or ${settings.dirty_small} small incident${settings.dirty_small === 1 ? "" : "s"}`;
  return (
    <section
      className={cn(
        "flex flex-wrap items-center gap-4 rounded-2xl p-4 ring-1 ring-inset sm:flex-nowrap sm:p-5",
        hot
          ? "bg-gradient-to-r from-red-500/[0.16] to-red-500/[0.04] ring-red-400/35"
          : "bg-gradient-to-r from-orange-500/[0.16] to-orange-500/[0.04] ring-orange-400/30",
      )}
    >
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-xl",
          hot ? "bg-red-500/20 text-red-300" : "bg-orange-500/20 text-orange-300",
        )}
      >
        <Flame className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-[15px] font-semibold text-zinc-100">
          Dirty streak: {streak.races} dirty {streak.races === 1 ? "race" : "races"} in a row
        </h4>
        <p className="mt-0.5 text-sm text-zinc-300">
          Every penalty in your next race counts {fmtMult(streak.next)}, kick points too. If that race turns dirty
          again, the incident that does it counts at its normal value and the penalties after it count{" "}
          {fmtMult(streak.after)}.
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          One clean race ends the streak. A race is dirty with {dirty}.
        </p>
      </div>
      <div className="ml-auto text-right">
        <div
          className={cn(
            "font-mono text-4xl font-bold leading-none tabular-nums",
            hot ? "text-red-300" : "text-orange-300",
          )}
        >
          {fmtMult(streak.next)}
        </div>
        <div className="mt-1 text-[11px] uppercase tracking-wider text-zinc-500">next race</div>
      </div>
    </section>
  );
}
