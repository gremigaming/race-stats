// AI steward rules (GreMi, 16 Dec 2026; GridMi Claude app only): GreMi's own rulings the AI steward
// follows on every race (scripts/ai_steward/brief/gremi-general-rules.json, read by STEWARD.md and
// LIVE.md). Read, change, add or remove them here; the next steward run uses them.
import { BookOpenCheck, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { cardClass } from "../components/Card";
import { PageFrame } from "../components/ui/PageFrame";
import { PageHeader } from "../components/ui/PageHeader";
import { canEdit, editsReady, readRules, saveRules, stamp, type StewardRule } from "../league/appEdits";

const input =
  "w-full rounded-lg bg-zinc-950/70 px-3 py-2 text-sm text-white ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-red-500/60";
const red = "rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-40";
const grey = "rounded-lg bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-40";

export function StewardRulesPage() {
  const [rules, setRules] = useState<StewardRule[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const load = useCallback(() => {
    readRules()
      .then((r) => (setRules(r), setErr("")))
      .catch((e) => setErr(String(e?.message ?? e)));
  }, []);
  useEffect(() => {
    const t = window.setTimeout(load, 300);
    return () => window.clearTimeout(t);
  }, [load]);
  const shown = useMemo(() => {
    const list = (rules ?? []).map((r, i) => ({ r, i }));
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter(({ r }) => words.every((w) => `${r.q} ${r.answer}`.toLowerCase().includes(w))).reverse();
  }, [rules, q]);

  if (!canEdit()) return <div className="p-8 text-zinc-400">The steward rules can be edited in the GridMi app.</div>;
  return (
    <PageFrame className="space-y-6">
      <PageHeader
        icon={BookOpenCheck}
        eyebrow="Staff"
        title="AI steward rules"
        description="Your rulings the AI steward follows when it judges incidents. Change one and the next race is judged with it."
        meta={rules ? `${rules.length} rules` : "Loading…"}
      />
      {!editsReady() && (
        <p className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-100 ring-1 ring-inset ring-amber-400/20">
          Reading and saving the rules needs the GridMi app with PC access allowed and the race uploader set up.
        </p>
      )}
      {err && <p className="text-sm text-rose-300">Couldn&apos;t load the rules: {err}</p>}
      <NewRule onSaved={load} />
      <input className={input} placeholder="Search the rules (e.g. divebomb, blue flag, rejoin)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="space-y-3">
        {shown.map(({ r, i }) => (
          <Rule key={`${i}-${r.q.slice(0, 20)}`} rule={r} index={i} onSaved={load} />
        ))}
      </div>
    </PageFrame>
  );
}

function NewRule({ onSaved }: { onSaved: () => void }) {
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <section className={cardClass}>
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-white">
        <Plus className="size-4 text-rose-400" /> New rule
      </h2>
      <div className="space-y-2">
        <input className={input} placeholder="The situation, e.g. Divebomb into T1 on lap 1" value={q} onChange={(e) => setQ(e.target.value)} />
        <textarea className={`${input} min-h-20`} placeholder="Your ruling, e.g. Always the attacker's fault, at least severity 5" value={a} onChange={(e) => setA(e.target.value)} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            className={red}
            disabled={busy || !q.trim() || !a.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await saveRules((rules) => void rules.push({ q: q.trim(), answer: a.trim(), ...stamp() }), `steward rule: ${q.trim()}`);
                setQ("");
                setA("");
                setMsg("Added. The steward uses it from the next race.");
                onSaved();
              } catch (e) {
                setMsg(`Not saved: ${e instanceof Error ? e.message : e}`);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Add rule"}
          </button>
          {msg && <span className="text-sm text-zinc-300">{msg}</span>}
        </div>
      </div>
    </section>
  );
}

function Rule({ rule, index, onSaved }: { rule: StewardRule; index: number; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [answer, setAnswer] = useState(rule.answer);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  // the rule is found again by its text, so a rule someone else added in between is never hit
  const change = (fn: (rules: StewardRule[], at: number) => void, what: string) => async () => {
    setBusy(true);
    try {
      await saveRules((rules) => {
        const at = rules.findIndex((r) => r.q === rule.q);
        if (at < 0) throw new Error("This rule was changed somewhere else; reload the page.");
        fn(rules, at);
      }, what);
      setEditing(false);
      setMsg("Saved.");
      onSaved();
    } catch (e) {
      setMsg(`Not saved: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cardClass}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 w-8 shrink-0 font-mono text-xs text-zinc-500">#{index + 1}</span>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm text-zinc-300">{rule.q}</p>
          {editing ? (
            <textarea className={`${input} min-h-24`} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          ) : (
            <p className="rounded-lg bg-white/[0.04] px-3 py-2 text-sm text-white">{rule.answer}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <button
                  type="button"
                  className={red}
                  disabled={busy || !answer.trim() || answer === rule.answer}
                  onClick={change((r, at) => (r[at] = { ...r[at], answer: answer.trim(), ...stamp() }), "change a steward rule")}
                >
                  {busy ? "Saving…" : "Save"}
                </button>
                <button type="button" className={grey} onClick={() => (setEditing(false), setAnswer(rule.answer))}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className={grey} onClick={() => setEditing(true)}>
                Change
              </button>
            )}
            <button
              type="button"
              className={`${grey} ml-auto inline-flex items-center gap-1`}
              disabled={busy}
              onClick={change((r, at) => void r.splice(at, 1), "remove a steward rule")}
            >
              <Trash2 className="size-3.5" /> Remove
            </button>
            {rule.at && <span className="text-xs text-zinc-500">changed {rule.at.slice(0, 10)}</span>}
            {msg && <span className="text-sm text-zinc-300">{msg}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
