// Staff edits from the GridMi Claude app (desktop/claude/pc.js provides window.gridmiApp, which commits
// races/corrections.json in this repo with the race uploader's GitHub key). Same change format as the
// staff page (race-control-stats staff/app.py build_change), so the site build and the staff page
// treat app edits and staff page edits alike.

export const OWNER_ID = "319544045435224067"; // GreMi (race-control-stats bot/staff.json)

export type RaceMode = "normal" | "christmas";

export interface Change {
  id: string;
  type: "incident" | "add" | "result" | "kick" | "alias" | "split" | "unmerge" | "mode" | "race-mode";
  reason: string;
  by: string;
  at: string;
  file?: string;
  driver?: string;
  car?: number;
  pts?: number;
  was?: number;
  text?: string;
  lap?: number;
  kind?: "status" | "time" | "position";
  value?: string | number;
  /** "mode": the switch for new sessions; "race-mode": the mode of `files`, set by hand. */
  mode?: RaceMode;
  files?: string[];
  day?: string;
  cars?: { file: string; car: number }[];
  from?: string;
  to?: string;
  [key: string]: unknown;
}

interface AppBridge {
  ready: () => boolean;
  readFile: (path: string) => Promise<unknown>;
  saveFile: (path: string, edit: (data: unknown) => void, message: string) => Promise<unknown>;
  readCorrections: () => Promise<{ changes?: Change[] }>;
  saveChange: (change: Change, message: string) => Promise<unknown>;
  undoChange: (id: string, message: string) => Promise<unknown>;
}

const bridge = (): AppBridge | null => {
  const b = (window as unknown as { gridmiApp?: AppBridge }).gridmiApp;
  return b && b.ready() ? b : null;
};

export const canEdit = () => import.meta.env.VITE_CLAUDE_APP === "true";
export const editsReady = () => bridge() !== null;

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

export function describe(c: Change): string {
  const who = c.driver || "";
  switch (c.type) {
    case "incident":
      return `${who}: ${c.text ? `${c.text}, ` : ""}${c.was ?? "?"} → ${c.pts} points`;
    case "add":
      return `${who}: ${c.pts} points by hand (${c.text ?? "Staff decision"})`;
    case "result":
      return c.kind === "time"
        ? `${who}: +${c.value} s time penalty`
        : c.kind === "position"
          ? `${who}: moved to P${c.value}`
          : `${who}: status ${String(c.value).toLowerCase().replace(/_/g, " ")}`;
    case "kick":
      return `${who}: kicked from the lobby (${c.day})`;
    case "alias":
      return `${c.from} is the same driver as ${c.to}`;
    case "split":
      return `${c.from} split off`;
    case "mode":
      return `New races are ${c.mode === "christmas" ? "Christmas races" : "normal races"}`;
    case "race-mode":
      return `${c.files?.length ?? 0} session${c.files?.length === 1 ? "" : "s"} set to ${c.mode === "christmas" ? "Christmas" : "normal"}`;
    default:
      return c.type;
  }
}

// ---- Race mode (GreMi, 22 Dec 2026). scripts/build-league-data.mjs raceMode reads these entries the same way.
/** The mode new sessions run in: the latest switch. */
export function currentMode(changes: Change[]): RaceMode {
  const last = changes
    .filter((c) => c.type === "mode")
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .at(-1);
  return last?.mode ?? "normal";
}
/** The mode last set by hand for one file, if any (the newest entry wins). */
export const handMode = (changes: Change[], file: string): RaceMode | undefined =>
  changes.filter((c) => c.type === "race-mode" && c.files?.includes(file)).at(-1)?.mode;

export async function saveChange(fields: Partial<Change> & { type: Change["type"]; reason: string }): Promise<Change> {
  const b = bridge();
  if (!b) throw new Error("Editing works only in the GridMi app with PC access allowed.");
  if (!fields.reason?.trim()) throw new Error("Please give a reason.");
  const change = { ...fields, reason: fields.reason.trim().slice(0, 200), id: fields.id ?? newId(), by: OWNER_ID, at: nowIso() } as Change;
  await b.saveChange(change, `GridMi app: ${describe(change)}`.slice(0, 120));
  return change;
}

export async function undoChange(c: Change): Promise<void> {
  const b = bridge();
  if (!b) throw new Error("Editing works only in the GridMi app.");
  await b.undoChange(c.id, `GridMi app: undo ${describe(c)}`.slice(0, 120));
}

export async function readChanges(): Promise<Change[]> {
  const b = bridge();
  if (!b) return [];
  return (await b.readCorrections()).changes ?? [];
}

// ---- AI steward rules (scripts/ai_steward/brief/gremi-general-rules.json): GreMi's answers the steward follows.
export const RULES_PATH = "scripts/ai_steward/brief/gremi-general-rules.json";
export interface StewardRule {
  q: string;
  answer: string;
  /** Set on rules added or changed in the app. */
  at?: string;
  by?: string;
}

export async function readRules(): Promise<StewardRule[]> {
  const b = bridge();
  if (!b) return [];
  const data = await b.readFile(RULES_PATH);
  return Array.isArray(data) ? (data as StewardRule[]) : [];
}

/** edit gets the list to change in place (add, change or remove rules). */
export async function saveRules(edit: (rules: StewardRule[]) => void, message: string): Promise<void> {
  const b = bridge();
  if (!b) throw new Error("Editing works only in the GridMi app.");
  await b.saveFile(RULES_PATH, (data) => edit(data as StewardRule[]), `GridMi app: ${message}`.slice(0, 120));
}

export const stamp = () => ({ at: nowIso(), by: "GreMi (GridMi app)" });
