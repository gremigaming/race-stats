import { Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { cardClass } from "../components/Card";
import { PageFrame } from "../components/ui/PageFrame";
import { PageHeader } from "../components/ui/PageHeader";
import { SectionHeader } from "../components/ui/SectionHeader";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { useTelemetry } from "../context/TelemetryContext";
import { displayName } from "../league/league";
import {
  fmtChance,
  fmtPerRace,
  ordinal,
  personOf,
  timeLeft,
  type PrizeData,
  type PrizeMonth,
  type PrizePerson,
} from "../league/prizes";
import { rankOf } from "../league/safety";
import { cn } from "../utils/cn";

const ACCENT = {
  sr: { text: "text-purple-300", ring: "ring-purple-400/25", dot: "bg-purple-400" },
  clean: { text: "text-emerald-300", ring: "ring-emerald-400/25", dot: "bg-emerald-400" },
  lottery: { text: "text-cyan-300", ring: "ring-cyan-400/25", dot: "bg-cyan-400" },
} as const;

const mono = "font-mono tabular-nums";

function SrBadge({ sr }: { sr: number }) {
  const r = rankOf(sr);
  return (
    <span
      className="inline-flex h-5 w-6 shrink-0 items-center justify-center rounded text-[11px] font-bold"
      style={{ color: r.color, background: `rgba(${r.rgb},0.14)` }}
    >
      {r.rank}
    </span>
  );
}

function Row({ me, children }: { me?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm",
        me ? "bg-amber-400/10" : "border-b border-white/[0.05]",
      )}
    >
      {children}
    </div>
  );
}

function PrizeCard({
  n,
  kind,
  title,
  rule,
  amount,
  children,
  you,
}: {
  n: number;
  kind: keyof typeof ACCENT;
  title: string;
  rule: string;
  amount: number;
  children: ReactNode;
  you?: ReactNode;
}) {
  return (
    <section className={cn(cardClass, "flex flex-col gap-3.5")}>
      <div className="flex items-center justify-between">
        <span className={cn("text-xs font-semibold uppercase tracking-[0.06em]", ACCENT[kind].text)}>Prize {n}</span>
        <span className={cn(mono, "rounded-md bg-zinc-800 px-2 py-0.5 text-[13px] text-zinc-200")}>€{amount}</span>
      </div>
      <div>
        <h2 className="text-lg font-semibold text-zinc-50">{title}</h2>
        <p className="text-[13px] text-zinc-400">{rule}</p>
      </div>
      <div className="flex flex-col">{children}</div>
      {you && (
        <div className="mt-auto border-t border-dashed border-zinc-700 pt-3 text-[13px] text-zinc-400">{you}</div>
      )}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="py-3 text-sm text-zinc-500">{text}</p>;
}

function YourMonth({ name, p, month, min }: { name: string; p: PrizePerson; month: PrizeMonth; min: number }) {
  const pct = Math.min(100, Math.round((100 * p.races) / min));
  const share = month.lottery.total ? `${((100 * p.tickets) / month.lottery.total).toFixed(1)}%` : "–";
  return (
    <section className={cn(cardClass, "flex flex-wrap items-center justify-between gap-5")}>
      <div className="flex min-w-0 items-center gap-3.5">
        <SrBadge sr={p.srNow} />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-zinc-50">{displayName(name)} · your month</p>
          <p className="text-[13px] text-zinc-400">
            SR {p.srNow.toFixed(1)} · {p.races} race{p.races === 1 ? "" : "s"} in {month.label.split(" ")[0]} ·{" "}
            {p.tickets} clean
          </p>
        </div>
      </div>
      <div className="flex min-w-[240px] max-w-[420px] flex-1 flex-col gap-1.5">
        <div className="flex justify-between text-[13px]">
          <span className="text-zinc-300">
            {Math.min(p.races, min)} of {min} races to enter all three prizes
          </span>
          <span className="font-semibold text-amber-200">{p.qualified ? "In" : `${min - p.races} to go`}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="flex gap-6 text-[13px]">
        <div>
          <p className="text-zinc-400">Lottery tickets</p>
          <p className={cn(mono, "text-lg font-semibold text-cyan-300")}>{p.tickets}</p>
        </div>
        <div>
          <p className="text-zinc-400">Draw chance</p>
          <p className={cn(mono, "text-lg font-semibold text-amber-200")}>
            {p.inPot ? share : p.lotteryBlock === "sr" ? "SR 50+" : p.lotteryBlock === "races" ? `at ${min} races` : "–"}
          </p>
        </div>
      </div>
    </section>
  );
}

function LiveMonth({ data, month, me }: { data: PrizeData; month: PrizeMonth; me: string }) {
  const min = data.rules.minRaces;
  const amount = data.rules.amount;
  const mine = personOf(month, me);
  const p = mine?.[1];
  const meName = mine?.[0];
  const pot = month.lottery;
  const most = Math.max(1, ...pot.drivers.map((d) => d.tickets));
  const toGo = p && !p.qualified ? ` · ${min - p.races} more race${min - p.races === 1 ? "" : "s"} to qualify` : "";
  const top = data.rules.drawTop ?? 5;
  const srDraw = month.srDraw ?? month.sr.slice(0, top).map((r) => ({ ...r, chance: 0 }));
  const cleanDraw = (month.cleanDraw ?? month.clean).slice(0, top);
  const inDraw = (chance: number | undefined, pos: number) =>
    !p?.qualified
      ? toGo
      : chance
        ? ` · ${fmtChance(chance)} chance in the draw`
        : p.sr <= data.rules.lotteryMinSr
          ? ` · the draw needs SR above ${data.rules.lotteryMinSr}`
          : pos > top
            ? ` · top ${top} go into the draw`
            : "";
  return (
    <>
      {mine && <YourMonth name={mine[0]} p={mine[1]} month={month} min={min} />}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PrizeCard
          n={1}
          kind="sr"
          title="Highest SR"
          rule={`A draw among the top ${top} by SR on the last day of the month: the higher your SR, the bigger your chance.`}
          amount={amount}
          you={p && <><span className="font-semibold text-amber-200">You</span> {p.sr.toFixed(1)} {p.qualified ? "is" : "would be"} {ordinal(p.srPos)}{inDraw(p.srChance, p.srPos)}</>}
        >
          {srDraw.length === 0 && <Empty text={`Nobody has ${min} races yet this month.`} />}
          {srDraw.map((r, i) => (
            <Row key={r.name} me={r.name === meName}>
              <span className={cn(mono, "w-5 text-[13px] text-zinc-500")}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{displayName(r.name)}</span>
              <SrBadge sr={r.sr} />
              <span className={cn(mono, "w-11 text-right font-semibold")}>{r.sr.toFixed(1)}</span>
              <span className={cn(mono, "w-12 text-right text-xs text-purple-200")}>{r.chance ? fmtChance(r.chance) : ""}</span>
            </Row>
          ))}
        </PrizeCard>
        <PrizeCard
          n={2}
          kind="clean"
          title="Cleanest month"
          rule={`A draw among the top ${top} with the fewest penalty points per race, this month only: the cleaner, the bigger your chance.`}
          amount={amount}
          you={p && <><span className="font-semibold text-amber-200">You</span> {fmtPerRace(p.perRace)} per race {p.qualified ? "is" : "would be"} {ordinal(p.cleanPos)}{inDraw(p.cleanChance, p.cleanPos)}</>}
        >
          {cleanDraw.length === 0 && <Empty text={`Nobody has ${min} races yet this month.`} />}
          {cleanDraw.map((r, i) => (
            <Row key={r.name} me={r.name === meName}>
              <span className={cn(mono, "w-5 text-[13px] text-zinc-500")}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{displayName(r.name)}</span>
              <span className={cn(mono, "text-right font-semibold")}>{fmtPerRace(r.perRace)} <span className="text-xs font-normal text-zinc-500">/race</span></span>
              <span className={cn(mono, "w-12 text-right text-xs text-emerald-200")}>{(r as { chance?: number }).chance ? fmtChance((r as { chance?: number }).chance ?? 0) : ""}</span>
            </Row>
          ))}
        </PrizeCard>
        <PrizeCard
          n={3}
          kind="lottery"
          title="Clean race lottery"
          rule={`One ticket per clean race. Needs ${min}+ races and SR above ${data.rules.lotteryMinSr} when we draw.`}
          amount={amount}
          you={
            <div className="flex flex-col gap-1">
              <span>
                <span className={cn(mono, "text-zinc-100")}>{pot.total}</span> tickets in the pot · {pot.drivers.length} drivers
              </span>
              {p && (
                <span>
                  <span className="font-semibold text-amber-200">You</span> {p.tickets} ticket{p.tickets === 1 ? "" : "s"}
                  {p.inPot
                    ? ` · ${((100 * p.tickets) / Math.max(1, pot.total)).toFixed(1)}% chance`
                    : p.lotteryBlock === "races"
                      ? ` on hold · they count once you reach ${min} races`
                      : p.lotteryBlock === "sr"
                        ? ` on hold · they count once your SR is above ${data.rules.lotteryMinSr}`
                        : ""}
                </span>
              )}
            </div>
          }
        >
          {pot.drivers.length === 0 && <Empty text="No tickets in the pot yet." />}
          {pot.drivers.slice(0, 5).map((r) => (
            <Row key={r.name} me={r.name === meName}>
              <span className="min-w-0 flex-1 truncate font-medium">{displayName(r.name)}</span>
              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-zinc-800">
                <span className="block h-full bg-cyan-400" style={{ width: `${Math.round((100 * r.tickets) / most)}%` }} />
              </span>
              <span className={cn(mono, "w-7 text-right font-semibold")}>{r.tickets}</span>
              <span className="w-12 text-right text-xs text-zinc-500">{((100 * r.tickets) / Math.max(1, pot.total)).toFixed(1)}%</span>
            </Row>
          ))}
        </PrizeCard>
      </div>
    </>
  );
}

function Winner({
  kind,
  title,
  name,
  big,
  small,
  rest,
}: {
  kind: keyof typeof ACCENT;
  title: string;
  name: string | null;
  big: string;
  small: string;
  rest: ReactNode;
}) {
  return (
    <section className={cn(cardClass, "flex flex-col gap-4 ring-1", ACCENT[kind].ring)}>
      <div className="flex items-center justify-between">
        <span className={cn("text-xs font-semibold uppercase tracking-[0.06em]", ACCENT[kind].text)}>{title}</span>
        {name && <span className={cn(mono, "rounded-md bg-amber-400 px-2 py-0.5 text-[13px] font-semibold text-zinc-900")}>Winner</span>}
      </div>
      <div>
        <p className="text-2xl font-bold text-zinc-50">{name ? displayName(name) : "Nobody qualified"}</p>
        {name && (
          <p className="flex items-baseline gap-2.5">
            <span className={cn(mono, "text-3xl font-semibold", ACCENT[kind].text)}>{big}</span>
            <span className="text-[13px] text-zinc-400">{small}</span>
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-3 text-[13px]">{rest}</div>
    </section>
  );
}

function LockedMonth({ month }: { month: PrizeMonth }) {
  const r = month.result!;
  const won = new Set([r.sr?.name, r.clean?.name].filter(Boolean));
  const short = month.label.split(" ")[0].slice(0, 3);
  const end = new Date(new Date(month.end).getTime() - 3_600_000);
  const lastDay = `${end.getDate()} ${short}`;
  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Winner
          kind="sr"
          title="Highest SR"
          name={r.sr?.name ?? null}
          big={r.sr ? r.sr.sr.toFixed(1) : ""}
          small={r.sr ? `SR on ${lastDay} · drawn with a ${fmtChance(r.sr.chance ?? 0)} chance` : ""}
          rest={r.srTop
            .filter((x) => x.name !== r.sr?.name)
            .map((x) => (
              <div key={x.name} className="flex gap-2.5">
                <span className={cn(mono, "w-4 text-zinc-500")}>{r.srTop.indexOf(x) + 1}</span>
                <span className="flex-1">{displayName(x.name)}</span>
                <span className={mono}>{x.sr.toFixed(1)}</span>
                <span className={cn(mono, "w-10 text-right text-zinc-500")}>{x.chance ? fmtChance(x.chance) : ""}</span>
              </div>
            ))}
        />
        <Winner
          kind="clean"
          title="Cleanest month"
          name={r.clean?.name ?? null}
          big={r.clean ? fmtPerRace(r.clean.perRace) : ""}
          small={r.clean ? `points per race · ${r.clean.races} races · drawn with a ${fmtChance(r.clean.chance ?? 0)} chance` : ""}
          rest={r.cleanTop
            .filter((x) => x.name !== r.clean?.name)
            .map((x) => (
              <div key={x.name} className={cn("flex gap-2.5", won.has(x.name) && "text-zinc-500")}>
                <span className={cn(mono, "w-4 text-zinc-500")}>{r.cleanTop.indexOf(x) + 1}</span>
                <span className="flex-1">
                  {displayName(x.name)} {won.has(x.name) && <span className="text-xs">(already won)</span>}
                </span>
                <span className={mono}>{fmtPerRace(x.perRace)}</span>
                <span className={cn(mono, "w-10 text-right text-zinc-500")}>{x.chance ? fmtChance(x.chance) : ""}</span>
              </div>
            ))}
        />
        <Winner
          kind="lottery"
          title="Clean race lottery"
          name={r.lottery?.name ?? null}
          big={r.lottery ? `#${r.lottery.ticket}` : ""}
          small={r.lottery ? `ticket drawn of ${r.lottery.total} · held ${r.lottery.tickets}` : ""}
          rest={
            <>
              {r.draws.filter((d) => d.skipped).map((d) => (
                <span key={d.ticket} className="text-zinc-500">
                  #{d.ticket} was {displayName(d.name)}, who already won: drawn again.
                </span>
              ))}
              <span className="text-zinc-400">
                Drawn live on stream,{" "}
                {new Date(r.drawnAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.
              </span>
              {r.vod && (
                <a href={r.vod} target="_blank" rel="noreferrer" className="text-rose-300 hover:text-rose-200">
                  Watch the draw
                </a>
              )}
            </>
          }
        />
      </div>
      <section className={cardClass}>
        <SectionHeader
          title="Every lottery ticket"
          hint={`${r.pot.total} tickets · ${r.pot.drivers.length} drivers · each clean race is one numbered ticket, so anyone can check the draw`}
        />
        <div className="grid grid-cols-1 gap-x-7 sm:grid-cols-2 lg:grid-cols-3">
          {r.pot.drivers.map((d) => {
            const win = d.name === r.lottery?.name;
            return (
              <div
                key={d.name}
                className={cn("flex items-center gap-3 border-b border-white/[0.05] px-1.5 py-2 text-[13px]", win && "font-semibold text-cyan-300")}
              >
                <span className="min-w-0 flex-1 truncate">{displayName(d.name)}</span>
                <span className={cn(mono, "text-xs text-zinc-500")}>
                  #{d.from}
                  {d.to > d.from ? `–${d.to}` : ""}
                </span>
                <span className={cn(mono, "w-7 text-right font-semibold")}>{d.tickets}</span>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function PastWinners({ data }: { data: PrizeData }) {
  const done = data.months.filter((m) => m.result);
  if (!done.length) return null;
  return (
    <section className={cardClass}>
      <SectionHeader title="Past winners" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead>
            <tr className="text-left text-zinc-400">
              <th className="px-1.5 py-2 font-medium">Month</th>
              <th className="px-1.5 py-2 font-medium">Highest SR</th>
              <th className="px-1.5 py-2 font-medium">Cleanest month</th>
              <th className="px-1.5 py-2 font-medium">Lottery</th>
            </tr>
          </thead>
          <tbody>
            {done.map((m) => (
              <tr key={m.key} className="border-t border-white/[0.06]">
                <td className="px-1.5 py-2.5 font-semibold">
                  {m.label}
                  {m.test && <span className="ml-1.5 text-xs font-normal text-zinc-500">(test)</span>}
                </td>
                <td className="px-1.5 py-2.5">{m.result?.sr ? displayName(m.result.sr.name) : "–"}</td>
                <td className="px-1.5 py-2.5">{m.result?.clean ? displayName(m.result.clean.name) : "–"}</td>
                <td className="px-1.5 py-2.5">{m.result?.lottery ? displayName(m.result.lottery.name) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Rules({ data }: { data: PrizeData }) {
  const min = data.rules.minRaces;
  const items: [string, string][] = [
    ["Who can win", `Every driver with their name shown, ${min}+ races that month and SR above ${data.rules.lotteryMinSr}. Hidden names, GreMi and test races don't count.`],
    ["How the draws work", `Prizes 1 and 2 are drawn among the top ${data.rules.drawTop ?? 5}: the better your number, the bigger your chance. The % next to each name is that chance.`],
    ["One prize per driver", `We draw prize 1, then prize 2, then the lottery. A winner is left out of the next draws: the next driver moves into the top ${data.rules.drawTop ?? 5}, and their lottery tickets are drawn again.`],
    ["What is a clean race?", "No contact you were to blame for and no track limit penalty. A DNF only counts when another driver was to blame for the damage."],
    ["Why only this month?", "Prize 2 starts at zero every month, so a clean month always counts, whatever your SR."],
    ["Ties", "When two drivers have the same number, the one with more races that month ranks higher."],
    ["The draw", "Once every race of the month is judged, GreMi draws all three prizes live on stream. Winners are contacted on Discord."],
  ];
  return (
    <section className={cn(cardClass, "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3")}>
      {items.map(([t, x]) => (
        <div key={t}>
          <h3 className="text-sm font-semibold text-zinc-100">{t}</h3>
          <p className="text-[13px] leading-relaxed text-zinc-400">{x}</p>
        </div>
      ))}
    </section>
  );
}

export function PrizesPage() {
  const { league } = useTelemetry();
  const [params, setParams] = useSearchParams();
  const data = league?.prizesData ?? null;
  if (!league) return null;
  if (!data || data.months.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-zinc-500">The prize standings aren&apos;t available yet.</div>
    );
  }
  const shown = data.months.slice(0, 4);
  // A new month without races yet: show the month that just ended until the first race
  const first = shown[0].races === 0 && shown[1] ? shown[1] : shown[0];
  const month = shown.find((m) => m.key === params.get("month")) ?? first;
  const [sy, sm] = data.rules.start.split("-").map(Number);
  const startLabel = new Date(Date.UTC(sy, sm - 1, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const status =
    month.status === "live"
      ? timeLeft(month.end)
      : month.status === "ended"
        ? "Month over · winners drawn live on stream soon"
        : "Winners drawn";
  return (
    <PageFrame className="space-y-6">
      <PageHeader
        icon={Trophy}
        eyebrow="Drivers"
        title="Clean driving prizes"
        description={`${month.label} · 3 prizes of €${data.rules.amount} · ${
          month.status === "locked" ? `${month.races} races · ${month.drivers} drivers` : "live standings, updated after every race"
        }`}
        meta={status}
        action={
          shown.length > 1 ? (
            <SegmentedControl
              value={month.key}
              onChange={(k) => setParams(k === first.key ? {} : { month: k })}
              ariaLabel="Month"
              options={shown.map((m) => ({
                value: m.key,
                label: `${m.label.split(" ")[0]}${m.status === "live" ? " · live" : m.test ? " · test" : ""}`,
              }))}
            />
          ) : undefined
        }
      />
      {month.test && (
        <p className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-100 ring-1 ring-inset ring-amber-400/20">
          {month.label} is a test month: the standings show how the prizes work, but no prizes are paid out. The real prizes
          start in {startLabel}.
        </p>
      )}
      {month.result ? <LockedMonth month={month} /> : <LiveMonth data={data} month={month} me={league.selectedDriver} />}
      <Rules data={data} />
      <PastWinners data={data} />
    </PageFrame>
  );
}
