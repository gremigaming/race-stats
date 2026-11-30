/**
 * Driving tips on the personal SR page (GreMi approved the list and mockup on 30 Nov 2026).
 *
 * Worked out in the browser from data the site already loads: the SR items of every driver
 * (safety.json: own-fault contacts with their call type, lap, corner, weather and watch link,
 * penalties, retirements, bonuses), the Performance Rating tells (performance.json: brake points,
 * steering corrections, off-tracks, lap-1 places, track limits) and the race lengths.
 *
 * Rules: the same races the SR counts (session weight > 0); only contacts the driver was charged
 * for (to blame or shared), light taps (severity 0-1) left out; an incident tip shows when the
 * driver does it at least RATE_X times as often as the league per race and reaches its minimum
 * count. Ordered by the SR points those incidents cost; read only, nothing here changes the SR.
 */
import { driverKey } from "./league";
import { isCleanRace, type SafetyData, type SafetyDriver, type SafetyItem, type SafetySession } from "./safety";
import type { PerfData, PerfDriver } from "./performance";

export const MIN_RACES = 5;
const RATE_X = 1.5;
const RECENT_RACES = 10;

export type TipGroup = "braking" | "room" | "overtaking" | "lap1" | "control" | "racecraft";

export interface TipEvent {
  file: string;
  track: string;
  lap: number | null;
  where: string;
  vs: string[];
  type: string;
  sev: number | null;
  /** SR points this incident cost, as counted now (points x race weight). */
  cost: number;
  stream: number;
  /** Index of the race in the driver's counted races, oldest first. */
  race: number;
  item: SafetyItem;
}

export interface Tip {
  id: string;
  group: TipGroup;
  title: string;
  why: string;
  fix: string[];
  /** SR points lost to it (counted). */
  cost: number;
  count: number;
  /** League average for the same number of races (incident tips only). */
  league: number | null;
  facts: { label: string; value: string }[];
  chips: string[];
  events: TipEvent[];
  /** Per stream (last 10 the driver raced, oldest first): how many times it happened. */
  spark: number[];
  /** Triggered over the whole window, but at most half the rate in the last 10 races. */
  better: boolean;
  /** "Less aggressive": always first when on. */
  top?: boolean;
}

export interface GoodNote {
  id: string;
  title: string;
  text: string;
  kind: "keep" | "better";
}

export interface DriverTips {
  races: number;
  tips: Tip[];
  good: GoodNote[];
  enough: boolean;
}

// ---------------------------------------------------------------- incident tags

interface Fault {
  ev: TipEvent;
  tags: Set<string>;
  closing: number | null;
  wet: boolean;
}

const RULE = /to blame \((R\d+|V\d+)\)/;

function sevOf(text: string): number | null {
  const m = /severity (\d+)\/10/.exec(text);
  return m ? Number(m[1]) : null;
}

/** "Turn 3, with Bob, Ann: severity ..." -> where, other drivers. */
function splitItem(text: string) {
  const m = /^(.*?), with (.*?): /.exec(text);
  if (!m) return { where: "", vs: [] as string[] };
  return { where: m[1], vs: m[2].split(/, (?=\S)/).filter(Boolean) };
}

export function trackOf(file: string) {
  const base = (file.split("/").pop() ?? file).replace(/_Just_in_case/, "").replace(/_\d{4}_\d{2}_\d{2}_.*$/, "");
  return base.replace(/^(One_Shot_)?Qualifying_|^Race_/, "").replace(/_/g, " ");
}

function tagsOf(type: string, text: string, lap: number | null): Set<string> {
  const t = `${type} | ${text}`.toLowerCase();
  const rule = RULE.exec(text)?.[1] ?? "";
  const tags = new Set<string>();
  const has = (re: RegExp) => re.test(t);

  const rear =
    rule === "R3" || rule === "R10" || (rule === "V16" && /% later/.test(t)) ||
    has(/rear-end|rear end|ran into the (back|rear)|into the car ahead|hit the car ahead|tap from behind|tapped the car ahead|braked too (late|softly)|late braking into|bump from behind|clipped the car ahead|rear-ended|into a slow car|hit a slow car|too fast into|closed into the car ahead/);
  const straight = has(/straight|slipstream|\btow\b/);
  const side =
    rule === "R2" || rule === "R8" || rule === "V17" ||
    has(/moved .{0,24}(across|toward|towards|into a car|into cars)|squeez|left no room|turned in (on|a little early on|too early)|cut across|cut off|pushed (a|the) car.{0,20}(off|wide)|pushed a car|drifted|wheelbang|ran wide (on the exit )?into|neither left room|both (drove|moving|squeezed)|three wide|into cars|slid off his line into|cut across/);
  const braking = has(/under braking|braking|braked/);
  const exit = has(/exit/);
  const notAlong = has(/not alongside|barely alongside|without being alongside|not far enough alongside|never far enough|dive not alongside/);
  const dive = has(/divebomb|lunge|\bdive\b|never braked/);

  if (rear) tags.add("rear");
  if (rear && !straight) tags.add("rearBrake");
  if (rear && straight) tags.add("towRear");
  if (lap === 1 && (rear || braking)) tags.add("lap1Brake");
  if (has(/brake[- ]?check|braked far earlier|braked too early in front|braked for no reason|brake-and-release|slowing ahead/)) tags.add("brakeCheck");
  if (has(/slow car|sliding car|spinning car/)) tags.add("slow");
  if (side) tags.add("side");
  if (side && straight) tags.add("sideStraight");
  if (side && !exit && has(/apex|turned in|turn-in|turn in|cut across|hairpin|corner|esses/)) tags.add("sideCorner");
  if (exit && (side || has(/pushed|ran wide/))) tags.add("exit");
  if (side && braking) tags.add("sideBraking");
  if (has(/block|defensive|defending|swept|late move/)) tags.add("defend");
  if (has(/cut off a car still|before clear|moved back to the racing line/)) tags.add("cutBack");
  if (notAlong) tags.add("notAlong");
  if (dive) tags.add("dive");
  if (has(/backed out|back out|stayed on the outside without/)) tags.add("backOut");
  if (notAlong || dive || has(/backed out|outbraking/)) tags.add("attack");
  if (lap === 1) tags.add("lap1");
  if (lap === 1 && side) tags.add("lap1Side");
  if (rule === "R4" || has(/lost control|lost the car|slid (into|across|off)|sliding into|rejoined sliding|own mistake/)) tags.add("control");
  if (rule === "R5" || has(/rejoin|came back onto the track/)) tags.add("rejoin");
  if (rule === "R9" || has(/retaliat/)) tags.add("retaliation");
  return tags;
}

/** The driver's counted races (oldest first) and their own-fault incidents. */
function collect(d: SafetyDriver) {
  const races: SafetySession[] = [];
  const faults: Fault[] = [];
  const contacts: { vs: string[]; fault: boolean; race: number }[] = [];
  const penalties: { item: SafetyItem; cost: number; race: number }[] = [];
  const retirements: { item: SafetyItem; cost: number }[] = [];
  let overtakes = 0;
  let closeRaces = 0;
  // a race's qualifying joins it: its items count with the race that follows
  let pendingQuali: SafetySession[] = [];
  for (const s of d.sessions) {
    if (!s.race) {
      pendingQuali.push(s);
      continue;
    }
    const group = [...pendingQuali, s];
    pendingQuali = [];
    if (!(s.weight > 0)) continue;
    const ri = races.length;
    races.push(s);
    let close = false;
    for (const q of group)
      for (const it of q.items) {
        const cost = Math.max(0, -it.pts) * (q.weight || s.weight);
        if (it.cat === "contact" || it.cat === "staff") {
          const { where, vs } = splitItem(it.text);
          const fault = it.pts < 0;
          if (vs.length) contacts.push({ vs, fault, race: ri });
          if (!fault) continue;
          const sev = sevOf(it.text);
          if (sev != null && sev <= 1) continue;
          const type = it.type ?? "";
          const lap = it.lap ?? null;
          const closingM = /closing at (\d+) km\/h/.exec(it.text);
          faults.push({
            ev: { file: q.file, track: trackOf(q.file), lap, where, vs, type, sev, cost, stream: q.stream, race: ri, item: it },
            tags: tagsOf(type, it.text, lap),
            closing: closingM ? Number(closingM[1]) : null,
            wet: /rain|storm|wet/i.test(it.weather ?? ""),
          });
        } else if (it.cat === "penalty") penalties.push({ item: it, cost, race: ri });
        else if (it.cat === "retirement") retirements.push({ item: it, cost });
        else if (it.cat === "overtakes") overtakes += Number(/(\d+) clean overtakes/.exec(it.text)?.[1] ?? 0);
        else if (it.cat === "close") close = true;
      }
    if (close) closeRaces++;
  }
  return { races, faults, contacts, penalties, retirements, overtakes, closeRaces };
}

type Collected = ReturnType<typeof collect>;

const TAGS = [
  "rear", "rearBrake", "towRear", "lap1Brake", "brakeCheck", "slow", "side", "sideStraight", "sideCorner", "exit",
  "sideBraking", "defend", "cutBack", "notAlong", "dive", "backOut", "attack", "lap1", "lap1Side", "control",
  "rejoin", "retaliation", "wet", "all",
] as const;

export interface LeagueRates {
  /** Per tag: own-fault incidents per counted race, over every driver with enough races. */
  rate: Record<string, number>;
  /** Median own-fault incidents per race. */
  medianAll: number;
}

const countTag = (c: Collected, tag: string) =>
  tag === "all" ? c.faults.length : tag === "wet" ? c.faults.filter((f) => f.wet).length : c.faults.filter((f) => f.tags.has(tag)).length;

export function leagueRates(data: SafetyData): LeagueRates {
  const sum: Record<string, number> = {};
  let races = 0;
  const per: number[] = [];
  for (const d of data.drivers) {
    const c = collect(d);
    if (c.races.length < MIN_RACES) continue;
    races += c.races.length;
    for (const t of TAGS) sum[t] = (sum[t] ?? 0) + countTag(c, t);
    per.push(c.faults.length / c.races.length);
  }
  per.sort((a, b) => a - b);
  const rate: Record<string, number> = {};
  for (const t of TAGS) rate[t] = races ? (sum[t] ?? 0) / races : 0;
  return { rate, medianAll: per.length ? per[Math.floor(per.length / 2)] : 0 };
}

// ---------------------------------------------------------------- tip catalogue

interface TipDef {
  id: string;
  group: TipGroup;
  title: string;
  why: string;
  fix: string[];
  /** Incident tag + minimum count (compared with the league). */
  tag?: string;
  min?: number;
}

/** The incident tips of the approved list, in catalogue order. */
const DEFS: TipDef[] = [
  { id: "B1", group: "braking", tag: "rearBrake", min: 3, title: "Brake a bit earlier",
    why: "You often run into the car ahead under braking. With a car close in front, it may brake earlier than it would in clean air.",
    fix: ["Brake a few metres earlier when someone is right in front of you.", "Aim for their gearbox at the apex, not in the braking zone."] },
  { id: "B2", group: "lap1", tag: "lap1Brake", min: 2, title: "Brake earlier on lap 1",
    why: "The pack brakes much earlier on lap 1: cold tyres, full tanks and cars braking for each other. Your lap-1 contacts happen in the braking zones.",
    fix: ["Brake 10 to 20 m earlier into turn 1 and the next big stop.", "Aim to finish lap 1 in the same place, not to gain three."] },
  { id: "B5", group: "braking", tag: "towRear", min: 2, title: "Out of the slipstream, move early",
    why: "Your rear-ends happen on the straights or at the end of a tow. You arrive at the car ahead much faster than you think.",
    fix: ["Pull out of the slipstream well before the braking zone.", "If you can't get alongside, lift and stay behind."] },
  { id: "B6", group: "braking", tag: "brakeCheck", min: 1, title: "Brake at your normal point in front",
    why: "Braking far earlier than normal with a car right behind you is a brake test, and the car behind can't avoid you.",
    fix: ["Brake where you always brake, even when defending.", "Defend with your line, not your brakes."] },
  { id: "B7", group: "braking", tag: "slow", min: 2, title: "Look out for slow cars",
    why: "You hit cars that had already slowed down: damage, a spin or a car on its way to the pits.",
    fix: ["Lift as soon as you see yellow flags or a car out of pace.", "Pass a slow car on the side it is not moving to."] },
  { id: "S1", group: "room", tag: "sideStraight", min: 2, title: "Leave room on the straight",
    why: "You moved across into a car that was already alongside you on the straight.",
    fix: ["One move only, and never into a car that is already there.", "Once they are alongside, the straight is shared."] },
  { id: "S2", group: "room", tag: "sideCorner", min: 2, title: "Leave room in the corner",
    why: "When a car is alongside at turn-in, the corner is shared. You turned in or tightened to the apex while the other car was still there.",
    fix: ["If you can see their front wheel next to you, leave a car's width.", "Take a wider, later apex and win it back on the exit."] },
  { id: "S3", group: "room", tag: "exit", min: 2, title: "Leave room on the exit",
    why: "You pushed a car off on the exit or ran wide into it.",
    fix: ["Let a car alongside run out of the corner next to you.", "Use less kerb on the exit when someone is on the outside."] },
  { id: "S4", group: "room", tag: "sideBraking", min: 2, title: "Hold your line under braking",
    why: "You moved under braking into a car next to you. Changing line in the braking zone leaves the other car nowhere to go.",
    fix: ["Pick your line before you hit the brakes.", "Stay straight while braking when a car is alongside."] },
  { id: "S5", group: "room", tag: "side", min: 4, title: "Know where the other car is",
    why: "Many of your contacts are moving across into a car alongside. A car next to you often sits in your blind spot.",
    fix: ["Turn on the radar or check the mirrors before every move.", "When unsure whether someone is there, assume they are."] },
  { id: "S6", group: "room", tag: "defend", min: 2, title: "One defensive move, made early",
    why: "Late moves in front of a faster car cause the biggest crashes.",
    fix: ["Pick your side once and early, before the braking zone.", "If they are already alongside, the move is too late."] },
  { id: "S7", group: "room", tag: "cutBack", min: 2, title: "Wait until you're clear before moving back",
    why: "After a pass you came back across while the other car was still alongside.",
    fix: ["Move back only when you see them in your mirror.", "Leave the car you passed room on the exit."] },
  { id: "O1", group: "overtaking", tag: "notAlong", min: 2, title: "Only go for it when you're alongside",
    why: "Your moves often aren't far enough alongside by turn-in, so the other car can't see you and turns in.",
    fix: ["Get your front wheels to their mirrors before the braking zone.", "If you're not there at turn-in, back out and try the next corner."] },
  { id: "O2", group: "overtaking", tag: "dive", min: 2, title: "No divebombs",
    why: "Late lunges from far back end in contact. If you can't stop the car at the apex without them, it's not a move.",
    fix: ["Only go for gaps you were already in before the braking zone.", "Set it up: a better exit, then pass on the straight."] },
  { id: "O3", group: "overtaking", tag: "backOut", min: 2, title: "Back out when the gap closes",
    why: "The gap closed and you kept your foot in. Lifting costs a tenth; contact costs SR.",
    fix: ["When the door closes, lift and tuck in behind.", "There is always another lap."] },
  { id: "L1", group: "lap1", tag: "lap1", min: 3, title: "Survive the first lap",
    why: "Lap 1 is where your races go wrong far more often than for most drivers. A clean start is worth more than two places.",
    fix: ["Give everyone a bit more room until the field spreads out.", "Expect cars around you to brake early and move around."] },
  { id: "L2", group: "lap1", tag: "lap1Side", min: 2, title: "Leave space in the lap-1 pack",
    why: "Side contacts in the opening lap. Three wide happens on lap 1, and there is a car on both sides.",
    fix: ["Leave room on both sides in the first corners.", "Don't squeeze anyone until the pack has split up."] },
  { id: "C1", group: "control", tag: "control", min: 2, title: "Stay inside the car's limits in a battle",
    why: "You lost the car while fighting and took someone with you.",
    fix: ["In a battle, drive at 95%: the place isn't worth the crash.", "Be extra careful on worn tyres and over kerbs."] },
  { id: "C3", group: "control", tag: "rejoin", min: 1, title: "Rejoin safely",
    why: "You came back onto the track into another car.",
    fix: ["Wait for a gap before rejoining.", "Rejoin parallel to the track, never across the racing line."] },
  { id: "A4", group: "racecraft", tag: "retaliation", min: 1, title: "No retaliation",
    why: "Hitting a car back on purpose is the most expensive incident there is.",
    fix: ["Use a protest on the site instead.", "Let it go and race on."] },
];

const fmt1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "");
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/** The places that come back most, as chips: "Monza · Variante del Rettifilo ×3". */
function placeChips(events: TipEvent[], max = 2): string[] {
  const by = new Map<string, number>();
  for (const e of events) {
    if (!e.where || /^lap \d+$/i.test(e.where)) continue;
    const k = `${e.track} · ${e.where}`;
    by.set(k, (by.get(k) ?? 0) + 1);
  }
  return [...by.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([k, n]) => `${k} ×${n}`);
}

function sparkOf(c: Collected, events: TipEvent[]): number[] {
  const streams: number[] = [];
  for (const r of c.races) if (!streams.includes(r.stream)) streams.push(r.stream);
  const last = streams.slice(-10);
  return last.map((s) => events.filter((e) => e.stream === s).length);
}

function betterOf(c: Collected, events: TipEvent[], min: number): boolean {
  const n = c.races.length;
  if (n < RECENT_RACES + MIN_RACES) return false;
  const cut = n - RECENT_RACES;
  const old = events.filter((e) => e.race < cut).length;
  const recent = events.length - old;
  if (old < min) return false;
  return recent / RECENT_RACES <= (0.5 * old) / cut;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- per driver

export function driverTips(
  d: SafetyDriver,
  rates: LeagueRates,
  perf: PerfDriver | undefined,
  perfData: PerfData | null,
  raceLaps: Map<string, number>,
): DriverTips {
  const c = collect(d);
  const n = c.races.length;
  if (n < MIN_RACES) return { races: n, tips: [], good: [], enough: false };
  const tips: Tip[] = [];
  const leagueFor = (tag: string) => rates.rate[tag] * n;
  const base = (def: Pick<TipDef, "id" | "group" | "title" | "why" | "fix">, events: TipEvent[], extra: Partial<Tip> = {}): Tip => ({
    ...def,
    cost: sum(events.map((e) => e.cost)),
    count: events.length,
    league: null,
    facts: [],
    chips: placeChips(events),
    events,
    spark: sparkOf(c, events),
    better: false,
    ...extra,
  });

  // incident tips: own rate vs league rate
  for (const def of DEFS) {
    const fs = c.faults.filter((f) => f.tags.has(def.tag!));
    const events = fs.map((f) => f.ev);
    const lg = leagueFor(def.tag!);
    if (events.length < def.min! || events.length < RATE_X * lg) continue;
    // a single big divebomb is enough
    const tip = base(def, events, { league: lg, better: betterOf(c, events, def.min!) });
    tip.facts.push({ label: "Times at fault", value: String(events.length) }, { label: "League average", value: fmt1(lg) });
    const closing = fs.map((f) => f.closing).filter((x): x is number => x != null);
    if (closing.length >= 2) tip.facts.push({ label: "Closing speed", value: `${median(closing)} km/h typical` });
    if (def.tag === "lap1Brake" || def.tag === "lap1") tip.facts.push({ label: "Your lap-1 share", value: `${Math.round((100 * fs.length) / Math.max(1, c.faults.length))}% of your incidents` });
    tips.push(tip);
  }
  // O2: one heavy divebomb is enough too
  if (!tips.some((t) => t.id === "O2")) {
    const big = c.faults.filter((f) => f.tags.has("dive") && (f.ev.sev ?? 0) >= 5).map((f) => f.ev);
    if (big.length >= 1) {
      const def = DEFS.find((x) => x.id === "O2")!;
      const t = base(def, big, { league: leagueFor("dive") });
      t.facts.push({ label: "Heavy divebombs", value: String(big.length) });
      tips.push(t);
    }
  }

  // B4: closing speed in own rear-ends
  {
    const fs = c.faults.filter((f) => f.tags.has("rear") && f.closing != null);
    const med = median(fs.map((f) => f.closing!));
    if (fs.length >= 2 && med >= 30)
      tips.push(
        base(
          { id: "B4", group: "braking", title: "Watch your closing speed",
            why: `Your rear-ends happen at high closing speed: ${med} km/h typical. At that speed the car ahead can't see you coming.`,
            fix: ["When you come up fast, pick a side early or lift.", "Don't aim at the gearbox; aim next to it."] },
          fs.map((f) => f.ev),
          { facts: [{ label: "Rear-ends", value: String(fs.length) }, { label: "Closing speed", value: `${med} km/h typical` }] },
        ),
      );
  }

  // B3: late braker who rear-ends people
  const rearN = c.faults.filter((f) => f.tags.has("rear"));
  if (perf?.brake != null && perf.brake <= -8 && rearN.length >= 2)
    tips.push(
      base(
        { id: "B3", group: "braking", title: "Expect the car ahead to brake earlier",
          why: `You brake about ${Math.round(-perf.brake)} m later than most of the league. Great in clean air, but in a pack the car ahead brakes earlier than you do.`,
          fix: ["Behind another car, brake at their point, not yours.", "Use your late braking to pass, not to follow."] },
        rearN.map((f) => f.ev),
        { facts: [{ label: "Brake point", value: `${Math.round(-perf.brake)} m later than most` }, { label: "Rear-ends", value: String(rearN.length) }] },
      ),
    );

  // B8: wet races
  {
    const wet = c.faults.filter((f) => f.wet);
    const dry = c.faults.length - wet.length;
    const wetRaces = new Set(wet.map((f) => f.ev.race)).size;
    if (wet.length >= 2 && wet.length >= 2 * Math.max(1, dry) * (wetRaces / Math.max(1, n)) && wet.length >= RATE_X * leagueFor("wet"))
      tips.push(
        base(
          { id: "B8", group: "braking", title: "Brake earlier in the wet",
            why: "A big part of your incidents happen in rain or storm races. Braking zones grow a lot in the wet, for everyone.",
            fix: ["Add 20 to 30 m to every braking point in the rain.", "Leave a bigger gap to the car ahead: spray hides it."] },
          wet.map((f) => f.ev),
          { facts: [{ label: "Wet incidents", value: String(wet.length) }] },
        ),
      );
  }

  // O4: lots of failing attacks
  if (perf && perf.att_n >= 5 && perf.att_won < perf.att_exp - 1) {
    const ev = c.faults.filter((f) => f.tags.has("attack")).map((f) => f.ev);
    if (ev.length >= 3)
      tips.push(
        base(
          { id: "O4", group: "overtaking", title: "Set the pass up over a lap",
            why: `You try a lot of moves but few stick (${perf.att_won} of ${perf.att_n} chances, about ${fmt1(perf.att_exp)} expected), and some end in contact.`,
            fix: ["Get a better exit from the corner before.", "Pass on the straight, not in the braking zone."] },
          ev,
          { facts: [{ label: "Passes made", value: `${perf.att_won} of ${perf.att_n}` }, { label: "League would make", value: fmt1(perf.att_exp) }] },
        ),
      );
  }

  // C2 / C4: telemetry
  const field = perfData?.field;
  if (perf?.steer != null && field?.steer_rev_km) {
    const rel = perf.steer / field.steer_rev_km - 1;
    const ctrl = c.faults.filter((f) => f.tags.has("control")).map((f) => f.ev);
    if (rel >= 0.25 && ctrl.length >= 1)
      tips.push(
        base(
          { id: "C2", group: "control", title: "Smoother inputs",
            why: `You correct the steering ${Math.round(rel * 100)}% more than most drivers, and some of your incidents are slides.`,
            fix: ["Smooth hands make the car predictable for you and for others.", "Check your steering settings: linearity and saturation."] },
          ctrl,
          { facts: [{ label: "Steering corrections", value: `+${Math.round(rel * 100)}% vs field` }] },
        ),
      );
  }
  if (perf?.offs != null && field?.offs_per_10km && perf.offs >= 0.5 && perf.offs >= RATE_X * field.offs_per_10km)
    tips.push(
      base(
        { id: "C4", group: "control", title: "Fewer trips off the track",
          why: `You run wide ${fmt1(perf.offs)} times per 10 km (field ${fmt1(field.offs_per_10km)}). Every off is a chance for a messy rejoin.`,
          fix: ["Brake a touch earlier where you run wide most.", "Ease off the throttle on the exit kerbs."] },
        [],
        { facts: [{ label: "Off-tracks per 10 km", value: `${fmt1(perf.offs)} (field ${fmt1(field.offs_per_10km)})` }] },
      ),
    );

  // C5 / C6: penalties and track limits
  {
    const cuts = c.penalties.filter((p) => /corner cutting/i.test(p.item.text));
    const warn = perf?.cuts ?? 0;
    if (cuts.length >= 2 || (warn >= 1.5 && warn >= RATE_X * (field?.cuts ?? 0)))
      tips.push({
        ...base(
          { id: "C5", group: "control", title: "Keep it inside the white lines",
            why: "Track-limit warnings and corner-cutting penalties cost you SR every race.",
            fix: ["Find the corners where you get warnings and give them half a metre.", "A warning on the last lap still counts."] },
          [],
        ),
        cost: sum(cuts.map((p) => p.cost)),
        count: cuts.length,
        facts: [
          ...(warn ? [{ label: "Warnings a race", value: fmt1(warn) + (field?.cuts ? ` (league ${fmt1(field.cuts)})` : "") }] : []),
          { label: "Time penalties", value: String(cuts.length) },
        ],
      });
    const back = c.penalties.filter((p) => /overtake/i.test(p.item.text));
    if (back.length >= 1)
      tips.push({
        ...base(
          { id: "C6", group: "control", title: "Give the place back",
            why: "You got penalties for gaining a place off the track.",
            fix: ["Hand the place back straight away, on the next straight.", "Don't pass with all four wheels off."] },
          [],
        ),
        cost: sum(back.map((p) => p.cost)),
        count: back.length,
        facts: [{ label: "Overtake penalties", value: String(back.length) }],
      });
  }

  // A1: overall rate
  {
    const rate = c.faults.length / n;
    if (c.faults.length >= 5 && rate >= 2 * rates.medianAll)
      tips.push(
        base(
          { id: "A1", group: "racecraft", title: "Less aggressive",
            why: "You're in far more incidents you caused than most of the league. Pick your battles: finishing clean is worth more SR than a place.",
            fix: ["Ask yourself before every move: can I make this without contact?", "Let the faster car go and fight back on your terms."] },
          c.faults.map((f) => f.ev),
          { top: true, league: rates.medianAll * n,
            facts: [{ label: "Incidents you caused", value: String(c.faults.length) }, { label: "Typical driver", value: fmt1(rates.medianAll * n) }] },
        ),
      );
  }

  // A2: heavy ones
  {
    const big = c.faults.filter((f) => (f.ev.sev ?? 0) >= 7).map((f) => f.ev);
    if (big.length >= 2)
      tips.push(
        base(
          { id: "A2", group: "racecraft", title: "Your incidents are often big ones",
            why: "When you make contact, it often ends someone's race.",
            fix: ["Take more margin when you're close to other cars.", "Half a car's width of extra room turns a crash into nothing."] },
          big,
          { facts: [{ label: "Severity 7+", value: String(big.length) }] },
        ),
      );
  }

  // A3: touching the same car again in one race
  {
    const byRaceVs = new Map<string, TipEvent[]>();
    for (const f of c.faults)
      for (const v of f.ev.vs) {
        const k = `${f.ev.race}|${driverKey(v)}`;
        byRaceVs.set(k, [...(byRaceVs.get(k) ?? []), f.ev]);
      }
    const repeat = [...byRaceVs.values()].filter((e) => e.length >= 2);
    if (repeat.length >= 2)
      tips.push(
        base(
          { id: "A3", group: "racecraft", title: "After a touch, reset",
            why: "In several races you touched the same car again later in the battle.",
            fix: ["After contact, back off for a corner and let things settle.", "A second touch costs more than the first."] },
          [...new Set(repeat.flat())],
          { facts: [{ label: "Races with a second touch", value: String(repeat.length) }] },
        ),
      );
  }

  // A5: same rival
  {
    const all = new Map<string, { name: string; n: number; fault: number }>();
    for (const x of c.contacts)
      for (const v of x.vs) {
        const k = driverKey(v);
        if (/'\d\d #\d+|^car #/i.test(v)) continue; // hidden-name cars
        const o = all.get(k) ?? { name: v, n: 0, fault: 0 };
        o.n++;
        if (x.fault) o.fault++;
        all.set(k, o);
      }
    const rival = [...all.values()].filter((o) => o.n >= 3 && o.fault >= 2).sort((a, b) => b.fault - a.fault || b.n - a.n)[0];
    if (rival) {
      const ev = c.faults.filter((f) => f.ev.vs.some((v) => driverKey(v) === driverKey(rival.name))).map((f) => f.ev);
      tips.push(
        base(
          { id: "A5", group: "racecraft", title: `Give ${rival.name} a bit more room`,
            why: `${rival.n} contacts with the same driver (${rival.fault} your fault). Your battles with them get tight.`,
            fix: ["Leave a little extra space when you race them.", "Know how they defend and plan your move earlier."] },
          ev,
          { facts: [{ label: "Contacts with them", value: String(rival.n) }, { label: "Your fault", value: String(rival.fault) }] },
        ),
      );
    }
  }

  // A6: trouble corner
  {
    const by = new Map<string, TipEvent[]>();
    for (const f of c.faults) {
      if (!f.ev.where || /^lap \d+$/i.test(f.ev.where)) continue;
      const k = `${f.ev.track}|${f.ev.where}`;
      by.set(k, [...(by.get(k) ?? []), f.ev]);
    }
    const worst = [...by.values()].filter((e) => e.length >= 2).sort((a, b) => b.length - a.length || sum(b.map((e) => e.cost)) - sum(a.map((e) => e.cost)))[0];
    if (worst) {
      const { track, where } = worst[0];
      const visits = new Set(c.races.filter((r) => trackOf(r.file) === track).map((r) => r.file)).size;
      const types = [...new Set(worst.map((e) => e.type).filter(Boolean))].slice(0, 2);
      const corner = /^turn \d+$/i.test(where) ? `${track} ${where}` : where;
      tips.push(
        base(
          { id: "A6", group: "racecraft", title: `Take care at ${corner}`,
            why: `${worst.length} of your incidents happened at ${where} (${track})${types.length ? `: ${types.join(", ").toLowerCase()}` : ""}.`,
            fix: ["Next time this track is on, give this corner extra margin.", "Watch the incidents to see what keeps happening there."] },
          worst,
          { chips: [track, where], facts: [{ label: "Incidents here", value: `${worst.length} in ${visits} ${visits === 1 ? "visit" : "visits"}` }] },
        ),
      );
    }
  }

  // A7: late in the race
  {
    const late = c.faults.filter((f) => {
      const tot = raceLaps.get(f.ev.file.split("/").pop() ?? f.ev.file);
      return tot && f.ev.lap != null && f.ev.lap > 0.8 * tot && tot >= 5;
    });
    if (late.length >= 3 && late.length >= 0.4 * c.faults.length)
      tips.push(
        base(
          { id: "A7", group: "racecraft", title: "Stay focused late in the race",
            why: "Many of your incidents come in the last laps. Worn tyres and tired heads: keep the margin up until the flag.",
            fix: ["Keep your braking points the same on the last laps.", "A late pass isn't worth throwing the race away."] },
          late.map((f) => f.ev),
          { facts: [{ label: "In the last 20% of laps", value: `${late.length} of ${c.faults.length}` }] },
        ),
      );
  }

  // A8: retirements
  {
    const ret = c.retirements.filter((r) => /terminal damage|black flag/i.test(r.item.text));
    if (ret.length >= 2)
      tips.push({
        ...base(
          { id: "A8", group: "racecraft", title: "Bring the car home",
            why: "Several races ended with damage or a black flag. A finish is worth points every time.",
            fix: ["With damage, drive to the finish instead of fighting.", "Avoid the risky moves that end races."] },
          [],
        ),
        cost: sum(ret.map((r) => r.cost)),
        count: ret.length,
        facts: [{ label: "Races not finished", value: String(ret.length) }],
      });
  }

  // order: "less aggressive" first, then by SR cost; drop tips that repeat incidents already shown
  tips.sort((a, b) => Number(!!b.top) - Number(!!a.top) || b.cost - a.cost || b.count - a.count);
  const shown: Tip[] = [];
  const seen = new Set<SafetyItem>();
  for (const t of tips) {
    if (t.better) continue;
    if (!t.top && t.events.length && t.events.filter((e) => seen.has(e.item)).length >= 0.8 * t.events.length) continue;
    shown.push(t);
    if (!t.top) for (const e of t.events) seen.add(e.item);
  }

  // green box
  const good: GoodNote[] = [];
  for (const t of tips.filter((x) => x.better).slice(0, 2)) {
    const cut = n - RECENT_RACES;
    const old = t.events.filter((e) => e.race < cut).length;
    const recent = t.count - old;
    good.push({ id: `P5-${t.id}`, kind: "better", title: `Getting better: ${t.title.charAt(0).toLowerCase()}${t.title.slice(1)}`,
      text: `${old} in your older races, ${recent === 0 ? "none" : `only ${recent}`} in your last ${RECENT_RACES}.` });
  }
  const attackFaults = c.faults.filter((f) => f.tags.has("dive") || f.tags.has("notAlong")).length;
  if (c.overtakes >= 6 && attackFaults === 0)
    good.push({ id: "P1", kind: "keep", title: "Keep doing: clean overtakes", text: `${c.overtakes} clean passes and no divebombs. Your passes are well set up.` });
  if (c.closeRaces >= 0.4 * n && c.faults.filter((f) => f.tags.has("side")).length < rates.rate.side * n)
    good.push({ id: "P2", kind: "keep", title: "Keep doing: close, clean racing", text: `Close racing bonus in ${c.closeRaces} of your ${n} races, with fewer side contacts than most.` });
  if (perf && perf.lap1 >= 1 && !c.faults.some((f) => f.tags.has("lap1")))
    good.push({ id: "P3", kind: "keep", title: "Keep doing: clean starts", text: `You gain ${fmt1(perf.lap1)} places on lap 1 on average, without contact.` });
  {
    let streak = 0;
    for (let i = c.races.length - 1; i >= 0 && isCleanRace(c.races[i]); i--) streak++;
    if (streak >= 5) good.push({ id: "P4", kind: "keep", title: "Keep doing: clean streak", text: `${streak} clean races in a row. Keep it going.` });
  }
  good.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "better" ? -1 : 1));
  return { races: n, tips: shown, good: good.slice(0, 2), enough: true };
}
