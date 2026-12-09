import type { DirtyStreak, SrSettings } from "../../league/safety";
import { cn } from "../../utils/cn";

/**
 * Dirty streak highlight (GreMi, 9 Dec 2026): drivers whose last races were dirty get a mark in the SR ranking and
 * a banner on their own SR page with the multiplier their next race's penalties (and kick points) start at.
 * Numbers come from safety.json (scripts/safety_rating.py, same steps as the SR itself). The ranking also marks
 * a kick warning / kick in the latest stream (kickStatus) and banned drivers. Emotes picked by GreMi.
 */

export const EMOTE = { streak: "💥", warn: "⚠️", kick: "❌", ban: "⛔" } as const;
type Status = keyof typeof EMOTE;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

const Emote = ({ e, className }: { e: string; className?: string }) => (
  <span aria-hidden className={cn("leading-none", className)} style={{ fontFamily: EMOJI_FONT }}>
    {e}
  </span>
);

export const fmtMult = (v: number) => `x${Number.isInteger(Math.round(v * 100) / 10) ? v.toFixed(1) : v.toFixed(2)}`;

/** 1 dirty race = orange, 2+ in a row = red. */
const tone = (races: number) =>
  races >= 2
    ? "bg-red-500/15 text-red-300 ring-red-400/35"
    : "bg-orange-500/15 text-orange-300 ring-orange-400/30";

const lastDirty = (races: number) => (races === 1 ? "Last race was dirty" : `Last ${races} races were dirty`);

export function streakTitle(s: DirtyStreak) {
  return `Dirty streak: ${lastDirty(s.races).toLowerCase()}. Penalties and kick points in the next race count ${fmtMult(s.next)}.`;
}

/** Compact chip next to the name on the personal page: 💥 + next race multiplier. */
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
      <Emote e={EMOTE.streak} className="text-[11px]" />
      <span className="font-mono">{fmtMult(streak.next)}</span>
      <span className="font-normal opacity-80">next race</span>
    </span>
  );
}

const ROW: Record<Status | "hot", string> = {
  streak: "bg-gradient-to-r from-orange-500/[0.10] to-transparent to-55% shadow-[inset_2px_0_0_rgba(251,146,60,.6)]",
  hot: "bg-gradient-to-r from-red-500/[0.10] to-transparent to-55% shadow-[inset_2px_0_0_rgba(248,113,113,.6)]",
  warn: "bg-gradient-to-r from-yellow-500/[0.10] to-transparent to-55% shadow-[inset_2px_0_0_rgba(250,204,21,.6)]",
  kick: "bg-gradient-to-r from-red-500/[0.12] to-transparent to-55% shadow-[inset_2px_0_0_rgba(248,113,113,.7)]",
  ban: "bg-gradient-to-r from-red-900/30 to-transparent to-55% shadow-[inset_2px_0_0_rgba(239,68,68,.9)]",
};
const TEXT: Record<Status | "hot", string> = {
  streak: "text-orange-300",
  hot: "text-red-300",
  warn: "text-yellow-300",
  kick: "text-red-300",
  ban: "text-red-400",
};
const LABEL: Record<Status, string> = { streak: "", warn: "warning", kick: "kicked", ban: "banned" };
const TITLE: Record<Exclude<Status, "streak">, string> = {
  warn: "Close to a kick line in the latest stream",
  kick: "Over a kick line in the latest stream",
  ban: "Banned: SR 0",
};

export interface RankStatus {
  streak: DirtyStreak | null;
  kick?: "warn" | "kick";
  banned?: boolean;
}

/** Ranking row (GreMi, 9 Dec 2026: option B toned down): thin edge line and a fade from the left. Worst status wins. */
export function statusRowClass(st: RankStatus): string | false {
  if (st.banned) return ROW.ban;
  if (st.kick === "kick") return ROW.kick;
  if (st.streak) return st.streak.races >= 2 ? ROW.hot : ROW.streak;
  if (st.kick === "warn") return ROW.warn;
  return false;
}

function Mark({ kind, text, title, hot }: { kind: Status; text: string; title: string; hot?: boolean }) {
  return (
    <span title={title} aria-label={title} className="ml-2 inline-flex items-center gap-1 align-middle text-[11px] font-normal">
      <Emote e={EMOTE[kind]} className="text-[12px]" />
      <span className={cn("font-mono", TEXT[hot ? "hot" : kind])}>{text}</span>
    </span>
  );
}

/** Short marks right after the driver's name in the ranking: 💥 x1.5, ⚠️ warning, ❌ kicked, ⛔ banned. */
export function StatusMarks({ st }: { st: RankStatus }) {
  const other: Exclude<Status, "streak"> | null = st.banned ? "ban" : st.kick ?? null;
  return (
    <>
      {st.streak && !st.banned && (
        <Mark kind="streak" text={fmtMult(st.streak.next)} title={streakTitle(st.streak)} hot={st.streak.races >= 2} />
      )}
      {other && <Mark kind={other} text={LABEL[other]} title={TITLE[other]} />}
    </>
  );
}

/** Line under the ranking that explains the marks. */
export function StatusLegend({ className }: { className?: string }) {
  const item = (k: Status, text: string) => (
    <span className="inline-flex items-center gap-1.5">
      <Emote e={EMOTE[k]} className="text-[12px]" />
      {text}
    </span>
  );
  return (
    <p className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400", className)}>
      {item("streak", "Dirty streak: next race penalties count at the multiplier shown. One clean race ends it.")}
      {item("warn", "Close to a kick line last stream")}
      {item("kick", "Kicked last stream")}
      {item("ban", "Banned (SR 0)")}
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
        <Emote e={EMOTE.streak} className="text-2xl" />
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-[15px] font-semibold text-zinc-100">
          Dirty streak: {streak.races === 1 ? "your last race was dirty" : `your last ${streak.races} races were dirty`}
        </h4>
        <p className="mt-0.5 text-sm text-zinc-300">
          Your next race has a penalty multiplier: every penalty in it counts {fmtMult(streak.next)}, and so do your
          kick points. If that race is dirty too, the incident that makes it dirty counts at its normal value and every
          penalty after it counts {fmtMult(streak.after)}.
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
