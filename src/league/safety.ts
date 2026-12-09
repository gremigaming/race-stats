import { driverKey } from "./league";

/**
 * GreMi Gang safety rating (SR). The numbers are worked out at build time by
 * scripts/safety_rating.py and published as league/safety.json; this file
 * only describes that data and the rank letters.
 */

export type SafetyCategory =
  | "contact"
  | "penalty"
  | "retirement"
  | "finish"
  | "clean"
  | "quali"
  | "overtakes"
  | "close"
  | "stream"
  | "staff";

/** The staff page; the flag on an incident opens its protest page. */
export const STAFF_URL = "https://104-154-182-45.sslip.io";

export interface SafetyItem {
  pts: number;
  text: string;
  lap: number | null;
  cat: SafetyCategory;
  id?: string;
  /** Set when staff changed or added this item: their reason. */
  staff?: string;
  /** The points before staff changed them. */
  orig?: number;
  /** Overhead replay of this contact: league/replays/<id>.json (scripts/telemetry/incident_replays.py). */
  replay?: string;
  /** Race viewer link at this contact (?inc= on the recording's clock). */
  watch?: string;
  /** Contacts: which incident this is. id = the incident's one fixed id (1128-SIL2-05), sid = its race's session uid. */
  inc?: { t: number; pair?: number[]; id?: string; sid?: string };
  /** Contacts: the call's incident type ("Rear-end", "Moved across alongside", ...). */
  type?: string;
  /** Contacts: the weather of the race ("Clear", "Storm", ...). */
  weather?: string;
}

export interface SafetySession {
  file: string;
  race: boolean;
  /** Index into SafetyData.streams. */
  stream: number;
  /** How much this session counts now: 20% less for every 10 races you drove since (0 after 47). */
  weight: number;
  total: number;
  /** SR v2.2: half of this session's incident points, taken straight off the SR (fades like the race). */
  sting?: number;
  /** SR v2.2: what this session counts for. A race's bonus/incident/other include its qualifying (withQuali). */
  net?: number;
  bonus?: number;
  /** Bonus that counts (max 4 per race). */
  bonusCounted?: number;
  /** Incident penalty points (contacts, staff incident calls): half lowers the race, half is the sting. */
  incident?: number;
  /** Track limits, pit exit, retirements: count in full in the race. */
  other?: number;
  /** SR v2.5: penalty points this race counts for (with the SR-level and dirty-streak multipliers). */
  penalty?: number;
  /** SR v2.5: penalty points before the multipliers (race and its qualifying). */
  penaltyBase?: number;
  /** SR v2.5: penalty multiplier from your SR before the race (1.0 below 60 ... 2.0 at 100). */
  posMult?: number;
  /** SR v2.5: highest dirty-streak multiplier used in this race (1 = none). */
  streakMult?: number;
  /** SR v2.5: dirty race (1 big, 2 medium or 3 small incidents): no bonus. */
  dirty?: boolean;
  /** SR v2.5: share of the bonus cut at your SR (10% per 10 SR above 50). */
  bonusCut?: number;
  /** SR v2.5: gravity booked on this race (it ages out with it). */
  gravity?: number;
  /** SR v2.5: gravity from league races skipped after this one, booked on it (shown in the stream it happened). */
  gravityLater?: number;
  /** SR v2.5: net score with this race's gravity taken off (what the race card shows). */
  netGrav?: number;
  /** SR v2.5: how every penalty of this race (and its qualifying) was worked out, in order. */
  calc?: SafetyCalc[];
  /** Repeat habit: highest habit multiplier still counting in this race. */
  habitMult?: number;
  /** Habit extras of this race that went back later, when the habit was fixed (they no longer count). */
  habitBack?: number;
  /** Habit fixed in this race: +bonus once, and that habit's extras in your counted races went back. */
  habitFixed?: { tip: string; bonus: number; refund?: number }[];
  /** Qualifying: its points join the next race. */
  carry?: boolean;
  withQuali?: boolean;
  items: SafetyItem[];
}

/** SR v2.5: one penalty's build-up: base points x SR-tier multiplier x dirty-streak multiplier. */
export interface SafetyCalc {
  text: string;
  lap: number | null;
  cat: SafetyCategory;
  /** From the qualifying that joined this race. */
  quali: boolean;
  base: number;
  pos: number;
  streak: number;
  cost: number;
  /** Your SR right before this incident (sets its SR tier: SR before the race minus what the race already cost). */
  sr?: number;
  /** small / medium / big for contacts, null for track limits, pit exit, retirements. */
  cls: string | null;
  /** This incident made the race dirty. */
  trigger: boolean;
  /** Repeat habit: x1.25 / x1.5 because a driving tip on your page warned about it (cost includes it). */
  habit?: number;
  habitTip?: string;
  /** Races with this habit in your last habit_races (this one included). */
  habitRaces?: number;
  /** The habit was fixed later: the habit extra went back (see the session's habitBack). */
  habitRefunded?: boolean;
}

/** SR v2.5: a stream's SR change, split so the parts add up exactly (after = before + all the rest). */
export interface StreamParts {
  before: number;
  after: number;
  bonus: number;
  penalty: number;
  /** bonus - penalty of the races joined */
  races: number;
  gravJoined: number;
  gravSkipped: number;
  /** habit-fixed bonus of the races joined (part of races) */
  fixed?: number;
  /** habit fixed in this stream: the habit extras of your counted races that went back (its bonus is in races) */
  habit?: number;
  /** older races moving back in the window (and dropping out of it) */
  window: number;
  /** cut off by the 0..100 limits */
  limit: number;
  joined: number;
  skipped: number;
}

export interface SafetyDriver {
  name: string;
  sr: number;
  /** Change over the last stream. */
  change: number;
  races: number;
  provisional: boolean;
  banned: boolean;
  /** avg: average points per race the SR came from; streamAvg: points per race in that stream. */
  history: {
    stream: number;
    date: string;
    sr: number;
    raced: boolean;
    avg?: number;
    streamAvg?: number | null;
    /** SR v2.2: 50 + 25 x average, at most 100. */
    base?: number;
    /** SR v2.2: all your stings together after this stream (each fading as you race on). */
    sting?: number;
    /** SR v2.2: taken off for streams skipped (above 50 only). */
    drift?: number;
    /** SR v2.5: net score of this stream's races (bonus minus penalties). */
    net?: number;
    /** SR v2.5: gravity taken during this stream (joined and skipped races). */
    gravity?: number;
    /** SR v2.5: the exact split of this stream's SR change. */
    parts?: StreamParts;
  }[];
  sessions: SafetySession[];
  flags: string[];
  /** SR v2.5 dirty streak right now (GreMi, 9 Dec 2026): dirty races in a row, the multiplier the next race's
   *  penalties and kick points start at, and the one after that race turns dirty too. Missing = no streak. */
  streak?: DirtyStreak;
  /** Latest stream (GreMi, 9 Dec 2026): "kick" = over a kick line, "warn" = 15+ in one race or 30+ in the stream (chat warning). */
  kickStatus?: "warn" | "kick";
  /** Kick points of the latest stream (most in one race, whole stream), only with a kickStatus. */
  kickLast?: { race: number; stream: number };
}

export interface DirtyStreak {
  races: number;
  next: number;
  after: number;
}

/** SR v2.5: how item points (stored on the v2.2 scale, which staff edit) are shown. */
export interface SafetyScale {
  bonus: number;
  other: number;
  /** v2.2 contact points -> v2.5 points */
  contact: Record<string, number>;
  contactElse: number;
  /** SR settings: x per bonus type (finish, clean, close, overtakes, quali, stream) */
  bonusCat?: Record<string, number>;
  /** SR settings: other penalty types with their own factor (retirement); the rest use `other` */
  otherCat?: Record<string, number>;
  /** SR settings contact_sev1..10 (GreMi, 29 Nov 2026): a contact you are to blame for costs the points of its own severity */
  sevPts?: Record<string, number>;
}

/** The SR v2.5 numbers a build used (races/sr-settings.json, edited on the staff page). */
export interface SrSettings {
  contact_small: number;
  contact_medium: number;
  contact_big: number;
  contact_huge: number;
  contact_r9: number;
  /** points per severity 1-10 instead of the 4 classes (contact_sev1 .. contact_sev10) */
  contact_by_sev?: boolean;
  contact_sev1?: number;
  contact_sev2?: number;
  contact_sev3?: number;
  contact_sev4?: number;
  contact_sev5?: number;
  contact_sev6?: number;
  contact_sev7?: number;
  contact_sev8?: number;
  contact_sev9?: number;
  contact_sev10?: number;
  contact_other: number;
  penalty_track: number;
  penalty_dnf: number;
  bonus_scale: number;
  bonus_finish: number;
  bonus_clean: number;
  bonus_close: number;
  bonus_overtakes: number;
  bonus_quali: number;
  bonus_stream: number;
  bonus_cut: number;
  no_bonus_dirty: boolean;
  dirty_big: number;
  dirty_medium: number;
  dirty_small: number;
  streak_first: number;
  streak_step: number;
  streak_max: number;
  tier_60: number;
  tier_70: number;
  tier_80: number;
  tier_90: number;
  tier_100: number;
  gravity_joined: number;
  gravity_skipped: number;
  window_step: number;
  window_weights: number[];
  kick_race: number;
  kick_stream: number;
  /** Repeat habit (GreMi, 1 Dec 2026): an incident a top-3 driving tip warned about costs extra. */
  habit_on?: boolean;
  habit_past?: boolean;
  habit_hours?: number;
  habit_races?: number;
  habit_step1?: number;
  habit_x1?: number;
  habit_step2?: number;
  habit_x2?: number;
  habit_fixed_races?: number;
  habit_fixed_streams?: number;
  habit_fixed_bonus?: number;
}

/** SR v2.5 as GreMi picked it (same as scripts/sr_settings.py DEFAULTS), for data from before the settings. */
export const SR_SETTINGS_DEFAULT: SrSettings = {
  contact_small: 0.75, contact_medium: 2.25, contact_big: 4.5, contact_huge: 7.5, contact_r9: 15, contact_other: 0.5,
  penalty_track: 1.5, penalty_dnf: 1.5,
  bonus_scale: 2, bonus_finish: 1, bonus_clean: 1, bonus_close: 1, bonus_overtakes: 1, bonus_quali: 1, bonus_stream: 1,
  bonus_cut: 0.1, no_bonus_dirty: true,
  dirty_big: 1, dirty_medium: 2, dirty_small: 3, streak_first: 1.5, streak_step: 0.5, streak_max: 0,
  tier_60: 1.2, tier_70: 1.4, tier_80: 1.6, tier_90: 1.8, tier_100: 2,
  gravity_joined: 0.04, gravity_skipped: 0.02,
  window_step: 6, window_weights: [1, 0.8, 0.6, 0.4, 0.2],
  kick_race: 30, kick_stream: 60,
  habit_on: false, habit_past: false, habit_hours: 24, habit_races: 40, habit_step1: 3, habit_x1: 1.25, habit_step2: 6, habit_x2: 1.5,
  habit_fixed_races: 10, habit_fixed_streams: 2, habit_fixed_bonus: 2,
};

export const srSettings = (data?: SafetyData | null): SrSettings => ({ ...SR_SETTINGS_DEFAULT, ...(data?.settings ?? {}) });

/** The streak multiplier after `level` dirty races in a row (same steps as scripts/sr_v24.py). */
export function streakMult(s: SrSettings, level: number): number {
  if (level <= 0) return 1;
  const v = s.streak_first + s.streak_step * (level - 1);
  return s.streak_max > 0 ? Math.min(v, s.streak_max) : v;
}

/** A driver's dirty streak now: from the build (safety_rating.py) or, for older data, the last races in a row
 *  that were dirty. Null when the last race was clean. */
export function dirtyStreak(d: SafetyDriver, data?: SafetyData | null): DirtyStreak | null {
  if (data?.rules !== "v2.5") return null;
  if (d.streak) return d.streak.races > 0 ? d.streak : null;
  if (d.banned) return null;
  let races = 0;
  const raced = d.sessions.filter((x) => x.race && x.dirty !== undefined);
  for (let i = raced.length - 1; i >= 0 && raced[i].dirty; i--) races++;
  if (!races) return null;
  const s = srSettings(data);
  return { races, next: streakMult(s, races), after: streakMult(s, races + 1) };
}

/** How many of your own races the SR window covers. */
export const srWindowRaces = (s: SrSettings) => s.window_step * s.window_weights.length;

/** Round for rule texts: 0.75, 1.5, 4 */
export const srNum = (v: number) => String(+v.toFixed(2));
export const srPct = (v: number) => `${+(v * 100).toFixed(1)}%`;

export interface SafetyData {
  generated: string;
  streams: { date: string; files: string[] }[];
  drivers: SafetyDriver[];
  rules?: string;
  scale?: SafetyScale;
  settings?: Partial<SrSettings>;
}

/** Points of a contact you are to blame for by its own severity (scripts/sr_v24.py sev_points), or null. */
export function sevFaultPts(text: string | undefined, sc: SafetyScale): number | null {
  if (!sc.sevPts || !text) return null;
  const m = /severity (\d+)\/10, to blame \(([^)]*)\)/.exec(text);
  if (!m || m[2] === "staff call" || m[2] === "R9") return null;
  const v = sc.sevPts[m[1]];
  if (v == null) return null;
  return v * (m[2].includes("shared") ? 0.5 : 1);
}

/** One item's points on the v2.5 scale (same as scripts/sr_v24.py v25_pts). `text` = the item's text (its severity). */
export function scaledPts(pts: number, cat: string, sc: SafetyScale, text?: string): number {
  if (pts > 0) return pts * sc.bonus * (sc.bonusCat?.[cat] ?? 1);
  if (pts === 0) return 0;
  if (cat === "contact") {
    const sp = sevFaultPts(text, sc);
    if (sp != null) return -sp;
  }
  if (cat === "contact" || cat === "staff") {
    const one = sc.contact[String(-pts)];
    if (one != null) return -one;
    const two = sc.contact[String(-pts * 2)];
    if (two != null) return -two / 2;
    return pts * sc.contactElse;
  }
  return pts * (sc.otherCat?.[cat] ?? sc.other);
}

/** A contact's points class by severity 1-10 (scripts/sr_settings.py: 1-3 small, 4-5 medium, 6-7 big, 8-10 huge). */
export type SevClass = "small" | "medium" | "big" | "huge";
export const sevClass = (sev: number): SevClass =>
  sev <= 3 ? "small" : sev <= 5 ? "medium" : sev <= 7 ? "big" : "huge";
export const SEV_CLASS_META: Record<SevClass, { label: string; range: string; cls: string }> = {
  small: { label: "Small", range: "1-3", cls: "bg-zinc-500/15 text-zinc-300" },
  medium: { label: "Medium", range: "4-5", cls: "bg-amber-500/15 text-amber-300" },
  big: { label: "Big", range: "6-7", cls: "bg-orange-500/15 text-orange-300" },
  huge: { label: "Huge", range: "8-10", cls: "bg-red-500/15 text-red-300" },
};
/** What a contact of this severity costs the driver to blame, from the live SR settings (shared blame: half). */
export const sevPoints = (sev: number, s: SrSettings) => {
  const own = s.contact_by_sev ? s[`contact_sev${Math.max(1, Math.min(10, Math.round(sev)))}` as keyof SrSettings] : undefined;
  return typeof own === "number" ? own : s[`contact_${sevClass(sev)}` as const];
};
/** "severity 4/10" in an item text, or null. */
export const sevOfText = (text: string): number | null => {
  const m = /severity (\d+)\/10/.exec(text);
  return m ? Number(m[1]) : null;
};

/**
 * Item texts name the points on the v2.2 scale the build and staff page work in
 * ("severity 2/10, to blame (rear-end) 1"). Swap those numbers for the live points so the text
 * always matches the points shown next to it.
 */
export function scaleContactText(text: string, sc?: SafetyScale | null): string {
  if (!sc) return text;
  const sp = sevFaultPts(text, sc);
  return text.replace(/\b(to blame(?: \([^)]*\))?|shared blame) (\d+(?:\.\d+)?)(?=$|[;,.)\s])/g, (all, what: string, n: string) => {
    const v = Number(n);
    if (!Number.isFinite(v) || v === 0) return all;
    return `${what} ${srNum(sp ?? -scaledPts(-v, "contact", sc))}`;
  });
}

/** Shows every item on the v2.5 scale when the data carries one (SR v2.5 live). */
export function applySafetyScale(data: SafetyData): SafetyData {
  const sc = data.scale;
  if (!sc) return data;
  for (const d of data.drivers)
    for (const s of d.sessions) {
      for (const c of s.calc ?? []) if (c.cat === "contact" || c.cat === "staff") c.text = scaleContactText(c.text, sc);
      for (const it of s.items) {
        const raw = it.text;
        if (it.cat === "contact" || it.cat === "staff") it.text = scaleContactText(it.text, sc);
        if (it.orig != null) it.orig = scaledPts(it.orig, it.cat, sc);
        it.pts = scaledPts(it.pts, it.cat, sc, it.staff ? undefined : raw);
        if (it.pts > 0)   // the bonus texts name their v2.2 values
          it.text = it.text
            .replace("(+0.3 each)", `(+${+(0.3 * sc.bonus * (sc.bonusCat?.clean ?? 1)).toFixed(2)} each)`)
            .replace(", perfect race +1", `, perfect race +${+(sc.bonus * (sc.bonusCat?.clean ?? 1)).toFixed(2)}`)
            .replace("(+0.5 per 3)", `(+${+(0.5 * sc.bonus * (sc.bonusCat?.overtakes ?? 1)).toFixed(2)} per 3)`);
      }
      s.total = s.items.reduce((n, it) => n + it.pts, 0);
    }
  return data;
}

export const SR_START = 50;

export interface SrRank {
  rank: string;
  min: number;
  label: string;
  /** Text colour, its light shade, and the rgb triple for the tile tint. */
  color: string;
  light: string;
  rgb: string;
}

export const SR_RANKS: SrRank[] = [
  { rank: "S+", min: 100, label: "100", color: "#fcd34d", light: "#fef3c7", rgb: "252,211,77" },
  { rank: "S", min: 90, label: "90+", color: "#c084fc", light: "#f3e8ff", rgb: "192,132,252" },
  { rank: "A", min: 70, label: "70+", color: "#4ade80", light: "#dcfce7", rgb: "74,222,128" },
  { rank: "B", min: 50, label: "50+", color: "#facc15", light: "#fef9c3", rgb: "250,204,21" },
  { rank: "C", min: 40, label: "40+", color: "#fbbf24", light: "#fef3c7", rgb: "245,158,11" },
  { rank: "D", min: 30, label: "30+", color: "#fb923c", light: "#ffedd5", rgb: "251,146,60" },
  { rank: "E", min: 20, label: "20+", color: "#f87171", light: "#fee2e2", rgb: "248,113,113" },
  { rank: "F", min: -Infinity, label: "<20", color: "#dc2626", light: "#fca5a5", rgb: "220,38,38" },
];

export function rankOf(sr: number): SrRank {
  return SR_RANKS.find((r) => sr >= r.min) ?? SR_RANKS[SR_RANKS.length - 1];
}

/** A race you finished without losing a single point. */
export const isCleanRace = (s: SafetySession) =>
  s.race && s.items.some((i) => i.cat === "finish") && !s.items.some((i) => i.pts < 0);

export function safetyByKey(data: SafetyData | null): Map<string, SafetyDriver> {
  return new Map((data?.drivers ?? []).map((d) => [driverKey(d.name), d]));
}

export const signedHalf = (n: number) =>
  `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(1)}`;

export const SAFETY_CATEGORIES: { cat: SafetyCategory; label: string }[] = [
  { cat: "contact", label: "Contacts" },
  { cat: "penalty", label: "Penalties" },
  { cat: "retirement", label: "Retirements" },
  { cat: "finish", label: "Finishing" },
  { cat: "clean", label: "Clean laps" },
  { cat: "quali", label: "Clean qualifying" },
  { cat: "overtakes", label: "Clean overtakes" },
  { cat: "close", label: "Close racing" },
  { cat: "stream", label: "Showing up" },
  { cat: "staff", label: "Staff decisions" },
];
