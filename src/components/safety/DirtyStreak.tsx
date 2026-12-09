import type { DirtyStreak, SafetyDriver, SrSettings } from "../../league/safety";
import { cn } from "../../utils/cn";

/**
 * Dirty multiplier highlight (GreMi, 9 Dec 2026; "dirty streak" is called the dirty multiplier on the site from now
 * on): drivers whose last race was dirty get a mark in the SR ranking and a message on their own SR page with the
 * multiplier their next race's penalties start at.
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

const lastDirty = (races: number) => (races === 1 ? "your last race was dirty" : `your last ${races} races were dirty`);

export function streakTitle(s: DirtyStreak) {
  return `Dirty multiplier ${fmtMult(s.next)} on the next race: ${lastDirty(s.races)}.`;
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
  warn: "Close to the kick threshold in the latest stream",
  kick: "Breached the kick threshold in the latest stream",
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
      {item("streak", "Dirty multiplier: next race penalties count at the multiplier shown. One clean race resets it.")}
      {item("warn", "Close to the kick threshold last stream")}
      {item("kick", "Kicked last stream")}
      {item("ban", "Banned (SR 0)")}
    </p>
  );
}

const BANNER: Record<Status | "hot", { box: string; tile: string; big: string }> = {
  streak: { box: "from-orange-500/[0.16] to-orange-500/[0.04] ring-orange-400/30", tile: "bg-orange-500/20", big: "text-orange-300" },
  hot: { box: "from-red-500/[0.16] to-red-500/[0.04] ring-red-400/35", tile: "bg-red-500/20", big: "text-red-300" },
  warn: { box: "from-yellow-500/[0.14] to-yellow-500/[0.03] ring-yellow-400/30", tile: "bg-yellow-500/20", big: "text-yellow-300" },
  kick: { box: "from-red-500/[0.18] to-red-500/[0.04] ring-red-400/40", tile: "bg-red-500/20", big: "text-red-300" },
  ban: { box: "from-red-900/40 to-red-950/20 ring-red-500/50", tile: "bg-red-900/40", big: "text-red-400" },
};

function Banner({
  kind,
  title,
  body,
  note,
  big,
  label,
}: {
  kind: Status | "hot";
  title: string;
  body: string;
  note?: string;
  big: string;
  label: string;
}) {
  const t = BANNER[kind];
  return (
    <section className={cn("flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-r p-4 ring-1 ring-inset sm:flex-nowrap sm:p-5", t.box)}>
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", t.tile)}>
        <Emote e={EMOTE[kind === "hot" ? "streak" : kind]} className="text-2xl" />
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-[15px] font-semibold text-zinc-100">{title}</h4>
        <p className="mt-0.5 text-sm text-zinc-300">{body}</p>
        {note && <p className="mt-1 text-xs text-zinc-500">{note}</p>}
      </div>
      <div className="ml-auto text-right">
        <div className={cn("font-mono text-4xl font-bold leading-none tabular-nums", t.big)}>{big}</div>
        <div className="mt-1 text-[11px] uppercase tracking-wider text-zinc-500">{label}</div>
      </div>
    </section>
  );
}

const pts = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const line = (v: number) => String(+v.toFixed(1));
const day = (iso?: string) =>
  iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "the last stream";

/** Messages on a driver's own SR page (GreMi, 9 Dec 2026): ⛔ banned, ❌ kicked or ⚠️ warning, and 💥 dirty multiplier. */
export function StatusBanners({
  driver,
  streak,
  settings,
  lastStreamDate,
}: {
  driver: SafetyDriver;
  streak: DirtyStreak | null;
  settings: SrSettings;
  lastStreamDate?: string;
}) {
  const k = driver.kickLast;
  const overRace = k ? k.race >= settings.kick_race - 1e-9 : false;
  // Warning: race (15+ in one race) or stream total (30+ in the stream, GreMi); show the one closest to its kick line
  const warnRace = k ? k.race >= 15 - 1e-9 && (k.stream < 30 - 1e-9 || k.race / settings.kick_race >= k.stream / settings.kick_stream) : false;
  const dirty = `${settings.dirty_big} big, ${settings.dirty_medium} medium or ${settings.dirty_small} small incident${settings.dirty_small === 1 ? "" : "s"}`;
  return (
    <>
      {driver.banned ? (
        <Banner
          kind="ban"
          title="Banned: your SR is 0"
          body="Your safety rating dropped to 0, so you're no longer welcome in the lobby."
          note="Think this is wrong? Talk to the staff on Discord."
          big="0.0"
          label="SR"
        />
      ) : driver.kickStatus === "kick" && k ? (
        <Banner
          kind="kick"
          title="Kicked last stream"
          body={
            overRace
              ? `On ${day(lastStreamDate)} you lost ${pts(k.race)} SR in one race, breaching the kick threshold of ${line(settings.kick_race)} SR loss in one race, so you sat out the rest of that stream.`
              : `In the ${day(lastStreamDate)} stream you lost ${pts(k.stream)} SR in total, breaching the kick threshold of ${line(settings.kick_stream)} SR loss in one stream, so you sat out the rest of that stream.`
          }
          note="Staff check every kick. If you think a penalty was wrong, open the incident under Streams and press Protest."
          big={pts(overRace ? k.race : k.stream)}
          label={overRace ? `race kick threshold ${line(settings.kick_race)}` : `stream kick threshold ${line(settings.kick_stream)}`}
        />
      ) : driver.kickStatus === "warn" && k ? (
        <Banner
          kind="warn"
          title="Warning: close to a kick"
          body={
            warnRace
              ? `On ${day(lastStreamDate)} you lost ${pts(k.race)} SR in one race. The kick threshold is ${line(settings.kick_race)} SR loss in one race or ${line(settings.kick_stream)} in one stream.`
              : `In the ${day(lastStreamDate)} stream you lost ${pts(k.stream)} SR in total. The kick threshold is ${line(settings.kick_stream)} SR loss in one stream (or ${line(settings.kick_race)} in one race).`
          }
          note="Every stream starts again at 0."
          big={pts(warnRace ? k.race : k.stream)}
          label={warnRace ? `race kick threshold ${line(settings.kick_race)}` : `stream kick threshold ${line(settings.kick_stream)}`}
        />
      ) : null}
      {streak && !driver.banned && (
        <Banner
          kind={streak.races >= 2 ? "hot" : "streak"}
          title={`Dirty multiplier ${fmtMult(streak.next)} on your next race`}
          body={`${lastDirty(streak.races).replace(/^y/, "Y")}, so every penalty in your next race counts ${fmtMult(streak.next)}. If that race is dirty too, every penalty after the incident that makes it dirty counts ${fmtMult(streak.after)}.`}
          note={`One clean race resets it to x1. A race is dirty with ${dirty}.`}
          big={fmtMult(streak.next)}
          label="next race"
        />
      )}
    </>
  );
}
