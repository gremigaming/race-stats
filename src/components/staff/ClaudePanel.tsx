// Claude inside the GridMi app (GreMi, 16 Dec 2026): "make that a 5 second penalty", "clear Nex's
// divebomb at Brazil", "new rule: ...". Claude looks things up with the tools below and proposes
// changes; nothing is saved until GreMi presses Apply on each one. Uses the artifact's `sample`
// capability (the app's own Claude), so no API key is needed.
import { Check, Loader2, MessageSquare, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { raceOfFile, useRaceIndex } from "../incidents/data";
import { driverKey } from "../../league/league";
import { sessionPath } from "../../utils/routes";
import { toSlug } from "../../utils/parseFilename";
import { useTelemetry } from "../../context/TelemetryContext";
import { canEdit, describe, readRules, saveChange, saveRules, stamp, type Change } from "../../league/appEdits";

type Sample = ((input: unknown, opts?: unknown) => Promise<{ text: string }>) & { limits?: () => Promise<unknown> };
type Proposal =
  | { kind: "change"; change: Partial<Change> & { type: Change["type"]; reason: string }; state: "new" | "saving" | "done" | "error"; note?: string }
  | { kind: "rule"; q: string; answer: string; state: "new" | "saving" | "done" | "error"; note?: string };
interface Msg {
  role: "user" | "assistant";
  content: string;
}

const SYSTEM = `You are Claude inside GridMi, GreMi's league stats app for his F1 sim racing league (GreMi Gang). GreMi is the league owner and staff.
You help him change race data and the AI steward's rules. Use the tools to look things up: never guess a race, driver, car number or item id.
To change something, call propose_change or propose_rule. Proposals are NOT saved: GreMi presses Apply on each. Then say in one short line what you proposed.
Change types: "incident" (new points for an existing SR item: give its id from get_race, pts, and was = its current pts), "add" (a penalty or bonus by hand: file, car, driver, pts negative for a penalty, text shown on the site, lap optional), "result" (kind "time" = seconds added, "position" = new finishing position, "status" = DISQUALIFIED / DID_NOT_FINISH / FINISHED), "kick" (lobby kick: day YYYY-MM-DD, driver, cars [{file, car}]).
Every change needs a short reason, in GreMi's words where he gave one. Points: small incident about -1 to -2, medium -3 to -5, big -6 or more; 0 clears a penalty.
Driver names: GreMi types them short or misspelled ("stepino", "stpino" = Stepino81). ALWAYS call find_driver first for any driver and use the name it returns; never ask about spelling unless it finds nothing. For a question (SR, rank, kicks) answer with the numbers from find_driver in one line.
GreMi's own driver name is TTV/GreMi_Gaming ("me", "my" means him).
SHOW, DON'T TELL: when GreMi wants to see something ("show", "open", "where", "which"), open the page with show_incidents or open_page and answer in ONE short line (e.g. "Opened: your Miami incidents, all races."). Never list data in the chat unless he asks for a list. Keep every reply to one or two short lines. English, no em dashes.`;

// GreMi, 16 Dec 2026: "stepino", "stpino", "stefino" all mean Stepino81. Names are matched loosely:
// case, spaces, symbols, a TTV/ prefix and a typo or two do not matter.
const norm = (n: string) => n.toLowerCase().replace(/^ttv[/_ ]*/, "").replace(/[^a-z0-9]/g, "");
function editDistance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}
/** 0..1: how well `query` names `name`. */
function nameScore(query: string, name: string) {
  const q = norm(query), n = norm(name);
  if (!q || !n) return 0;
  if (q === n) return 1;
  if (n.startsWith(q)) return 0.95;
  if (n.includes(q)) return 0.9;
  const letters = n.replace(/\d+$/, ""); // Stepino81 -> stepino
  const d = Math.min(editDistance(q, letters), editDistance(q, n.slice(0, q.length)));
  return Math.max(0, 1 - d / Math.max(q.length, 3)) * 0.85;
}
export function matchDrivers(query: string, names: string[]) {
  return names
    .map((name) => ({ name, score: nameScore(query, name) }))
    .filter((m) => m.score >= 0.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}

const titleOf = (file: string) => {
  const m = file.match(/^(Race|Qualifying)_(?:\d+_)?(.+?)_(\d{4})_(\d\d)_(\d\d)_(\d\d)_(\d\d)/);
  return m ? `${m[2].replace(/_/g, " ")} ${m[1] === "Race" ? "race" : "qualifying"} ${m[3]}-${m[4]}-${m[5]} ${m[6]}:${m[7]}` : file;
};

export function ClaudePanel() {
  const { league } = useTelemetry();
  const location = useLocation();
  const go = useNavigate();
  const index = useRaceIndex();
  const scope = location.pathname.split("/")[1] || "all";
  // the full-screen viewers keep their list on the right: the chat sits over the map on the left there
  const side = /\/(incidents|race\/)/.test(location.pathname) ? "left-3 bottom-16" : "right-3 bottom-3";
  const [sample, setSample] = useState<Sample | null>(null);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState("");
  const [props, setProps] = useState<Proposal[]>([]);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const w = window as unknown as { claude?: { use: (n: string) => Promise<unknown> } };
    const t = window.setTimeout(() => {
      w.claude?.use("sample").then((s) => alive && s && setSample(() => s as Sample), () => {});
    }, 1500);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, live, props]);

  if (!canEdit() || !sample) return null;

  const allNames = () => [...new Set([...(league?.safetyData?.drivers ?? []).map((d) => d.name), ...(league?.drivers ?? []).map((d: { name: string }) => d.name)])];
  const resolve = (name: string) => {
    const hit = matchDrivers(name, allNames())[0];
    if (!hit) throw new Error(`No driver like "${name}".`);
    return hit.name;
  };
  const races = () =>
    (league?.allRaces ?? [])
      .map((r) => r.file)
      .filter((f) => /^(Race|Qualifying)_/.test(f))
      .sort((a, b) => b.replace(/^.*?(\d{4}_\d\d_\d\d_\d\d_\d\d_\d\d).*$/, "$1").localeCompare(a.replace(/^.*?(\d{4}_\d\d_\d\d_\d\d_\d\d_\d\d).*$/, "$1")));
  const tools = [
    {
      name: "list_races",
      description: "Recent race and qualifying files, newest first, with a readable title. Optional search words (track, date like 2026-12-13).",
      inputSchema: { type: "object", properties: { search: { type: "string" }, limit: { type: "number" } } },
      execute: ({ search = "", limit = 25 }: { search?: string; limit?: number }) => {
        const words = search.toLowerCase().split(/\s+/).filter(Boolean);
        return races()
          .map((f) => ({ file: f, title: titleOf(f) }))
          .filter((r) => words.every((w) => `${r.file} ${r.title}`.toLowerCase().includes(w)))
          .slice(0, Math.min(limit, 60));
      },
    },
    {
      name: "get_race",
      description: "One race file: results (car index, driver, position, status, time penalty) and every SR item (id, driver, car, lap, text, pts, staff note).",
      inputSchema: { type: "object", properties: { file: { type: "string" } }, required: ["file"] },
      execute: ({ file }: { file: string }) => {
        const race = league?.allRaces.find((r) => r.file === file);
        if (!race) throw new Error("No race file " + file);
        const results = race.session["classification-data"]
          .filter((c) => c["driver-name"])
          .map((c) => ({
            car: c.index,
            driver: c["driver-name"],
            pos: c["final-classification"]?.position,
            status: c["final-classification"]?.["result-status"],
            penaltySec: c["final-classification"]?.["penalties-time"],
          }));
        const items = (league?.safetyData?.drivers ?? []).flatMap((d) =>
          d.sessions
            .filter((s) => s.file === file)
            .flatMap((s) =>
              s.items
                .filter((it) => it.cat !== "stream" && it.id)
                .map((it) => ({ id: it.id, driver: d.name, car: Number(it.id!.split("|")[1]), lap: it.lap, text: it.text.slice(0, 220), pts: it.pts, staff: it.staff })),
            ),
        );
        return { file, title: titleOf(file), results, items };
      },
    },
    {
      name: "get_steward_rules",
      description: "GreMi's rules for the AI steward (situation q and his ruling answer). Optional search words.",
      inputSchema: { type: "object", properties: { search: { type: "string" } } },
      execute: async ({ search = "" }: { search?: string }) => {
        const words = search.toLowerCase().split(/\s+/).filter(Boolean);
        return (await readRules()).filter((r) => words.every((w) => `${r.q} ${r.answer}`.toLowerCase().includes(w))).slice(0, 30);
      },
    },
    {
      name: "find_driver",
      description: "Find a driver by a partial or misspelled name. Returns the best match with SR, SR rank, SR change last stream, races, banned/provisional, plus other close matches.",
      inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
      execute: ({ name }: { name: string }) => {
        const sr = league?.safetyData?.drivers ?? [];
        const names = [...new Set([...sr.map((d) => d.name), ...(league?.drivers ?? []).map((d: { name: string }) => d.name)])];
        const found = matchDrivers(name, names);
        if (!found.length) return { found: false, note: "No driver like that." };
        const ranked = [...sr].filter((d) => !d.provisional).sort((a, b) => b.sr - a.sr);
        const info = (n: string) => {
          const d = sr.find((x) => x.name === n);
          if (!d) return { name: n, sr: null };
          const rank = ranked.indexOf(d);
          return { name: n, sr: Math.round(d.sr * 10) / 10, srRank: rank >= 0 ? `${rank + 1} of ${ranked.length}` : "provisional", changeLastStream: Math.round(d.change * 10) / 10, races: d.races, banned: d.banned, provisional: d.provisional };
        };
        return { best: info(found[0].name), others: found.slice(1).map((m) => m.name) };
      },
    },
    {
      name: "show_driver",
      description: "Open a driver's own SR page (history, streams, penalties). Takes a partial name.",
      inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
      execute: ({ name }: { name: string }) => {
        const hit = resolve(name);
        go(`/${scope}/safety?tab=personal&driver=${encodeURIComponent(driverKey(hit))}`);
        return `Opened ${hit}'s SR page`;
      },
    },
    {
      name: "open_page",
      description:
        "Open a page in the app for GreMi. Paths: /all (home), /all/drivers, /all/safety (SR ranking), /all/safety?tab=personal (his own SR), /all/race (race list), /all/incidents, /all/moderation, /all/edit, /all/steward-rules, /all/performance, /all/tracks, /all/head-to-head. Or race_file to open one race's results page.",
      inputSchema: { type: "object", properties: { path: { type: "string" }, race_file: { type: "string" } } },
      execute: ({ path, race_file }: { path?: string; race_file?: string }) => {
        const to = race_file ? sessionPath(scope, toSlug(race_file)) : (path ?? "/all").replace(/^\/all(?=\/|$|\?)/, `/${scope}`);
        if (!to.startsWith("/")) throw new Error("Use a path starting with /");
        go(to);
        return `Opened ${to}`;
      },
    },
    {
      name: "show_incidents",
      description:
        "Open the incident viewer filtered: driver name(s), track (e.g. Miami), range (all / month / week / stream, default all), or one race_file. Use this whenever GreMi wants to see incidents.",
      inputSchema: {
        type: "object",
        properties: {
          drivers: { type: "array", items: { type: "string" } },
          track: { type: "string" },
          range: { type: "string", enum: ["all", "month", "week", "stream"] },
          race_file: { type: "string" },
        },
      },
      execute: ({ drivers = [], track, range = "all", race_file }: { drivers?: string[]; track?: string; range?: string; race_file?: string }) => {
        const races = (index.data ?? []).filter((r) => /race/i.test(r.session));
        const q = new URLSearchParams();
        if (race_file) {
          const r = raceOfFile(races as never, race_file) as { uid: string } | null;
          if (!r) throw new Error("That race has no replay in the incident viewer.");
          q.set("race", r.uid);
        } else {
          if (range !== "stream") q.set("range", range);
          q.set("scope", "range");
        }
        if (track) {
          const t = [...new Set(races.map((r) => r.track))].find((x) => x.toLowerCase().includes(track.toLowerCase()));
          if (!t) throw new Error("No track like " + track);
          q.set("track", t);
        }
        if (drivers.length) q.set("d", drivers.map((d) => driverKey(resolve(d))).join(","));
        go(`/${scope}/incidents?${q}`);
        return "Opened the incident viewer";
      },
    },
    {
      name: "propose_change",
      description: "Propose one change to race data (shown to GreMi with an Apply button; not saved yet).",
      inputSchema: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["incident", "add", "result", "kick"] },
          file: { type: "string" },
          id: { type: "string", description: "incident: the SR item id" },
          car: { type: "number" },
          driver: { type: "string" },
          pts: { type: "number" },
          was: { type: "number" },
          text: { type: "string" },
          lap: { type: "number" },
          kind: { type: "string", enum: ["time", "position", "status"] },
          value: {},
          day: { type: "string" },
          cars: { type: "array", items: { type: "object" } },
          reason: { type: "string" },
        },
        required: ["type", "reason"],
      },
      execute: (change: Record<string, unknown>) => {
        const c = change as unknown as Partial<Change> & { type: Change["type"]; reason: string };
        if (c.type === "incident" && !c.id) throw new Error("An incident change needs the SR item id from get_race.");
        setProps((p) => [...p, { kind: "change", change: c, state: "new" }]);
        return "Proposed. GreMi will press Apply.";
      },
    },
    {
      name: "propose_rule",
      description: "Propose a new AI steward rule (situation and ruling, in GreMi's words). Shown with an Apply button.",
      inputSchema: { type: "object", properties: { q: { type: "string" }, answer: { type: "string" } }, required: ["q", "answer"] },
      execute: ({ q, answer }: { q: string; answer: string }) => {
        setProps((p) => [...p, { kind: "rule", q, answer, state: "new" }]);
        return "Proposed. GreMi will press Apply.";
      },
    },
  ];

  const send = async () => {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs(next);
    setText("");
    setBusy(true);
    setLive("");
    const page = `GreMi is on the app page ${location.pathname}${location.search}.`;
    try {
      // memoryless: the instructions go in front of the first message, the page GreMi is on in front of the last
      const input = next.map((m) => ({ ...m }));
      const last = input.length - 1;
      input[last].content = `${page}\n\nGreMi: ${input[last].content}`;
      input[0].content = `${SYSTEM}\n\n${input[0].content}`;
      const r = await sample(input, { tools, cache: false, modelTier: "default", onText: ({ text: t }: { text: string }) => setLive(t) });
      setMsgs((m) => [...m, { role: "assistant", content: r.text }]);
    } catch (e) {
      const err = e as { message?: string; code?: string };
      setMsgs((m) => [...m, { role: "assistant", content: err.code === "rate_limited" ? "Too many requests just now; try again in a minute." : `Something went wrong: ${err.message ?? e}` }]);
    } finally {
      setBusy(false);
      setLive("");
    }
  };

  const apply = async (i: number) => {
    const p = props[i];
    const set = (patch: Partial<Proposal>) => setProps((all) => all.map((x, j) => (j === i ? ({ ...x, ...patch } as Proposal) : x)));
    set({ state: "saving" });
    try {
      if (p.kind === "change") await saveChange(p.change);
      else await saveRules((rules) => void rules.push({ q: p.q, answer: p.answer, ...stamp() }), `steward rule: ${p.q}`);
      set({ state: "done", note: "Saved. Shows in about 2 minutes." });
    } catch (e) {
      set({ state: "error", note: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`fixed ${side} z-[60] inline-flex items-center gap-2 rounded-full bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xl shadow-black/50 hover:bg-red-500`}
        >
          <MessageSquare className="size-4" /> Ask Claude
        </button>
      )}
      {open && (
        <div className={`fixed ${side} z-[60] flex h-[min(32rem,calc(100vh-5rem))] w-[min(26rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#110b0f]/[0.98] shadow-2xl shadow-black/60`}>
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-4 py-3">
            <MessageSquare className="size-4 text-rose-400" />
            <span className="flex-1 text-sm font-semibold text-white">Claude</span>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
              <X className="size-4" />
            </button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
            {msgs.length === 0 && (
              <div className="space-y-2 text-zinc-400">
                <p>Tell me what to change. I&apos;ll look it up and propose it; nothing is saved until you press Apply.</p>
                {["Give Nex a 5 second penalty in the last Brazil race", "Clear the penalty for Prijo's lap 5 incident at Miami", "New steward rule: a divebomb into T1 on lap 1 is always the attacker's fault"].map((s) => (
                  <button key={s} type="button" onClick={() => setText(s)} className="block w-full rounded-lg bg-white/[0.04] px-3 py-2 text-left text-zinc-300 hover:bg-white/[0.08]">
                    {s}
                  </button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "ml-8 rounded-xl bg-red-600/20 px-3 py-2 text-white" : "mr-4 whitespace-pre-wrap text-zinc-200"}>
                {m.content}
              </div>
            ))}
            {busy && (
              <div className="mr-4 whitespace-pre-wrap text-zinc-400">
                {live || (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-3.5 animate-spin" /> Looking it up…
                  </span>
                )}
              </div>
            )}
            {props.map((p, i) => (
              <div key={i} className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-inset ring-white/10">
                <div className="text-[11px] uppercase tracking-wide text-zinc-500">{p.kind === "change" ? "Proposed change" : "Proposed steward rule"}</div>
                <div className="mt-1 text-zinc-100">{p.kind === "change" ? describe({ ...p.change, id: "", by: "", at: "" } as Change) : p.q}</div>
                <div className="text-zinc-400">{p.kind === "change" ? `${p.change.file ? titleOf(String(p.change.file)) + " · " : ""}${p.change.reason}` : p.answer}</div>
                <div className="mt-2 flex items-center gap-2">
                  {p.state === "done" ? (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Check className="size-4" /> {p.note}
                    </span>
                  ) : (
                    <>
                      <button type="button" disabled={p.state === "saving"} onClick={() => apply(i)} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-40">
                        {p.state === "saving" ? "Saving…" : "Apply"}
                      </button>
                      <button type="button" onClick={() => setProps((all) => all.filter((_, j) => j !== i))} className="rounded-lg bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700">
                        Skip
                      </button>
                      {p.state === "error" && <span className="text-rose-300">{p.note}</span>}
                    </>
                  )}
                </div>
              </div>
            ))}
            <div ref={end} />
          </div>
          <form
            className="flex items-end gap-2 border-t border-white/[0.08] p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={1}
              placeholder="e.g. 5 s penalty for Nex at Brazil"
              className="min-h-11 flex-1 resize-none rounded-lg bg-zinc-950/70 px-3 py-2 text-sm text-white ring-1 ring-inset ring-white/10 focus:outline-none focus:ring-red-500/60"
            />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="rounded-lg bg-red-600 p-2.5 text-white hover:bg-red-500 disabled:opacity-40">
              <Send className="size-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
