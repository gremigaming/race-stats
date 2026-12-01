import { driverKey } from "./league";

/**
 * Monthly clean driving prizes (GreMi, 30 Nov 2026): league/prizes.json,
 * written by scripts/prizes.py after the safety rating. Three prizes of €10:
 * highest SR, cleanest month (penalty points per race) and a clean race lottery.
 */

export interface PrizeLotteryDriver {
  name: string;
  tickets: number;
  from: number;
  to: number;
  files?: string[];
}

export interface PrizePerson {
  races: number;
  sr: number;
  srNow: number;
  points: number;
  perRace: number;
  tickets: number;
  qualified: boolean;
  srPos: number;
  cleanPos: number;
  inPot: boolean;
  /** Win chance in % in the prize 1 / prize 2 top-5 draw (0 = not in it). */
  srChance?: number;
  cleanChance?: number;
  lotteryBlock: "races" | "sr" | "tickets" | null;
  noTicket: Record<string, number>;
}

export interface PrizeDraw {
  ticket: number;
  name: string;
  skipped?: boolean;
  why?: string;
}

export interface PrizeResult {
  publishedAt: string;
  drawnAt: string;
  sr: { name: string; sr: number; races: number; chance?: number } | null;
  clean: { name: string; perRace: number; points: number; races: number; chance?: number } | null;
  lottery: { name: string; ticket: number; total: number; tickets: number; from: number; to: number; file?: string } | null;
  draws: PrizeDraw[];
  srTop: { name: string; sr: number; races: number; chance?: number }[];
  cleanTop: { name: string; perRace: number; points: number; races: number; chance?: number }[];
  pot: { total: number; drivers: PrizeLotteryDriver[] };
  vod?: string;
}

export interface PrizeMonth {
  key: string;
  label: string;
  test: boolean;
  start: string;
  end: string;
  status: "live" | "ended" | "locked";
  races: number;
  drivers: number;
  qualified: number;
  lastRace: string | null;
  sr: { name: string; sr: number; races: number }[];
  clean: { name: string; perRace: number; points: number; races: number }[];
  lottery: { total: number; drivers: PrizeLotteryDriver[] };
  /** Prize 1 and 2 are weighted draws among the top 5 (GreMi, 30 Nov 2026). cleanDraw has one reserve (no chance). */
  srDraw?: { name: string; sr: number; races: number; weight: number; chance: number }[];
  cleanDraw?: { name: string; perRace: number; points: number; races: number; weight: number; chance?: number }[];
  leaders: { sr: string | null; clean: string | null };
  checks: { beingJudged: string[]; unjudged: string[]; noRecording?: string[] };
  people?: Record<string, PrizePerson>;
  result?: PrizeResult;
}

export interface PrizeData {
  generated: string;
  /** The month shown first: the month that just ended until its prizes are drawn and published, then the running one. */
  current?: string;
  rules: { start: string; amount: number; minRaces: number; lotteryMinSr: number; testMonths: string[]; exclude?: string[]; drawTop?: number };
  months: PrizeMonth[];
}

/** The person entry for a driver key (lower case display name). */
export function personOf(month: PrizeMonth | undefined, key: string): [string, PrizePerson] | null {
  if (!month?.people) return null;
  for (const [name, p] of Object.entries(month.people)) {
    if (driverKey(name) === key) return [name, p];
  }
  return null;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

/** "3 days left", "12 hours left", "ended". */
export function timeLeft(endIso: string, now = Date.now()): string {
  const ms = new Date(endIso).getTime() - now;
  if (ms <= 0) return "ended";
  const h = Math.floor(ms / 3_600_000);
  if (h < 48) return h <= 1 ? "less than 2 hours left" : `${h} hours left`;
  return `${Math.floor(h / 24)} days left`;
}

/**
 * The month the site shows first: the month that just ended stays current until its three prizes are drawn and
 * published, then the running month takes over (GreMi, 1 Dec 2026).
 */
export function currentMonth(data: PrizeData | null): PrizeMonth | undefined {
  if (!data) return undefined;
  const set = data.current ? data.months.find((m) => m.key === data.current) : undefined;
  if (set) return set;
  const prev = data.months[1];
  if (prev?.status === "ended") return prev;
  return data.months.find((m) => m.status === "live") ?? data.months[0];
}

export const fmtPerRace = (n: number) => n.toFixed(2);

export const fmtChance = (n: number) => `${n.toFixed(n >= 10 ? 0 : 1)}%`;
