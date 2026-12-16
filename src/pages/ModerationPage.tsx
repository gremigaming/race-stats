// Moderation board (GreMi, 16 Dec 2026; shown in the GridMi Claude app): per stream, who got a chat
// warning, who went over a kick line, who dropped to a ban or low SR, with the incidents behind it.
// Same rules as Race Control's chat lines (race-control-stats bot/kick_warnings.py): kick points =
// penalties x dirty streak x repeat habit (no SR-tier multiplier); warning at 15 in a race or 30 in
// a stream, kick at the kick lines in the SR settings, ban at SR 0, low SR under 20.
import { Gavel, ShieldAlert, UserX } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { cardClass, interactiveFocusClass } from "../components/Card";
import { viewerQuery } from "../components/incidents/data";
import { PageFrame } from "../components/ui/PageFrame";
import { PageHeader } from "../components/ui/PageHeader";
import { useTelemetry } from "../context/TelemetryContext";
import { readChanges, type Change } from "../league/appEdits";
import { srNum, srSettings, type SafetyDriver, type SafetySession } from "../league/safety";
import { formatShortDate } from "../utils/format";

const WARN_RACE = 15;
const WARN_STREAM = 30;
const LOW_SR = 20;

type Level = "ban" | "kick" | "warn" | "low";
const LEVEL: Record<Level, { label: string; cls: string; dot: string }> = {
  ban: { label: "Ban", cls: "bg-red-500/15 text-red-200 ring-red-500/40", dot: "bg-red-500" },
  kick: { label: "Kick", cls: "bg-rose-500/15 text-rose-200 ring-rose-500/40", dot: "bg-rose-500" },
  warn: { label: "Warning", cls: "bg-amber-400/15 text-amber-100 ring-amber-400/40", dot: "bg-amber-400" },
  low: { label: "Low SR", cls: "bg-orange-400/15 text-orange-100 ring-orange-400/40", dot: "bg-orange-400" },
};
const ORDER: Level[] = ["ban", "kick", "warn", "low"];

interface RaceLine {
  session: SafetySession;
  race: number;
  full: number;
  penalties: { text: string; lap: number | null; pts: number; link?: string }[];
}
interface Entry {
  driver: SafetyDriver;
  levels: { level: Level; why: string }[];
  races: RaceLine[];
  raceMax: number;
  stream: number;
  srBefore: number;
  srAfter: number;
}

const trackOf = (file: string) =>
  file
    .replace(/\.json$/, "")
    .replace(/_\d{4}_\d{2}_\d{2}_.*$/, "")
    .replace(/^Race_(\d+_)?/, "")
    .replace(/_/g, " ");

// Race kick points (without qualifying items that joined) and the stream part (with them), as the bot counts them.
function kickPoints(s: SafetySession & { kick?: number }) {
  let race = 0;
  let full = 0;
  for (const c of s.calc ?? []) {
    if (!(c.base > 0)) continue;
    const pts = c.base * (c.streak || 1) * (c.habit || 1);
    full += pts;
    if (!c.quali) race += pts;
  }
  if (typeof s.kick === "number") race = s.kick;
  return { race: +race.toFixed(2), full: +Math.max(full, race).toFixed(2) };
}

function entriesFor(drivers: SafetyDriver[], si: number, kickRace: number, kickStream: number, scope: string): Entry[] {
  const out: Entry[] = [];
  for (const d of drivers) {
    const sessions = d.sessions.filter((s) => s.stream === si && s.race);
    const hist = d.history.find((h) => h.stream === si);
    if (!sessions.length && !hist) continue;
    const before = [...d.history].filter((h) => h.stream < si).pop()?.sr ?? 50;
    const after = hist?.sr ?? before;
    const races: RaceLine[] = sessions.map((s) => {
      const k = kickPoints(s);
      const contacts = s.items.filter((i) => i.pts < 0);
      return {
        session: s,
        ...k,
        penalties: (s.calc ?? [])
          .filter((c) => c.base > 0)
          .map((c) => {
            const item = contacts.find((i) => i.text === c.text) ?? contacts.find((i) => i.lap === c.lap && i.cat === c.cat);
            return {
              text: c.text,
              lap: c.lap,
              pts: +(c.base * (c.streak || 1) * (c.habit || 1)).toFixed(1),
              link: item?.inc
                ? `/${scope}/incidents?${viewerQuery(s.file, c.lap, [d.name], item.watch, item.inc)}`
                : undefined,
            };
          }),
      };
    });
    const raceMax = Math.max(0, ...races.map((r) => r.race));
    const stream = +races.reduce((a, r) => a + r.full, 0).toFixed(2);
    const levels: Entry["levels"] = [];
    if (after <= 0 || (d.banned && si === -1)) levels.push({ level: "ban", why: "SR dropped to 0: banned from the lobby" });
    const kickRaces = races.filter((r) => r.race >= kickRace);
    if (kickRaces.length)
      levels.push({ level: "kick", why: `${srNum(Math.max(...kickRaces.map((r) => r.race)))} kick points in one race (line ${srNum(kickRace)})` });
    if (stream >= kickStream) levels.push({ level: "kick", why: `${srNum(stream)} kick points this stream (line ${srNum(kickStream)})` });
    if (!kickRaces.length && raceMax >= WARN_RACE) levels.push({ level: "warn", why: `${srNum(raceMax)} kick points in one race` });
    if (stream < kickStream && stream >= WARN_STREAM) levels.push({ level: "warn", why: `${srNum(stream)} kick points this stream` });
    if (after > 0 && after < LOW_SR && before >= LOW_SR) levels.push({ level: "low", why: `SR dropped from ${srNum(before)} to ${srNum(after)}` });
    if (!levels.length) continue;
    out.push({ driver: d, levels, races, raceMax, stream, srBefore: before, srAfter: after });
  }
  const rank = (e: Entry) => Math.min(...e.levels.map((l) => ORDER.indexOf(l.level)));
  return out.sort((a, b) => rank(a) - rank(b) || b.stream - a.stream);
}

function Badge({ level }: { level: Level }) {
  const m = LEVEL[level];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${m.cls}`}>
      <span className={`size-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
}

function Meter({ value, warn, line }: { value: number; warn: number; line: number }) {
  const max = Math.max(line * 1.25, value);
  const color = value >= line ? "bg-rose-500" : value >= warn ? "bg-amber-400" : "bg-zinc-500";
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
      <div className={`h-full ${color}`} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      <div className="absolute inset-y-0 w-px bg-amber-300/70" style={{ left: `${(warn / max) * 100}%` }} />
      <div className="absolute inset-y-0 w-px bg-rose-300/80" style={{ left: `${(line / max) * 100}%` }} />
    </div>
  );
}

export function ModerationPage() {
  const { league } = useTelemetry();
  const { formulaKey = "f1" } = useParams();
  const [params, setParams] = useSearchParams();
  const data = league?.safetyData ?? null;
  // Lobby kicks staff recorded (staff page or the app's edit page), from races/corrections.json
  const [kicks, setKicks] = useState<Change[]>([]);
  useEffect(() => {
    const t = window.setTimeout(() => readChanges().then((c) => setKicks(c.filter((x) => x.type === "kick"))).catch(() => {}), 500);
    return () => window.clearTimeout(t);
  }, []);
  if (!league) return null;
  if (!data || !data.streams.length) {
    return <div className="flex h-full items-center justify-center text-zinc-500">The safety data isn&apos;t available yet.</div>;
  }
  const settings = srSettings(data);
  const last = data.streams.length - 1;
  const asked = Number(params.get("stream"));
  const si = Number.isInteger(asked) && asked >= 0 && asked <= last ? asked : last;
  const entries = entriesFor(data.drivers, si, settings.kick_race, settings.kick_stream, formulaKey);
  const count = (lv: Level) => entries.filter((e) => e.levels.some((l) => l.level === lv)).length;
  const banned = data.drivers.filter((d) => d.banned || d.sr <= 0).sort((a, b) => a.name.localeCompare(b.name));
  const day = data.streams[si].date;
  const staffKicks = kicks.filter((k) => k.day === day);
  const recent = data.streams.map((s, i) => ({ ...s, i })).slice(-8).reverse();

  return (
    <PageFrame className="space-y-6">
      <PageHeader
        icon={Gavel}
        eyebrow="Staff"
        title="Moderation board"
        description={`Warnings, kicks, bans and low SR for the stream of ${formatShortDate(data.streams[si].date)}`}
        meta={`Kick lines: ${srNum(settings.kick_race)} in a race, ${srNum(settings.kick_stream)} in a stream · warnings at ${WARN_RACE} and ${WARN_STREAM}`}
      />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {recent.map((s) => (
          <button
            key={s.i}
            type="button"
            onClick={() => setParams(s.i === last ? {} : { stream: String(s.i) })}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm ring-1 ring-inset ${interactiveFocusClass} ${
              s.i === si ? "bg-red-600/20 text-rose-100 ring-red-500/50" : "bg-zinc-900/70 text-zinc-300 ring-white/[0.08] hover:text-white"
            }`}
          >
            {formatShortDate(s.date)}
            {s.i === last ? " · latest" : ""}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ORDER.map((lv) => (
          <div key={lv} className={cardClass}>
            <div className="flex items-center gap-2 text-sm text-zinc-400">
              <span className={`size-2 rounded-full ${LEVEL[lv].dot}`} />
              {LEVEL[lv].label}
              {lv === "warn" ? "s" : lv === "kick" ? "s" : lv === "ban" ? "s" : ""}
            </div>
            <div className="mt-1 text-3xl font-semibold tabular-nums text-white">{count(lv)}</div>
          </div>
        ))}
      </div>

      {entries.length === 0 ? (
        <div className={`${cardClass} text-zinc-400`}>Nobody got a warning, kick or ban this stream. Clean racing.</div>
      ) : (
        <div className="space-y-3">
          {entries.map((e) => (
            <details key={e.driver.name} className={`${cardClass} group`}>
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-base font-semibold text-white">{e.driver.name}</span>
                    {[...new Set(e.levels.map((l) => l.level))].map((lv) => (
                      <Badge key={lv} level={lv} />
                    ))}
                  </div>
                  <div className="mt-1 text-sm text-zinc-400">{e.levels.map((l) => l.why).join(" · ")}</div>
                </div>
                <div className="w-40 text-xs text-zinc-400">
                  <div className="mb-1 flex justify-between">
                    <span>Most in a race</span>
                    <span className="tabular-nums text-zinc-200">{srNum(e.raceMax)}</span>
                  </div>
                  <Meter value={e.raceMax} warn={WARN_RACE} line={settings.kick_race} />
                  <div className="mb-1 mt-2 flex justify-between">
                    <span>Stream</span>
                    <span className="tabular-nums text-zinc-200">{srNum(e.stream)}</span>
                  </div>
                  <Meter value={e.stream} warn={WARN_STREAM} line={settings.kick_stream} />
                </div>
                <div className="w-24 text-right">
                  <div className="text-xs text-zinc-400">SR</div>
                  <div className="tabular-nums text-sm text-zinc-200">
                    {srNum(e.srBefore)} → <span className={e.srAfter < e.srBefore ? "text-rose-300" : "text-emerald-300"}>{srNum(e.srAfter)}</span>
                  </div>
                </div>
              </summary>
              <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                {e.races
                  .filter((r) => r.penalties.length)
                  .map((r) => (
                    <div key={r.session.file}>
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <Link
                          to={`/${formulaKey}/edit?file=${encodeURIComponent(r.session.file)}`}
                          className={`font-medium text-zinc-200 hover:text-white ${interactiveFocusClass}`}
                        >
                          {trackOf(r.session.file)} <span className="text-xs font-normal text-rose-400">Edit</span>
                        </Link>
                        <span className="tabular-nums text-zinc-400">{srNum(r.race)} kick points</span>
                      </div>
                      <ul className="space-y-1">
                        {r.penalties.map((p, i) => (
                          <li key={i} className="flex gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
                            <span className="w-12 shrink-0 text-zinc-500">{p.lap ? `Lap ${p.lap}` : ""}</span>
                            <span className="min-w-0 flex-1 text-zinc-300">{p.text}</span>
                            <span className="shrink-0 tabular-nums text-rose-200">{srNum(p.pts)}</span>
                            {p.link && (
                              <Link to={p.link} className={`shrink-0 text-rose-400 hover:text-rose-300 ${interactiveFocusClass}`}>
                                Watch
                              </Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            </details>
          ))}
        </div>
      )}

      <section className={cardClass}>
        <div className="mb-3 flex items-center gap-2 text-base font-semibold text-white">
          <UserX className="size-4 text-rose-400" />
          Kicked by staff this stream ({staffKicks.length})
        </div>
        {staffKicks.length ? (
          <ul className="space-y-1.5">
            {staffKicks.map((k) => (
              <li key={k.id} className="flex flex-wrap gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
                <span className="font-medium text-zinc-100">{k.driver}</span>
                <span className="min-w-0 flex-1 text-zinc-400">{k.reason}</span>
                <span className="text-zinc-500">{k.cars?.map((c) => trackOf(c.file)).join(", ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-400">No lobby kicks recorded. Record one on the Edit races page.</p>
        )}
      </section>

      <section className={cardClass}>
        <div className="mb-3 flex items-center gap-2 text-base font-semibold text-white">
          <ShieldAlert className="size-4 text-red-400" />
          Banned right now ({banned.length})
        </div>
        {banned.length ? (
          <div className="flex flex-wrap gap-2">
            {banned.map((d) => (
              <span key={d.name} className="rounded-full bg-red-500/10 px-3 py-1 text-sm text-red-200 ring-1 ring-inset ring-red-500/30">
                {d.name}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-zinc-400">Nobody is banned.</p>
        )}
      </section>
    </PageFrame>
  );
}
