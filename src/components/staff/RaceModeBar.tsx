// The race mode switch of the GridMi app (GreMi, 22 Dec 2026): "Normal races" or "Christmas races".
// Always in view under the header. Saved in races/corrections.json, so it stays as it is until it is
// switched again, also after a restart; every session saved from then on runs in that mode.
import { Flag, Loader2, TreePine } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { currentMode, editsReady, readChanges, saveChange, type RaceMode } from "../../league/appEdits";
import { cn } from "../../utils/cn";

const OPTIONS = [
  { mode: "normal", label: "Normal races", icon: Flag, on: "bg-zinc-100 text-zinc-900" },
  { mode: "christmas", label: "Christmas races", icon: TreePine, on: "bg-emerald-500 text-emerald-950" },
] as const;

export function RaceModeBar() {
  const [mode, setMode] = useState<RaceMode | null>(null); // null: not known yet
  const [saving, setSaving] = useState<RaceMode | null>(null);
  const [error, setError] = useState("");

  const read = useCallback(async () => {
    if (!editsReady()) return false; // PC access not granted yet
    try {
      setMode(currentMode(await readChanges()));
      setError("");
      return true;
    } catch (e) {
      setError(`Couldn't read the race mode: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  }, []);
  useEffect(() => {
    let timer = 0;
    let alive = true;
    const attempt = async () => {
      if (!(await read()) && alive) timer = window.setTimeout(attempt, editsReady() ? 15_000 : 1_000);
    };
    void attempt();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [read]);

  const pick = async (next: RaceMode) => {
    if (saving || mode === null || next === mode) return;
    setSaving(next);
    setError("");
    try {
      await saveChange({ type: "mode", mode: next, reason: "Race mode switched in GridMi" });
      setMode(next);
    } catch (e) {
      setError(`Not switched: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSaving(null);
    }
  };

  const christmas = mode === "christmas";
  return (
    <div
      className={cn(
        "flex min-h-11 shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b px-4 py-1.5 text-sm",
        christmas ? "border-emerald-400/30 bg-emerald-950 text-emerald-100" : "border-white/[0.07] bg-[#120d11] text-zinc-400",
      )}
    >
      <div role="radiogroup" aria-label="Race mode" className="flex gap-1 rounded-xl bg-black/35 p-1">
        {OPTIONS.map(({ mode: m, label, icon: Icon, on }) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            disabled={mode === null || saving !== null}
            onClick={() => void pick(m)}
            className={cn(
              "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/70",
              mode === m ? on : "text-zinc-400 hover:text-white disabled:hover:text-zinc-400",
            )}
          >
            {saving === m ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Icon className="size-4" aria-hidden="true" />}
            {label}
          </button>
        ))}
      </div>
      <span aria-live="polite" className={error ? "text-rose-300" : undefined}>
        {error ||
          (mode === null
            ? "Reading the race mode…"
            : christmas
              ? "New races are for fun: no SR, points or standings"
              : "New races count for SR, points and standings")}
      </span>
    </div>
  );
}
