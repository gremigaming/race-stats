// Edit a race (GreMi, 16 Dec 2026; GridMi Claude app only): results (position, status, time penalty),
// every safety rating item (incident points), penalties by hand, lobby kicks, and the change log with
// undo. Saved to races/corrections.json (src/league/appEdits.ts); the site and app update after the
// next build, about 2 minutes.
import { PencilLine, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cardClass, interactiveFocusClass } from "../components/Card";
import { PageFrame } from "../components/ui/PageFrame";
import { PageHeader } from "../components/ui/PageHeader";
import { useTelemetry } from "../context/TelemetryContext";
import { canEdit, describe, editsReady, handMode, readChanges, saveChange, undoChange, type Change, type RaceMode } from "../league/appEdits";
import { srNum, type SafetyItem } from "../league/safety";

const input =
  "rounded-lg bg-zinc-950/70 px-2.5 py-1.5 text-sm text-white ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-red-500/60";
const button = `rounded-lg px-3 py-1.5 text-sm font-medium ${interactiveFocusClass}`;
const primary = `${button} bg-red-600 text-white hover:bg-red-500 disabled:opacity-40`;
const quiet = `${button} bg-white/[0.06] text-zinc-200 hover:bg-white/[0.1] disabled:opacity-40`;

const titleOf = (file: string) => {
  const m = file.match(/^(Race|.*?Qualifying)_(?:\d+_)?(.+?)_(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)/);
  if (!m) return file;
  return `${m[2].replace(/_/g, " ")} ${m[1] === "Race" ? "race" : "qualifying"} · ${m[5]}-${m[4]} ${m[6]}:${m[7]}`;
};
const dayOf = (file: string) => {
  const m = file.match(/_(\d{4})_(\d\d)_(\d\d)_/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
};

/** One edit form row: a value, a reason, Save. */
function useSaver(onSaved: () => void) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = useCallback(
    async (fn: () => Promise<unknown>, okText: string) => {
      setBusy(true);
      setMsg(null);
      try {
        await fn();
        setMsg({ ok: true, text: okText });
        onSaved();
      } catch (e) {
        setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
      } finally {
        setBusy(false);
      }
    },
    [onSaved],
  );
  return { busy, msg, run };
}

function Msg({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return null;
  return <span className={`text-sm ${msg.ok ? "text-emerald-300" : "text-rose-300"}`}>{msg.text}</span>;
}

const SAVED = "Saved. GridMi and the site update in about 2 minutes.";

export function EditRacePage() {
  const { league } = useTelemetry();
  const [params, setParams] = useSearchParams();
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const reload = useCallback(() => {
    readChanges()
      .then((c) => (setChanges(c), setLoadErr("")))
      .catch((e) => setLoadErr(String(e?.message ?? e)));
  }, []);
  useEffect(() => {
    const t = window.setTimeout(reload, 300);
    return () => window.clearTimeout(t);
  }, [reload]);

  const files = useMemo(
    () =>
      [...(league?.allRaces ?? []), ...(league?.christmasRaces ?? [])]
        .map((r) => r.file)
        .filter((f) => /^Race_|Qualifying_/.test(f))
        .sort((a, b) => (dayOf(b) + b.slice(-13)).localeCompare(dayOf(a) + a.slice(-13))),
    [league?.allRaces, league?.christmasRaces],
  );
  const file = params.get("file") && files.includes(params.get("file")!) ? params.get("file")! : files[0];
  const race = league && [...league.allRaces, ...league.christmasRaces].find((r) => r.file === file);
  const christmas = useMemo(() => new Set(league?.christmasRaces.map((r) => r.file)), [league?.christmasRaces]);

  if (!league) return null;
  if (!canEdit()) return <div className="p-8 text-zinc-400">Editing is only available in the GridMi app.</div>;
  if (!race || !file) return <div className="p-8 text-zinc-400">No races yet.</div>;

  const cars = [...race.session["classification-data"]]
    .filter((c) => c["driver-name"])
    .sort((a, b) => (a["final-classification"]?.position ?? 99) - (b["final-classification"]?.position ?? 99));
  const items: { driver: string; car: number; item: SafetyItem }[] = [];
  for (const d of league.safetyData?.drivers ?? []) {
    for (const s of d.sessions) {
      if (s.file !== file) continue;
      for (const it of s.items) {
        const car = Number(it.id?.split("|")[1]);
        if (it.id && Number.isFinite(car) && it.cat !== "stream") items.push({ driver: d.name, car, item: it });
      }
    }
  }
  items.sort((a, b) => (a.item.lap ?? 0) - (b.item.lap ?? 0) || a.driver.localeCompare(b.driver));
  const mine = (changes ?? []).filter((c) => c.file === file || c.files?.includes(file) || c.cars?.some((x) => x.file === file)).reverse();

  return (
    <PageFrame className="space-y-6">
      <PageHeader
        icon={PencilLine}
        eyebrow="Staff"
        title="Edit race"
        description={titleOf(file)}
        meta="Every change needs a reason and shows in the log below, where you can undo it."
        action={
          <select className={input} value={file} onChange={(e) => setParams({ file: e.target.value })} aria-label="Race">
            {files.slice(0, 120).map((f) => (
              <option key={f} value={f}>
                {titleOf(f)}
                {christmas.has(f) ? " · Christmas" : ""}
              </option>
            ))}
          </select>
        }
      />
      {!editsReady() && (
        <p className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-100 ring-1 ring-inset ring-amber-400/20">
          Saving needs the GridMi app with PC access allowed, and the race uploader set up on this PC (its GitHub key is used).
        </p>
      )}
      {loadErr && <p className="text-sm text-rose-300">Couldn&apos;t read the change log: {loadErr}</p>}

      <Mode key={file} file={file} files={files} published={christmas} changes={changes} onSaved={reload} />
      <Results file={file} cars={cars} onSaved={reload} />
      <Items file={file} items={items} onSaved={reload} />
      <AddPenalty file={file} cars={cars} onSaved={reload} />
      <Log changes={changes} mine={mine} onSaved={reload} />
    </PageFrame>
  );
}

const stampOf = (file: string) => file.match(/(\d{4}_\d\d_\d\d_\d\d_\d\d_\d\d)\.json$/)?.[1] ?? "";
const timeOf = (file: string) => {
  const p = stampOf(file).split("_").map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2], p[3], p[4], p[5]);
};
const trackOf = (file: string) =>
  file.replace(/^(Race|.*?Qualifying)_(\d+_)?/, "").replace(/(_Just_in_case)?(_\d{4}(_\d\d){5})\.json$/, "");
/** A race and the qualifying before it (same track, saved in the hour before): they always share a mode. */
function withQualifying(file: string, files: string[]) {
  const races = files.filter((f) => f.startsWith("Race_"));
  const quali = (race: string) =>
    files.filter((f) => !f.startsWith("Race_") && trackOf(f) === trackOf(race) && timeOf(race) > timeOf(f) && timeOf(race) - timeOf(f) < 3_600_000);
  if (file.startsWith("Race_")) return [file, ...quali(file)];
  const race = races.filter((r) => quali(r).includes(file)).sort((a, b) => timeOf(a) - timeOf(b))[0];
  return race ? [race, ...quali(race)] : [file];
}

/** Normal or Christmas, changed afterwards: for when the switch at the top was forgotten. */
function Mode({ file, files, published, changes, onSaved }: { file: string; files: string[]; published: Set<string>; changes: Change[] | null; onSaved: () => void }) {
  const { busy, msg, run } = useSaver(onSaved);
  const live = (f: string): RaceMode => (published.has(f) ? "christmas" : "normal");
  const modeOf = (f: string) => handMode(changes ?? [], f) ?? live(f);
  const mode = modeOf(file);
  const next: RaceMode = mode === "christmas" ? "normal" : "christmas";
  const one = withQualifying(file, files);
  const day = files.filter((f) => dayOf(f) === dayOf(file));
  const name = (m: RaceMode) => (m === "christmas" ? "Christmas" : "normal");
  const save = (list: string[]) => run(() => saveChange({ type: "race-mode", mode: next, files: list, reason: "Race mode changed afterwards" }), SAVED);
  return (
    <section className={cardClass}>
      <h2 className="mb-1 text-base font-semibold text-white">Race mode: {mode === "christmas" ? "Christmas race" : "normal race"}</h2>
      <p className="mb-3 text-sm text-zinc-400">
        {mode === "christmas"
          ? "For fun: in the session history, but not in SR, points, standings or rankings."
          : "Counts for SR, points, standings and rankings."}
        {mode !== live(file) && " Being worked out now, about 2 minutes."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primary} disabled={busy || changes === null} onClick={() => save(one)}>
          Set this race{one.length > 1 ? " and its qualifying" : ""} to {name(next)}
        </button>
        {day.length > one.length && (
          <button type="button" className={quiet} disabled={busy || changes === null} onClick={() => save(day)}>
            Set the whole day to {name(next)} ({day.length} sessions)
          </button>
        )}
        <Msg msg={msg} />
      </div>
    </section>
  );
}

type Car = { index: number; "driver-name": string; "final-classification": { position: number; "result-status": string; "total-race-time-str": string; "penalties-time": number } | null };

function Results({ file, cars, onSaved }: { file: string; cars: Car[]; onSaved: () => void }) {
  const isRace = file.startsWith("Race_");
  return (
    <section className={cardClass}>
      <h2 className="mb-3 text-base font-semibold text-white">Results</h2>
      <div className="space-y-1.5">
        {cars.map((c) => (
          <ResultRow key={c.index} file={file} car={c} isRace={isRace} onSaved={onSaved} />
        ))}
      </div>
    </section>
  );
}

function ResultRow({ file, car, isRace, onSaved }: { file: string; car: Car; isRace: boolean; onSaved: () => void }) {
  const fc = car["final-classification"];
  const [kind, setKind] = useState<"time" | "position" | "status">("time");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const { busy, msg, run } = useSaver(onSaved);
  const save = () =>
    run(
      () =>
        saveChange({
          type: "result",
          file,
          car: car.index,
          driver: car["driver-name"],
          kind,
          value: kind === "status" ? value || "DISQUALIFIED" : Number(value),
          reason,
        }),
      SAVED,
    );
  return (
    <div className="rounded-lg bg-white/[0.03] px-3 py-2">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="w-8 tabular-nums text-zinc-400">P{fc?.position ?? "?"}</span>
        <span className="min-w-0 flex-1 truncate text-zinc-100">{car["driver-name"]}</span>
        <span className="text-zinc-500">{fc?.["result-status"]?.replace(/_/g, " ").toLowerCase()}</span>
        {fc && fc["penalties-time"] > 0 && <span className="text-amber-200">+{fc["penalties-time"]} s</span>}
        <button type="button" className={quiet} onClick={() => setOpen(!open)}>
          {open ? "Close" : "Change"}
        </button>
      </div>
      {open && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <select className={input} value={kind} onChange={(e) => (setKind(e.target.value as typeof kind), setValue(""))} aria-label="What to change">
            {isRace && <option value="time">Time penalty</option>}
            <option value="position">Position</option>
            <option value="status">Status</option>
          </select>
          {kind === "status" ? (
            <select className={input} value={value || "DISQUALIFIED"} onChange={(e) => setValue(e.target.value)} aria-label="Status">
              <option value="DISQUALIFIED">Disqualified</option>
              <option value="DID_NOT_FINISH">Did not finish</option>
              <option value="FINISHED">Finished</option>
            </select>
          ) : (
            <input
              className={`${input} w-24`}
              type="number"
              min={1}
              max={kind === "time" ? 300 : 30}
              placeholder={kind === "time" ? "seconds" : "P"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
          <input className={`${input} min-w-48 flex-1`} placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="button" className={primary} disabled={busy || !reason.trim() || (kind !== "status" && !value)} onClick={save}>
            {busy ? "Saving…" : "Save"}
          </button>
          <Msg msg={msg} />
        </div>
      )}
    </div>
  );
}

function Items({ file, items, onSaved }: { file: string; items: { driver: string; car: number; item: SafetyItem }[]; onSaved: () => void }) {
  return (
    <section className={cardClass}>
      <h2 className="mb-1 text-base font-semibold text-white">Safety rating items</h2>
      <p className="mb-3 text-sm text-zinc-400">Penalties of this session. Set the points (0 clears a penalty). Bonuses are below.</p>
      {items.length === 0 ? (
        <p className="text-sm text-zinc-400">No items for this session.</p>
      ) : (
        <>
          <div className="space-y-1.5">
            {items
              .filter((x) => x.item.pts < 0 || x.item.staff)
              .map((x) => (
                <ItemRow key={x.item.id} file={file} {...x} onSaved={onSaved} />
              ))}
            {!items.some((x) => x.item.pts < 0 || x.item.staff) && <p className="text-sm text-zinc-400">No penalties in this session.</p>}
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-200">
              Bonuses ({items.filter((x) => !(x.item.pts < 0 || x.item.staff)).length})
            </summary>
            <div className="mt-2 space-y-1.5">
              {items
                .filter((x) => !(x.item.pts < 0 || x.item.staff))
                .map((x) => (
                  <ItemRow key={x.item.id} file={file} {...x} onSaved={onSaved} />
                ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}

function ItemRow({ file, driver, car, item, onSaved }: { file: string; driver: string; car: number; item: SafetyItem; onSaved: () => void }) {
  const [pts, setPts] = useState(String(item.pts));
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const { busy, msg, run } = useSaver(onSaved);
  const save = () =>
    run(
      () =>
        saveChange({
          id: item.id!,
          type: "incident",
          file,
          driver,
          car,
          pts: Number(pts),
          was: item.orig ?? item.pts,
          text: item.text.slice(0, 120),
          ...(item.lap ? { lap: item.lap } : {}),
          ...(item.inc ? { inc: item.inc } : {}),
          reason,
        }),
      SAVED,
    );
  return (
    <div className="rounded-lg bg-white/[0.03] px-3 py-2">
      <div className="flex flex-wrap items-start gap-3 text-sm">
        <span className="w-12 shrink-0 text-zinc-500">{item.lap ? `Lap ${item.lap}` : ""}</span>
        <span className="w-36 shrink-0 truncate text-zinc-100">{driver}</span>
        <span className="min-w-0 flex-1 text-zinc-300">
          {item.text}
          {item.staff && <span className="ml-2 rounded bg-sky-400/10 px-1.5 py-0.5 text-xs text-sky-200">changed: {item.staff}</span>}
        </span>
        <span className={`shrink-0 tabular-nums ${item.pts < 0 ? "text-rose-200" : "text-emerald-200"}`}>{srNum(item.pts)}</span>
        <button type="button" className={quiet} onClick={() => setOpen(!open)}>
          {open ? "Close" : "Change"}
        </button>
      </div>
      {open && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input className={`${input} w-24`} type="number" step={0.5} min={-50} max={10} value={pts} onChange={(e) => setPts(e.target.value)} aria-label="Points" />
          <button type="button" className={quiet} onClick={() => setPts("0")}>
            Clear
          </button>
          <input className={`${input} min-w-48 flex-1`} placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="button" className={primary} disabled={busy || !reason.trim() || pts === "" || Number(pts) === item.pts} onClick={save}>
            {busy ? "Saving…" : "Save"}
          </button>
          <Msg msg={msg} />
        </div>
      )}
    </div>
  );
}

function AddPenalty({ file, cars, onSaved }: { file: string; cars: Car[]; onSaved: () => void }) {
  const [car, setCar] = useState<number | "">("");
  const [what, setWhat] = useState<"add" | "kick">("add");
  const [pts, setPts] = useState("-3");
  const [text, setText] = useState("");
  const [lap, setLap] = useState("");
  const [reason, setReason] = useState("");
  const { busy, msg, run } = useSaver(onSaved);
  const driver = cars.find((c) => c.index === car)?.["driver-name"] ?? "";
  const save = () =>
    run(
      () =>
        what === "kick"
          ? saveChange({ type: "kick", day: dayOf(file), driver, cars: [{ file, car: Number(car) }], reason })
          : saveChange({ type: "add", file, car: Number(car), driver, pts: Number(pts), text: text.trim() || "Staff decision", ...(lap ? { lap: Number(lap) } : {}), reason }),
      SAVED,
    );
  return (
    <section className={cardClass}>
      <h2 className="mb-3 text-base font-semibold text-white">Penalty, bonus or lobby kick by hand</h2>
      <div className="flex flex-wrap items-center gap-2">
        <select className={input} value={what} onChange={(e) => setWhat(e.target.value as typeof what)} aria-label="What">
          <option value="add">Points</option>
          <option value="kick">Lobby kick</option>
        </select>
        <select className={input} value={car} onChange={(e) => setCar(e.target.value === "" ? "" : Number(e.target.value))} aria-label="Driver">
          <option value="">Driver…</option>
          {cars.map((c) => (
            <option key={c.index} value={c.index}>
              {c["driver-name"]}
            </option>
          ))}
        </select>
        {what === "add" && (
          <>
            <input className={`${input} w-20`} type="number" step={0.5} min={-50} max={10} value={pts} onChange={(e) => setPts(e.target.value)} aria-label="Points" />
            <input className={`${input} w-20`} type="number" min={1} max={99} placeholder="Lap" value={lap} onChange={(e) => setLap(e.target.value)} />
            <input className={`${input} min-w-40 flex-1`} placeholder="What it is for (shown on the site)" value={text} onChange={(e) => setText(e.target.value)} />
          </>
        )}
        <input className={`${input} min-w-48 flex-1`} placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button type="button" className={primary} disabled={busy || car === "" || !reason.trim()} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
        <Msg msg={msg} />
      </div>
    </section>
  );
}

function Log({ changes, mine, onSaved }: { changes: Change[] | null; mine: Change[]; onSaved: () => void }) {
  return (
    <section className={cardClass}>
      <h2 className="mb-3 text-base font-semibold text-white">Changes to this race</h2>
      {changes === null ? (
        <p className="text-sm text-zinc-400">Loading…</p>
      ) : mine.length === 0 ? (
        <p className="text-sm text-zinc-400">No changes yet.</p>
      ) : (
        <div className="space-y-1.5">
          {mine.map((c) => (
            <LogRow key={c.id + c.at} c={c} onSaved={onSaved} />
          ))}
        </div>
      )}
    </section>
  );
}

function LogRow({ c, onSaved }: { c: Change; onSaved: () => void }) {
  const { busy, msg, run } = useSaver(onSaved);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
      <span className="w-28 shrink-0 text-zinc-500">{c.at?.slice(0, 16).replace("T", " ")}</span>
      <span className="min-w-0 flex-1 text-zinc-200">
        {describe(c)}
        <span className="block text-zinc-500">{c.reason}</span>
      </span>
      <button type="button" className={quiet} disabled={busy} onClick={() => run(() => undoChange(c), "Undone. Updates in about 2 minutes.")}>
        <RotateCcw className="mr-1 inline size-3.5" />
        Undo
      </button>
      <Msg msg={msg} />
    </div>
  );
}
