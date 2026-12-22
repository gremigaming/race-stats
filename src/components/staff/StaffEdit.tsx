// Inline staff editing (GreMi, 16 Dec 2026): a small pencil next to a value on the page where it is
// shown (results, SR items, incidents) opens a dialog to change it. GridMi Claude app only; saved to
// races/corrections.json (src/league/appEdits.ts), visible after the next build (~2 minutes).
import { Pencil } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTelemetry } from "../../context/TelemetryContext";
import { canEdit, saveChange } from "../../league/appEdits";
import { srNum, type SafetyItem } from "../../league/safety";
import type { TelemetrySession } from "../../types/telemetry";
import { cn } from "../../utils/cn";
import { Modal } from "../ui/Modal";

const input =
  "w-full rounded-lg bg-zinc-950/70 px-3 py-2 text-sm text-white ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-red-500/60";
const SAVED = "Saved. It shows here after the next update, in about 2 minutes.";

/** The pencil: only in the app. */
export function EditPencil({ onClick, label, className }: { onClick: () => void; label: string; className?: string }) {
  if (!canEdit()) return null;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60",
        className,
      )}
    >
      <Pencil className="size-3.5" />
    </button>
  );
}

function Dialog({
  title,
  sub,
  onClose,
  canSave,
  save,
  children,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  canSave: boolean;
  save: (reason: string) => Promise<unknown>;
  children: ReactNode;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <Modal onClose={onClose} className="w-[min(30rem,calc(100vw-2rem))]">
      {(close) => (
        <div className="space-y-4 p-5 text-left" onClick={(e) => e.stopPropagation()}>
          <div>
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            {sub && <p className="mt-1 text-sm text-zinc-400">{sub}</p>}
          </div>
          {children}
          <label className="flex flex-col gap-1 text-sm text-zinc-300">
            Reason (shown in the change log)
            <input className={input} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Reviewed the replay: no contact" />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || !canSave || !reason.trim()}
              onClick={async () => {
                setBusy(true);
                setMsg(null);
                try {
                  await save(reason);
                  setMsg({ ok: true, text: SAVED });
                  window.setTimeout(close, 1800);
                } catch (e) {
                  setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
                } finally {
                  setBusy(false);
                }
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-40"
            >
              {busy ? "Saving…" : "Save"}
            </button>
            <button type="button" onClick={close} className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-700">
              Cancel
            </button>
          </div>
          {msg && <p className={`text-sm ${msg.ok ? "text-emerald-300" : "text-rose-300"}`}>{msg.text}</p>}
        </div>
      )}
    </Modal>
  );
}

/** Change the points of one SR item (incident, track limits, bonus) right where it is shown. */
export function EditItemPoints({ item, driver, className }: { item: SafetyItem | null | undefined; driver: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pts, setPts] = useState("");
  if (!canEdit() || !item?.id) return null;
  const [file, carText] = item.id.split("|");
  const car = Number(carText);
  if (!file || !Number.isFinite(car)) return null;
  return (
    <>
      <EditPencil className={className} label={`Change ${driver}'s points`} onClick={() => (setPts(String(item.pts)), setOpen(true))} />
      {open && (
        <Dialog
          title={`Points for ${driver}`}
          sub={`${item.lap ? `Lap ${item.lap} · ` : ""}${item.text}`}
          onClose={() => setOpen(false)}
          canSave={pts !== "" && Number(pts) !== item.pts}
          save={(reason) =>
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
            })
          }
        >
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1 text-sm text-zinc-300">
              Points (now {srNum(item.pts)}{item.orig != null ? `, was ${srNum(item.orig)} before staff` : ""})
              <input className={input} type="number" step={0.5} min={-50} max={10} value={pts} onChange={(e) => setPts(e.target.value)} />
            </label>
            <button type="button" onClick={() => setPts("0")} className="rounded-lg bg-zinc-800 px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-700">
              No penalty
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Add a penalty or bonus for a driver in a session (e.g. a driver the steward didn't blame). */
export function AddPoints({ file, car, driver, lap, about, className }: { file: string; car: number; driver: string; lap?: number | null; about?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [pts, setPts] = useState("-3");
  const [text, setText] = useState(about ?? "");
  if (!canEdit()) return null;
  return (
    <>
      <EditPencil className={className} label={`Give ${driver} a penalty`} onClick={() => setOpen(true)} />
      {open && (
        <Dialog title={`Penalty for ${driver}`} sub={about} onClose={() => setOpen(false)} canSave={pts !== ""} save={(reason) =>
          saveChange({ type: "add", file, car, driver, pts: Number(pts), text: text.trim() || "Staff decision", ...(lap ? { lap } : {}), reason })
        }>
          <label className="flex flex-col gap-1 text-sm text-zinc-300">
            Points (negative is a penalty)
            <input className={input} type="number" step={0.5} min={-50} max={10} value={pts} onChange={(e) => setPts(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-zinc-300">
            What drivers see on the site
            <input className={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Staff decision" />
          </label>
        </Dialog>
      )}
    </>
  );
}

/** The league race file of a session object (the app's sessions come from the league data). */
export function useFileOf(session: TelemetrySession | null | undefined): string | null {
  const { league } = useTelemetry();
  if (!session || !league) return null;
  const all = [...league.allRaces, ...league.christmasRaces];
  const same = all.find((r) => r.session === session);
  if (same) return same.file;
  // a copy of the session (the session page loads it on its own): match the game's session uid and save time
  const uid = session.debug?.["session-uid"];
  const name = session.debug?.["file-name"];
  return (
    all.find(
      (r) => (name && r.file === name) || (uid != null && r.session.debug?.["session-uid"] === uid && r.session.debug?.timestamp === session.debug?.timestamp),
    )?.file ?? null
  );
}

/** Change a result (position, time penalty, status) in the results table. */
export function EditResult({ session, name, className }: { session: TelemetrySession; name: string; className?: string }) {
  const file = useFileOf(session);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"position" | "time" | "status">("time");
  const [value, setValue] = useState("");
  if (!canEdit() || !file) return null;
  const car = session["classification-data"].find((d) => d["driver-name"] === name);
  if (!car) return null;
  const fc = car["final-classification"];
  const isRace = file.startsWith("Race_");
  return (
    <>
      <EditPencil className={className} label={`Change ${name}'s result`} onClick={() => (setKind(isRace ? "time" : "position"), setValue(""), setOpen(true))} />
      {open && (
        <Dialog
          title={`Result of ${name}`}
          sub={fc ? `P${fc.position} · ${fc["result-status"].replace(/_/g, " ").toLowerCase()}${fc["penalties-time"] ? ` · +${fc["penalties-time"]} s` : ""}` : undefined}
          onClose={() => setOpen(false)}
          canSave={kind === "status" || value !== ""}
          save={(reason) =>
            saveChange({ type: "result", file, car: car.index, driver: name, kind, value: kind === "status" ? value || "DISQUALIFIED" : Number(value), reason })
          }
        >
          <div className="flex gap-2">
            {(isRace ? (["time", "position", "status"] as const) : (["position", "status"] as const)).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => (setKind(k), setValue(""))}
                className={cn("rounded-lg px-3 py-1.5 text-sm", kind === k ? "bg-red-600 text-white" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700")}
              >
                {k === "time" ? "Time penalty" : k === "position" ? "Position" : "Status"}
              </button>
            ))}
          </div>
          {kind === "status" ? (
            <select className={input} value={value || "DISQUALIFIED"} onChange={(e) => setValue(e.target.value)}>
              <option value="DISQUALIFIED">Disqualified</option>
              <option value="DID_NOT_FINISH">Did not finish</option>
              <option value="FINISHED">Finished</option>
            </select>
          ) : (
            <input
              className={input}
              type="number"
              min={1}
              max={kind === "time" ? 300 : 30}
              placeholder={kind === "time" ? "Seconds added to the race time" : "New finishing position"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
