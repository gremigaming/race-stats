// GreMi stream overlay v2: one page draws every scene of the design canvas (Normal and Christmas, landscape and TikTok).
// The page follows the OBS scene by name (Starting soon, Full webcam, Lobby, Racing, Results, Between races, BRB, Ending),
// so one browser source in every scene keeps its chat, counters and alert queue, and panels slide in on a scene switch.
//   ?theme=xmas  Christmas palette + snow, lights, snow caps, holly      ?v=tiktok  1080 x 1920 vertical layout
//   ?s=racing    lock one scene (intro fullcam lobby racing results between brb ending)   ?layer=bg  the dark backdrop only (Results)
//   ?server=https://104-154-182-45.sslip.io  Race Control (socials, lobby queue, giveaway)   ?sb=127.0.0.1:8080  ?tikfinity=21213
//   ?mins=5 Starting soon countdown   ?brb=2 BRB countdown   ?track=Spain  next track by hand   ?demo  sample data   ?reset  new stream now
// Chat commands (Twitch: GreMi and mods; never shown on screen):
//   !challenge 1 gear only   shows it in the lobby panel and during the race, until that race's result is in (!challenge off)
//   !left 3                  races still to go, the next one included; counts down by itself (!left off)
// Data: Streamer.bot (Twitch, YouTube, tips), TikFinity (TikTok), Race Control (socials.json, dock.json = the lobby queue from
// bot/lobby_queue.py, giveaway/state.json), the league data (results, SR, standings) and the live race server (track).
import * as L from "../gremi/league.js";

const q = new URLSearchParams(location.search);
const TALL = /^(tiktok|tall|v)$/i.test(q.get("v") || "") || q.has("tiktok");
const XMAS = /^(xmas|christmas|x)$/i.test(q.get("theme") || "");
const LAYER = q.get("layer") || "fg";
const DEMO = q.has("demo");
const SERVER = (q.get("server") || "https://104-154-182-45.sslip.io").replace(/\/$/, "");
const LIVE = "https://live.gremigaming.com";
const C = window.GremiChat;
document.body.classList.add(TALL ? "tall" : "wide");
if (XMAS) document.body.classList.add("xmas");
const stage = document.getElementById("stage");
const W = TALL ? 1080 : 1920, H = TALL ? 1920 : 1080;

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (n) => Math.round(n || 0).toLocaleString("en-US");
const k1 = (n) => n >= 1e4 ? Math.round(n / 1e3) + "K" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K" : String(n ?? 0);
const eur = (v) => "€" + (+v || 0).toFixed(2);
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
const PF = C.ICON;
const pf = (p) => PF[p] || "";
const isSelf = (n) => C.HOST.test(String(n || "").replace(/^ttv\//i, "").trim());
const store = {
  get(k, d) { try { const v = localStorage.getItem("gstream:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("gstream:" + k, JSON.stringify(v)); } catch { /* private */ } },
};
async function getJson(url, ms = 8000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { cache: "no-store", signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const ringPath = (w, h, c = 26, b = 2) => {   // the 2px border of a box with its top-right corner cut, as an even-odd clip path
  const i = b * Math.tan(Math.PI / 8);
  return `path(evenodd, "M0 0 H${w - c} L${w} ${c} V${h} H0 Z M${b} ${b} H${w - c - i} L${w - b} ${c + i} V${h} H${b} Z")`;
};

// ---------------------------------------------------------------- tonight (one stream: reset after 6 h without activity)
let night = store.get("night", null);
function freshNight() { return { start: Date.now(), at: Date.now(), peak: 0, follows: 0, subs: 0, chat: 0, support: {}, latest: null, follower: null, likers: {}, likes: 0, ttFollows: 0 }; }
if (!night || q.has("reset") || Date.now() - (night.at || 0) > 6 * 3600e3) night = freshNight();
// Going live starts a new count, so tests earlier in the day don't end up on the Ending screen (22 Dec 2026: 5:09 for a 2:26
// stream). Called when OBS starts streaming and while Twitch reports viewers; a drop of under 30 minutes is the same stream.
function onAir() {
  if (!night.liveAt || Date.now() - night.liveAt > 30 * 60e3) { const s = night; night = freshNight(); night.latest = s.latest; night.follower = s.follower; }
  night.liveAt = Date.now(); touch();
}
const touch = () => { night.at = Date.now(); store.set("night", night); };
touch();

// ---------------------------------------------------------------- live data
const data = { socials: null, ttViewers: null, giveaway: null, queue: [], league: null, track: q.get("track") || "", liveTrack: "" };

// value in euro, only to rank the top supporter of the night (rough: what the viewer pays)
const SUB_EUR = { 1: 3.99, 2: 7.99, 3: 19.99 };
function support(name, platform, euro, shown) {
  if (!name || isSelf(name)) return;
  night.latest = { name, platform, shown };
  const key = platform + ":" + name;
  night.support[key] = { name, platform, euro: (night.support[key]?.euro || 0) + euro };
  touch(); refresh();
}
const topSupporter = () => Object.values(night.support).sort((a, b) => b.euro - a.euro)[0] || null;

function onEvent(e) {
  if (isSelf(e.name)) return;
  const tier = +String(e.text || "").replace(/\D/g, "") || 1;
  switch (e.kind) {
    case "follow": night.follows++; night.follower = { name: e.name, platform: e.platform }; touch(); refresh();
      return alert({ kind: "follow", label: e.platform === "youtube" ? "New subscriber" : "New follower", name: e.name, value: ({ twitch: "Twitch", youtube: "YouTube", tiktok: "TikTok" })[e.platform], cls: "k" });
    case "sub": night.subs++; support(e.name, e.platform, SUB_EUR[tier] || 3.99, e.platform === "tiktok" ? "Sub" : "Tier " + tier);
      return alert({ kind: "sub", label: "New subscriber", name: e.name, value: e.platform === "tiktok" ? "TikTok" : "Tier " + tier, cls: "pu" });
    case "resub": night.subs++; support(e.name, e.platform, 3.99, e.amount + " mo");
      return alert({ kind: "sub", label: "New subscriber", name: e.name, value: (e.amount || 1) + " months", cls: "pu" });
    case "member": night.subs++; support(e.name, e.platform, 4.99, "Member");
      return alert({ kind: "sub", label: "New member", name: e.name, value: "YouTube", cls: "pu" });
    case "gift":
      if (e.platform === "tiktok") {
        support(e.name, "tiktok", (e.coins || 0) * 0.01, `${e.amount > 1 ? e.amount + "x " : ""}${e.text}`);
        return alert({ kind: "gift", label: "TikTok gift", name: e.name, value: `${e.amount || 1}x ${e.text}`, cls: "r", red: true });
      }
      night.subs++; support(e.name, e.platform, 3.99, "Gift sub");
      return alert({ kind: "sub", label: "Gifted sub", name: e.name, value: String(e.text || "").replace(/^to\s*$/, "") || "1 sub", cls: "pu" });
    case "giftbomb": night.subs += +e.amount || 0; support(e.name, e.platform, (+e.amount || 1) * 3.99, (e.amount || "") + " gifts");
      return alert({ kind: "sub", label: "Gifted subs", name: e.name, value: (e.amount || "") + " subs", cls: "pu" });
    case "raid": return alert({ kind: "raid", label: "Raid", name: e.name, value: (e.amount || 0) + " viewers", cls: "pu" });
    case "cheer": support(e.name, "twitch", (+e.amount || 0) * 0.01, (e.amount || 0) + " bits");
      return alert({ kind: "bits", label: "Bits", name: e.name, value: (e.amount || 0) + " bits", cls: "pu" });
    case "superchat": { const v = parseFloat(String(e.amount).replace(/[^\d.]/g, "")) || 0; support(e.name, "youtube", v, String(e.amount));
      return alert({ kind: "tip", label: "Super Chat", name: e.name, value: String(e.amount), cls: "amt", red: true }); }
  }
}
function onTip(name, amount, currency) {
  const shown = (currency && !/eur/i.test(currency) ? currency.toUpperCase() + " " + (+amount).toFixed(2) : eur(amount));
  support(name, "tip", +amount || 0, shown);
  alert({ kind: "tip", label: "Tip", name, value: shown, cls: "amt", red: true });
}
const plain = (t) => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
let ownLately = [];   // GreMi's own lines of the last minute: one message sent to several chats shows once
async function onChat(m) {
  if (command(m)) return;
  if (m.roles.has("broadcaster")) {
    const t = plain(m.text), now = Date.now();
    ownLately = ownLately.filter((o) => now - o.at < 60e3);
    if (t && ownLately.some((o) => o.t === t)) return;
    ownLately.push({ t, at: now });
    // Race Control writes on YouTube with GreMi's own account, once per live broadcast. On Twitch it is a bot and stays hidden.
    if (m.platform === "youtube" && t && await fromRaceControl(t)) return;
  }
  night.chat++; touch();
  if (chatEl) addChat(m);
}
async function fromRaceControl(t) {   // is it in Race Control's list of sent messages (bot/sent_log.py)? It lands there just after sending
  for (const wait of [2000, 4000]) {
    await new Promise((ok) => setTimeout(ok, wait));
    try {
      const sent = (await getJson(SERVER + "/dock.json")).sent || [];
      if (sent.some((s) => { const x = plain(s.text), n = Math.min(x.length, t.length); return n >= 8 && x.slice(0, n) === t.slice(0, n); })) return true;
    } catch { /* not reachable: show it */ }
  }
  return false;
}

// ---------------------------------------------------------------- the challenge and races left, set from Twitch chat
let plan = store.get("plan", {});
function command(m) {
  const c = String(m.text || "").match(/^\s*!(challenge|left)\b\s*(.*)$/is);
  if (!c || m.platform !== "twitch" || !["broadcaster", "lead", "mod"].some((r) => m.roles.has(r))) return false;
  const arg = c[2].trim(), off = /^(off|clear|none|stop|0)$/i.test(arg), at = Date.now();
  if (!arg) return true;
  if (c[1].toLowerCase() === "challenge") plan.challenge = off ? null : { text: arg.slice(0, 70), at };
  else if (off || /^\d{1,2}$/.test(arg)) plan.left = off ? null : { n: +arg, at };
  store.set("plan", plan); refresh();
  return true;
}
// races saved since a moment; the race file's name carries the save time
const savedAt = (r) => r.date ? r.date.getTime() + (+String(r.stamp).slice(12, 14) || 0) * 1000 : 0;   // r.date stops at the minute
const racesSince = (at) => (data.league?.races || []).filter((r) => savedAt(r) > at).length;
const recent = (o) => o && Date.now() - o.at < 8 * 3600e3 ? o : null;
const challenge = () => { const c = recent(plan.challenge); return c && !racesSince(c.at) ? c.text : ""; };
const racesLeft = () => { const l = recent(plan.left); return l ? Math.max(0, l.n - racesSince(l.at)) : 0; };
const leftText = () => { const n = racesLeft(); return n === 1 ? "Last race" : n ? n + " races left" : ""; };

// The race mode switch of the GridMi app (races/corrections.json, newest "mode" entry)
const MODE_URL = "https://raw.githubusercontent.com/gremigaming/race-stats/main/races/corrections.json";
async function pollMode() {
  try {
    const m = ((await getJson(MODE_URL)).changes || []).filter((c) => c.type === "mode" && Date.parse(c.at) > 0).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    data.christmas = m?.mode === "christmas"; refresh();
  } catch { /* keep last */ }
}
// The race wheel fills the Between races scene when challenges are on: then no panels on top of it
const wheelTime = () => !!(data.christmas || challenge());

// Tips come through Streamer.bot's StreamElements / Streamlabs / Ko-fi integrations, on their own socket so an unknown
// event name can never break the chat socket.
function connectTips() {
  let ws; try { ws = new WebSocket(`ws://${q.get("sb") || "127.0.0.1:8080"}/`); } catch { return setTimeout(connectTips, 15000); }
  ws.onopen = () => ws.send(JSON.stringify({ request: "Subscribe", id: "gremi-stream-tips", events: { StreamElements: ["Tip"], Streamlabs: ["Donation"], Kofi: ["Donation"] } }));
  ws.onmessage = (m) => { try { const j = JSON.parse(m.data), d = j.data || {}; if (!j.event) return;
    const name = d.username || d.userName || d.from || d.displayName || d.name || "Anonymous";
    onTip(name, d.amount ?? d.formattedAmount?.replace(/[^\d.]/g, ""), d.currency); } catch (e) { console.warn(e); } };
  ws.onclose = () => setTimeout(connectTips, 15000);
}
// TikTok likes (top likers, like goal) and live viewers
function connectLikes() {
  let ws; try { ws = new WebSocket(`ws://localhost:${q.get("tikfinity") || 21213}/`); } catch { return setTimeout(connectLikes, 10000); }
  ws.onmessage = (m) => { try { const j = JSON.parse(m.data), d = j.data || {}, name = d.nickname || d.uniqueId;
    if (j.event === "like" && name && !C.isBot(d.uniqueId)) { night.likers[name] = (night.likers[name] || 0) + (d.likeCount || 1);
      if (d.totalLikeCount) night.likes = d.totalLikeCount; else night.likes += d.likeCount || 1; touch(); refreshSoon(); }
    if (j.event === "follow") { night.ttFollows++; touch(); }
    const n = d.viewerCount ?? d.viewer_count ?? d.roomUserCount; if (typeof n === "number") { data.ttViewers = { n, at: Date.now() }; refreshSoon(); }
    if (/streamEnd|liveEnd/i.test(j.event || "")) data.ttViewers = null; } catch { /* ignore */ } };
  ws.onclose = () => setTimeout(connectLikes, 10000);
}

function viewers() {
  const v = Object.assign({}, data.socials?.viewers || {});
  if (data.ttViewers && Date.now() - data.ttViewers.at < 120e3) v.tiktok = data.ttViewers.n;
  return v;
}
async function pollSocials() {
  try { data.socials = await getJson(SERVER + "/socials.json"); } catch { /* keep last */ }
  const total = Object.values(viewers()).reduce((a, b) => a + b, 0);
  if (data.socials?.viewers?.twitch != null) onAir();
  if (total > night.peak) { night.peak = total; touch(); }
  refresh();
}
let feedSeen = null;
async function pollGiveaway() {
  try {
    const g = await getJson(SERVER + "/giveaway/state.json");
    const feed = g.feed || [];
    if (feedSeen === null) feedSeen = Math.max(0, ...feed.map((f) => f.t || 0));
    for (const f of feed.slice().reverse()) {
      if ((f.t || 0) <= feedSeen) continue;
      feedSeen = f.t;
      if (f.pts >= 100 && !isSelf(f.name)) alert({ kind: "boost", label: "Giveaway boost", name: f.name, value: "+" + fmt(f.pts) + " pts", cls: "r", red: true, boost: true });
    }
    data.giveaway = g; refresh();
  } catch { /* keep last */ }
}
// "Asked to join": the last 5 names from Race Control's lobby queue (bot/lobby_queue.py, Twitch + YouTube), plus TikTok
// asks the OBS lobby dock keeps on this PC. One row per person, never GreMi.
async function pollQueue() {
  let cloud = [];
  try { const d = await getJson(SERVER + "/dock.json"); cloud = d.entries || []; data.queueHours = d.keep_hours || 8; } catch { cloud = data.queueCloud || []; }
  data.queueCloud = cloud;
  let tt = []; try { tt = JSON.parse(localStorage.getItem("gdock:tiktok") || "[]"); } catch { /* none */ }
  const now = Date.now() / 1000, best = new Map();
  for (const e of cloud.concat(tt)) {
    const name = e.name || String(e.key || "").split(":").slice(1).join(":");
    if (!name || isSelf(name) || now - e.at > (data.queueHours || 8) * 3600) continue;
    const p = name.toLowerCase().replace(/[\s_.\-]+/g, ""), o = best.get(p);
    if (!o || e.at > o.at) best.set(p, { name, at: e.at });
  }
  data.queue = [...best.values()].sort((a, b) => a.at - b.at).slice(-5).map((e) => e.name);
  refresh();
}
async function pollLive() {
  try {
    const list = (await getJson(`${LIVE}/live.json?t=${Date.now()}`, 6000)).sessions || [];
    const s = list.slice().sort((a, b) => String(b.started).localeCompare(String(a.started)))[0];
    data.liveTrack = s?.track || "";
    data.liveSession = s?.session || "";
  } catch { /* offline */ }
  refresh();
}

// league: tonight's races, GreMi's finishes, the newest result, SR and the stream standings
const cache = new Map();
async function session(src, file) { if (!cache.has(file)) cache.set(file, await L.loadSession(src, file)); return cache.get(file); }
let leagueKey = "";
async function pollLeague() {
  try {
    const src = await L.loadIndex();
    const all = L.races(src.index);
    if (!all.length) return;
    const live = await L.liveRace(all[0]).catch(() => null);
    const key = `${src.index.generation || src.index.files[0]}|${live?.waiting}|${new Date(Date.now() - 6 * 3600e3).toDateString()}`;
    if (key === leagueKey) return;
    // tonight = the current race night (runs until 06:00, like league.js); before its first race it is empty
    const nightKey = new Date(Date.now() - 6 * 3600e3).toDateString();
    const tonight = all.filter((r) => r.night === nightKey).reverse();
    const lastNight = all.find((r) => r.night !== nightKey)?.night;
    const prevCount = all.filter((r) => r.night === lastNight).length;
    const safety = await L.loadSafety(src);
    const races = [];
    for (const r of tonight) {
      try { const s = await session(src, r.file); races.push({ ...r, s, st: L.raceStats(s), sr: L.raceSafety(safety, r.file) }); } catch { /* missing file */ }
    }
    const me = (rows) => rows.find((c) => L.isMe(c.name) || isSelf(c.name));
    const mine = races.map((r) => me(r.st.rows || r.st)).filter(Boolean);
    // standings: points + wins tonight, SR after the last race and its change over the stream
    const tab = new Map();
    // Christmas races are for fun: no standings (GreMi, 22 Dec 2026)
    for (const r of races.filter((r) => !r.fun)) for (const c of L.classification(r.s)) {
      const k = L.normName(L.shortName(c.name)); const t = tab.get(k) || { name: L.shortName(c.name), pts: 0, wins: 0 };
      t.pts += c.points || 0; if (c.pos === 1) t.wins++; tab.set(k, t);
    }
    const drv = new Map((safety?.drivers || []).map((d) => [L.normName(L.shortName(d.name)), d]));
    const streamId = races.length ? (races[races.length - 1].s?.stream ?? null) : null;
    const srOf = (name) => {
      const d = drv.get(L.normName(name)); if (!d) return null;
      const h = d.history || [], i = h.length - 1;
      return { sr: d.sr ?? h[i]?.sr, chg: i > 0 ? (h[i].sr - h[i - 1].sr) : null };
    };
    const standings = [...tab.values()].sort((a, b) => b.pts - a.pts || b.wins - a.wins).map((t) => ({ ...t, ...srOf(t.name) }));
    const meD = [...drv.values()].find((d) => isSelf(L.shortName(d.name)) || L.isMe(d.name));
    data.league = { races, prevCount, mine, standings, live, me: meD, last: races[races.length - 1] || null, streamId };
    leagueKey = key; refresh();
  } catch (e) { console.warn(e); }
}

// ---------------------------------------------------------------- scene
const SCENES = ["intro", "fullcam", "lobby", "racing", "results", "between", "brb", "ending"];
function sceneOf(name) {
  const n = String(name || "").toLowerCase();
  if (/start|intro|soon/.test(n)) return "intro";
  if (/full|cam only|webcam|just chat/.test(n)) return "fullcam";
  if (/lobby/.test(n)) return "lobby";
  if (/result|squeeze/.test(n)) return "results";
  if (/between|next/.test(n)) return "between";
  if (/brb|right back|break/.test(n)) return "brb";
  if (/end|thanks|outro/.test(n)) return "ending";
  if (/rac|game|track|live/.test(n)) return "racing";
  return null;
}
let scene = SCENES.includes(q.get("s")) ? q.get("s") : "racing", sceneAt = Date.now();

// layout per scene: cam [x, y, size], strip / support bar, chat box, alert slot
const WIDE = {
  intro:   { bg: 1, brand: [40, 40], strip: [40, 983, 520], chip: 1, chat: [1300, 260, 580, 664, "right"], alert: [40, 10, 470] },
  fullcam: { brand: [10, 10], strip: [10, 1020, 520], chat: [1330, 400, 580, 600, "right"], alert: [10, 10, 470] },
  lobby:   { cam: [10, 640, 380], strip: [10, 1020, 380], chat: [10, 352, 470, 278], alert: [10, 430, 440] },
  racing:  { cam: [10, 700, 320], strip: [10, 1020, 320], chat: [10, 412, 470, 278], alert: [10, 430, 440] },
  results: { cam: [10, 640, 380], strip: [10, 1020, 380], alert: [648, 20, 440, "left"] },
  between: { cam: [10, 640, 380], strip: [10, 1020, 380], chat: [10, 352, 470, 278], alert: [10, 886, 440] },
  brb:     { bg: 1, brand: [40, 40], strip: [40, 983, 520], chip: 1, chat: [1300, 260, 580, 664, "right"], alert: [40, 10, 470] },
  ending:  { bg: 1, brand: [40, 40], strip: [40, 983, 520], chip: 1, alert: [40, 10, 470] },
};
const TALLL = {
  intro:   { bg: 1, sup: [20, 1060, 720], goals: [770, 80, 290, 396], alert: [20, 1056, 1040] },
  fullcam: { bg: 1, camTop: 1150, sup: [20, 1060, 720], goals: [770, 80, 290, 396], alert: [20, 940, 1040] },
  lobby:   { game: 1, sup: [20, 484, 720], goals: [850, 1188, 220, 396], alert: [20, 760, 1040] },
  racing:  { game: 1, sup: [20, 484, 720], goals: [850, 1188, 220, 396], alert: [20, 590, 1040] },
  results: { game: 1, sup: [20, 484, 720], goals: [850, 1188, 220, 396], alert: [20, 760, 1040] },
  between: { game: 1, sup: [20, 484, 720], goals: [850, 1188, 220, 396], alert: [20, 760, 1040] },
  brb:     { bg: 1, sup: [20, 1060, 720], goals: [770, 80, 290, 396], alert: [20, 1056, 1040] },
  ending:  { bg: 1, sup: [20, 1060, 720], goals: [770, 80, 290, 396], alert: [20, 1056, 1040] },
};
const lay = () => (TALL ? TALLL : WIDE)[scene];

// ---------------------------------------------------------------- building blocks
const panel = (x, y, w, h, inner, cls = "", style = "") => `<div class="p ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${style}"><div class="bar"></div>${inner}</div>`;
const label = (t, a) => `<div class="lb"><span class="sq${a ? " a" : ""}"></span>${t}</div>`;
const brand = ([x, y]) => `<div class="abs" style="left:${x}px;top:${y}px;display:flex;align-items:baseline;gap:10px"><span class="d" style="font-size:40px">GreMi</span><span class="d pu" style="font-size:40px">Gang</span></div>`;
const streaks = () => `<div class="streak" style="left:-140px;width:260px;background:linear-gradient(180deg,rgba(225,6,0,0),rgba(225,6,0,.3),rgba(225,6,0,0))"></div>` +
  `<div class="streak" style="left:30px;width:60px;background:linear-gradient(180deg,rgba(var(--acc-rgb),0),rgba(var(--acc-rgb),.38),rgba(var(--acc-rgb),0));animation-delay:-5s"></div>`;
const backdrop = () => `<div style="position:absolute;inset:0;background:#07060b"></div><div style="position:absolute;inset:0;background:${TALL ? "linear-gradient(180deg,rgba(7,6,11,.92) 0%,rgba(7,6,11,.82) 60%,rgba(7,6,11,.7) 100%)" : "linear-gradient(90deg,rgba(7,6,11,.96) 0%,rgba(7,6,11,.84) 50%,rgba(7,6,11,.6) 100%)"}"></div>` + streaks();
const chip = () => `<div class="chip" style="right:40px;top:968px"><span class="k">EA</span><span class="d" style="font-size:28px">GreMi_Gaming</span><span style="width:2px;height:28px;background:rgba(255,255,255,.16);transform:skewX(-20deg)"></span><span class="d r" style="font-size:28px">!join</span><span class="k">for a lobby invite</span></div>`;
const shadeBL = () => `<div style="position:absolute;left:0;bottom:0;width:760px;height:820px;background:radial-gradient(ellipse at 0% 100%,rgba(7,6,11,.82),rgba(7,6,11,0) 70%)"></div>`;
const shadeR = () => `<div style="position:absolute;inset:0;background:linear-gradient(270deg,rgba(7,6,11,.6),rgba(7,6,11,0) 45%)"></div>`;
const stat = (v, l, cls = "", extra = "", size = 64, below = "") => `<div class="pin"><div style="display:flex;flex-direction:column;gap:10px;height:100%"><div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px"><span class="d ${cls}" style="font-size:${size}px">${v}</span>${extra}</div><span class="lb" style="font-size:14px">${l}</span>${below}</div></div>`;
const stStat = (v, l, cls = "", size) => `<div class="pin"><div class="st"><span class="d v ${cls}"${size ? ` style="font-size:${size}px"` : ""}>${v}</span><span class="lb" style="font-size:14px">${l}</span></div></div>`;

function bars(pos) {   // GreMi's finishes as skewed bars, best one red
  if (!pos.length) return "";
  const best = Math.min(...pos);
  return `<div style="display:flex;align-items:flex-end;gap:6px;height:44px">${pos.slice(-8).map((p) => `<div title="P${p}" style="width:14px;height:${Math.max(8, 44 - (p - 1) * 4)}px;background:${p === best ? "linear-gradient(180deg,#ff4d45,#e10600)" : "rgba(var(--acc2-rgb),.55)"};transform:skewX(-12deg)"></div>`).join("")}</div>`;
}
function spark(vals, color = "#ff4d45") {
  if (vals.length < 2) return "";
  const lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
  const pts = vals.map((v, i) => [Math.round(i * 150 / (vals.length - 1)), Math.round(40 - (v - lo) / sp * 36)]);
  const line = pts.map((p) => p.join(",")).join(" "), id = "sg" + Math.random().toString(36).slice(2, 7), last = pts[pts.length - 1];
  return `<svg width="150" height="44" viewBox="0 0 150 44" style="display:block"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><polygon points="0,44 ${line} 150,44" fill="url(#${id})"/><polyline points="${line}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="5" fill="${color}"/></svg>`;
}
function gv() {
  const g = data.giveaway; if (!g?.bar) return null;
  const b = g.bar, pct = Math.max(0, Math.min(100, Math.round(100 * b.points / (b.goal || 1))));
  return { euro: b.euro, points: b.points, goal: b.goal, pct, status: b.status };
}
const meter = (pct) => `<div class="meter"><div style="width:${pct}%"></div></div>`;
function mySR() {
  const d = data.league?.me; if (!d) return null;
  const h = (d.history || []).map((x) => x.sr).filter((x) => x != null);
  return { sr: d.sr ?? h[h.length - 1], hist: h.slice(-6) };
}
const fmtSR = (v) => v == null ? "—" : (+v).toFixed(1);
const sign = (v, d = 1) => v == null ? "" : (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d);
const posOf = () => (data.league?.mine || []).map((m) => m.pos);

// ---------------------------------------------------------------- strip / support bar (5 slides, 12 s each: SLIDE; the 60 s loop is also in stream.css, rot and grow)
function slides() {
  const lat = night.latest, fol = night.follower, top = topSupporter(), g = gv(), v = viewers(), tot = Object.values(v).reduce((a, b) => a + b, 0);
  const icon = (p) => p === "tip" ? `<span class="sq" style="width:10px;height:20px"></span>` : pf(p);
  return [
    { icon: icon(lat?.platform || "twitch"), kick: "Latest support", name: lat?.name || "Be the first", val: lat?.shown || "—", vcls: "r" },
    { icon: pf(fol?.platform || "twitch"), kick: "Latest follower", name: fol?.name || "Hit follow", val: "New", vcls: "pu", vsize: 20 },
    { icon: `<span style="color:#ffd34d;font-size:20px">♛</span>`, kick: "Top supporter tonight", name: top?.name || "Could be you", val: top ? eur(top.euro) : "—", vcls: "r" },
    g ? { icon: `<span class="sq" style="width:10px;height:20px"></span>`, kick: `Giveaway · win €${g.euro}`, name: g.status === "filling" ? `${fmt(g.points)} / ${fmt(g.goal)} pts` : "Sign up: !giveaway", val: g.pct + "%", vcls: "pu", gbar: g.pct }
      : { icon: `<span class="sq" style="width:10px;height:20px"></span>`, kick: "Giveaway", name: "Support fills the bar", val: "€", vcls: "pu" },
    { icon: `<span class="sq a" style="width:10px;height:20px"></span>`, kick: "Watching now", name: `${fmt(tot)} viewer${tot === 1 ? "" : "s"}`, wide: true,
      valHtml: ["twitch", "youtube", "tiktok"].filter((p) => v[p] != null).map((p) => `<span style="display:flex;align-items:center;gap:4px">${pf(p)}<span class="bv" style="font-size:18px">${fmt(v[p])}</span></span>`).join("") || `<span class="bv" style="font-size:18px">${fmt(tot)}</span>` },
  ];
}
const SLIDE = 12, LOOP = SLIDE * 5;
function slideDelay(i) { const t = (Date.now() / 1000) % LOOP; return -((t - SLIDE * i + 0.6 + 2 * LOOP) % LOOP); }
function stripHtml(kind) {
  return slides().map((s, i) => {
    const d = `animation-delay:${slideDelay(i).toFixed(2)}s`;
    if (kind === "sup") return `<div class="sl" style="${d}"><span style="display:flex;flex:none">${s.icon}</span><div style="display:flex;flex-direction:column;gap:2px;min-width:0"><span class="lb" style="font-size:12px">${s.kick}</span><span class="d" style="font-size:26px;overflow:hidden;text-overflow:ellipsis">${esc(s.name)}</span></div>${s.valHtml ? `<span style="margin-left:auto;display:flex;gap:14px">${s.valHtml}</span>` : `<span class="amt"${s.vcls === "pu" ? ' style="color:var(--acc2);animation:none"' : ""}>${esc(s.val)}</span>`}</div>`;
    return `<div class="sl" style="${d}"><div class="lft">${s.icon}<div style="display:flex;flex-direction:column;gap:4px;min-width:0"><span class="kick">${s.kick}</span><span class="nm">${esc(s.name)}</span></div></div><div class="blk" style="${s.wide ? "width:160px" : ""}">${s.valHtml || `<span class="bv ${s.vcls}" style="${s.vsize ? `font-size:${s.vsize}px` : ""}">${esc(s.val)}</span>`}</div>${s.gbar != null ? `<div class="gbar" style="--gw:${s.gbar}%;${d}"></div>` : ""}</div>`;
  }).join("");
}

// ---------------------------------------------------------------- TikTok goals + top likers
function goalsHtml([x, y, w, h]) {
  const tt = data.giveaway?.tiktok, likes = tt?.likes ?? night.likes, lgoal = tt?.like_goal || Math.max(1000, Math.ceil((likes + 1) / 1000) * 1000);
  const goals = [10, 20, 50, 100, 200, 500, 1000], fol = tt?.follows ?? night.ttFollows, fgoal = goals.find((g) => g > fol) || fol + 100;
  const top = Object.entries(night.likers).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const goal = (lbl, n, g, grad) => `<div class="goal" style="display:flex;flex-direction:column;gap:6px"><div style="display:flex;align-items:baseline;justify-content:space-between"><span class="lb" style="font-size:13px">${lbl}</span><span style="font-size:18px"><b class="w" style="font-size:26px">${fmt(n)}</b><span class="k"> / ${fmt(g)}</span></span></div><div class="gm"><div style="width:${Math.min(100, 100 * n / g)}%;background:${grad}"></div></div></div>`;
  return panel(x, y, w, h, `<div class="pin" style="gap:18px;padding:20px 22px">${goal("Like goal", likes, lgoal, "linear-gradient(90deg,#e10600,#ff4d45)")}${goal("Follow goal", fol, fgoal, "linear-gradient(90deg,var(--acc-deep),var(--acc2))")}<div style="height:1px;background:rgba(255,255,255,.1)"></div>${label("Top likers").replace('class="lb"', 'class="lb" style="font-size:13px"')}<div style="display:flex;flex-direction:column;gap:10px">${top.length ? top.map(([n, c], i) => `<div class="liker"><b class="${["r", "pu", "k"][i]}" style="width:16px">${i + 1}</b><span>${esc(n)}</span><span class="k">♥ ${fmt(c)}</span></div>`).join("") : `<div class="liker"><span class="k">Tap the screen</span></div>`}</div></div>`);
}

// ---------------------------------------------------------------- scene content
function countdown() {
  const mins = scene === "brb" ? +(q.get("brb") || 2) : +(q.get("mins") || 5);
  return mmss(mins * 60 - (Date.now() - sceneAt) / 1000);
}
function trackName() {
  const lg = data.league;
  if (data.track) return data.track;
  // a session on the live server that started after tonight's last race file: that is the next track
  if (data.liveTrack && lg?.live && !lg.live.finished) return data.liveTrack;
  return "";
}
function nowBar(pos) {   // the challenge and races left, on top of the game
  const c = challenge(), l = leftText(); if (!c && !l) return "";
  return `<div class="now" style="${pos}"><span class="sq" style="width:12px;height:34px"></span>${c ? `<div class="nt"><span class="lb" style="font-size:12px">Challenge</span><span class="d fit2" style="font-size:28px">${esc(c)}</span></div>` : ""}${l ? `<span class="d r" style="font-size:24px">${l}</span>` : ""}</div>`;
}
function content() {
  const lg = data.league, g = gv(), sr = mySR(), pos = posOf(), nRaces = lg?.races.length || 0, prevRaces = lg?.prevCount || 0, soc = data.socials?.followers || {};
  const folTotal = Object.values(soc).reduce((a, b) => a + b, 0);
  const avg = pos.length ? (pos.reduce((a, b) => a + b, 0) / pos.length).toFixed(1) : "—";
  const best = pos.length ? "P" + Math.min(...pos) : "—";
  const gvPanel = (x, y, w, h) => panel(x, y, w, h, stat(g ? "€" + g.euro : "€", "Giveaway", "pu", "", 64, `<div style="display:flex;flex-direction:column;gap:6px">${meter(g?.pct || 0)}<span class="k" style="font-size:16px">${g ? `${fmt(g.points)} / ${fmt(g.goal)} points` : "Support fills the bar"}</span></div>`));
  const L0 = lay();
  let h = "";
  if (!TALL) {
    if (scene === "intro" || scene === "brb") {
      const intro = scene === "intro";
      h += `<div class="abs" style="left:40px;top:330px;display:flex;flex-direction:column;gap:26px"><div class="d" style="font-size:170px;line-height:.84">${intro ? "Starting" : "Be right"} <span class="gt">${intro ? "soon" : "back"}</span></div><div style="display:flex;align-items:center;gap:22px"><div class="lb" style="color:#ff6b63"><span class="sq"></span>${intro ? "Stream starts in" : "Short break"}</div><div class="d" data-clock style="font-size:72px">${countdown()}</div></div></div>`;
      if (intro) {
        h += panel(40, 740, 267, 184, stat(fmt(folTotal), "Followers", "", "", 64, `<div style="display:flex;gap:16px;align-items:center">${["twitch", "youtube", "tiktok"].filter((p) => soc[p] != null).map((p) => `<span style="display:flex;align-items:center;gap:6px;font-size:18px;font-weight:700">${pf(p)}${k1(soc[p])}</span>`).join("")}</div>`));
        h += panel(331, 740, 267, 184, stat(prevRaces || "—", "Races last stream", "", bars(pos)));
        h += panel(622, 740, 267, 184, stat(fmtSR(sr?.sr), "Safety rating", "r", spark(sr?.hist || [])));
      } else {
        h += panel(40, 740, 267, 184, stat(nRaces, "Races so far", "", bars(pos)));
        h += panel(331, 740, 267, 184, stat(best, "Best finish", "r", pos.length ? `<div style="width:14px;height:36px;background:linear-gradient(180deg,#ff4d45,#e10600);transform:skewX(-12deg)"></div>` : ""));
        h += panel(622, 740, 267, 184, stat(avg, "Avg finish", "", spark(pos.map((p) => -p), "var(--acc2)")));
      }
      h += gvPanel(913, 740, 267, 184);
    }
    if (scene === "lobby") {
      const t = trackName();
      const ch = challenge(), lt = leftText();
      h += panel(1494, 10, 416, ch ? 506 : 410, `<div class="pin">${label("Lobby open")}<div class="d" data-fit style="font-size:72px">${esc(t || "Join the lobby")}</div><div class="k" style="font-size:20px">Race ${nRaces + 1} tonight${data.liveSession && t ? " · " + esc(data.liveSession) : ""}${lt ? ` · <b class="r">${lt}</b>` : ""}</div>${ch ? `<div style="display:flex;flex-direction:column;gap:10px">${label("Challenge", 1)}<div class="d r fit2" style="font-size:36px">${esc(ch)}</div></div>` : ""}<div style="display:flex;align-items:center;gap:12px;font-size:21px"><span class="k">Type</span><span class="d r" style="font-size:30px">!join</span><span class="k">EA GreMi_Gaming</span></div><div style="margin-top:auto;display:flex;flex-direction:column;gap:8px"><div class="lb" style="font-size:12px"><span class="sq a"></span>Asked to join</div><div style="display:flex;flex-wrap:wrap;gap:6px">${data.queue.length ? data.queue.map((n) => `<span class="tagn">${esc(n)}</span>`).join("") : `<span class="k" style="font-size:18px">Nobody yet. Type !join</span>`}</div></div></div>`, "slide");
    }
    if (scene === "racing") h += nowBar("right:10px;top:104px");
    if (scene === "results") h += resultsWide();
    if (scene === "between" && !wheelTime()) {
      const last = lg?.last, srm = last?.sr, lp = lastPos();
      h += panel(1350, 10, 560, 260, `<div class="pin">${label(last ? "Last race · Race " + nRaces : "Last race")}<div class="d gt" data-fit style="font-size:84px">${esc(last?.track || "No race yet")}</div><div style="display:flex;gap:30px;margin-top:auto;font-size:20px">${last ? `<span><span class="k">GreMi</span> <b class="r">${lp}</b> <span class="k">· tonight</span> <b class="w">${best}</b> <span class="k">best ·</span> <b class="w">${avg}</b> <span class="k">avg</span></span>` : `<span class="k">Race 1 tonight is next</span>`}<span style="margin-left:auto"><span class="k">Type</span> <b class="r">!join</b></span></div></div>`, "slide");
      let rows = srm ? [...srm.entries()].map(([n, v]) => ({ name: displayName(last, n), sr: v.sr })).filter((r) => r.sr != null).sort((a, b) => b.sr - a.sr) : [];
      rows = topWithMe(rows, 8);
      h += panel(1350, 294, 560, 576, `<div class="pin">${label("Safety rating · last race", 1)}<div style="display:flex;flex-direction:column">${rows.length ? rows.map((r) => `<div class="row${isSelf(r.name) ? " me" : ""}"><span class="pos">${r.rank}</span><span class="f">${esc(r.name)}</span><span class="d" style="font-size:26px">${fmtSR(r.sr)}</span></div>`).join("") : `<div class="row"><span class="k">SR is being worked out</span></div>`}</div></div>`, "slide", "transition-delay:.15s");
    }
    if (scene === "ending") h += endingWide();
  } else {
    if (scene === "racing" || scene === "lobby" || scene === "between") h += nowBar("left:20px;top:408px");
    if (L0.game) h += `<div class="bar" style="position:absolute;left:0;top:560px;width:1080px;height:4px;z-index:2"></div><div class="bar" style="position:absolute;left:0;top:1172px;width:1080px;height:4px"></div><div style="position:absolute;left:0;top:564px;width:1080px;height:160px;background:linear-gradient(180deg,rgba(7,6,11,.45),rgba(7,6,11,0))"></div>`;
    if (scene === "fullcam") h += `<div class="bar" style="position:absolute;left:0;top:1150px;width:1080px;height:4px"></div><div style="position:absolute;left:0;top:900px;width:100%;height:400px;background:linear-gradient(180deg,rgba(7,6,11,0),rgba(7,6,11,.6) 50%,rgba(7,6,11,0))"></div>`;
    if (scene === "intro" || scene === "brb") {
      const intro = scene === "intro";
      h += `<div class="abs" style="left:60px;top:120px;display:flex;flex-direction:column;gap:22px"><div class="lb" style="color:#ff6b63"><span class="sq"></span>${intro ? "Stream starts in" : "Short break"}</div><div class="d" style="font-size:170px;line-height:.84">${intro ? "Starting" : "Be right"}<br><span class="gt">${intro ? "soon" : "back"}</span></div><div class="d" data-clock style="font-size:110px;margin-top:6px">${countdown()}</div></div>`;
      const cells = intro ? [[fmt(folTotal), "Followers", ""], [fmtSR(sr?.sr), "Safety rating", "r"], [prevRaces || "—", "Races last stream", ""], [g ? "€" + g.euro : "€", g ? `Giveaway · ${fmt(g.points)} / ${fmt(g.goal)}` : "Giveaway", "pu"]]
        : [[nRaces, "Races so far", ""], [best, "Best finish", "r"], [avg, "Avg finish", ""], [fmtSR(sr?.sr), "Safety rating", "pu"]];
      cells.forEach((c, i) => { h += panel(i % 2 ? 552 : 60, 700 + Math.floor(i / 2) * 172, 468, 152, stStat(c[0], c[1], c[2], 56)); });
    }
    if (scene === "lobby") {
      const t = trackName();
      h += panel(20, 590, 1040, 150, `<div style="display:flex;align-items:center;gap:22px;height:147px;padding:0 28px"><div style="display:flex;flex-direction:column;gap:6px">${label("Lobby open")}<span class="d" data-fit style="font-size:64px;max-width:440px">${esc(t || "Join the lobby")}</span></div><div style="margin-left:auto;display:flex;flex-direction:column;align-items:flex-end;gap:8px"><span style="font-size:24px"><span class="k">Type</span> <span class="d r" style="font-size:36px">!join</span></span><span class="k" style="font-size:20px;max-width:560px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${data.queue.length ? "Asked: " + data.queue.map(esc).join(", ") : "EA GreMi_Gaming"}</span></div></div>`, "slide");
    }
    if (scene === "results") {
      const r = lg?.last, rows = r ? (r.st.rows || r.st) : [], m = rows.find((c) => isSelf(L.shortName(c.name)));
      const waiting = lg?.live?.waiting;
      h += panel(20, 590, 1040, 150, `<div style="display:flex;align-items:center;gap:22px;height:147px;padding:0 28px"><div style="display:flex;flex-direction:column;gap:6px">${label(waiting ? "Results coming in" : `Race ${lg?.races.length || ""} · ${esc(r?.track || "")}`)}<span class="d" style="font-size:30px">GreMi finished</span></div><span class="d gt" style="font-size:104px">${waiting ? "…" : m ? "P" + m.pos : "—"}</span><div style="margin-left:auto;display:flex;flex-direction:column;gap:6px">${waiting ? "" : rows.slice(0, 3).map((c) => `<span style="font-size:22px;font-weight:600"><b class="${isSelf(L.shortName(c.name)) ? "r" : "k"}">${c.pos}</b> ${esc(L.shortName(c.name))}</span>`).join("")}</div></div>`, "slide");
    }
    if (scene === "between" && !wheelTime()) {
      const last = lg?.last;
      h += panel(20, 590, 1040, 150, `<div style="display:flex;align-items:center;gap:22px;height:147px;padding:0 28px"><div style="display:flex;flex-direction:column;gap:6px">${label(last ? "Last race · Race " + nRaces : "Last race")}<span class="d gt" data-fit style="font-size:72px;max-width:560px">${esc(last?.track || "No race yet")}</span></div><div style="margin-left:auto;display:grid;grid-template-columns:repeat(3,auto);gap:30px"><div class="st"><span class="d r" style="font-size:44px">${lastPos()}</span><span class="lb" style="font-size:14px">Last</span></div><div class="st"><span class="d" style="font-size:44px">${best}</span><span class="lb" style="font-size:14px">Best</span></div><div class="st"><span class="d pu" style="font-size:44px">${fmtSR(sr?.sr)}</span><span class="lb" style="font-size:14px">SR</span></div></div></div>`, "slide");
    }
    if (scene === "ending") {
      h += `<div class="abs" style="left:60px;top:100px;display:flex;flex-direction:column;gap:18px"><div class="lb" style="color:#ff6b63"><span class="sq"></span>GG everyone</div><div class="d" style="font-size:120px;line-height:.86">Thanks for<br><span class="gt">watching</span></div></div>`;
      [[hoursLive(), "Hours"], [fmt(night.peak), "Peak"], [nRaces, "Races"]].forEach((c, i) => { h += panel(60 + i * 236, 400, 212, 136, stStat(c[0], c[1], "", 56)); });
      const st = topWithMe((lg?.standings || []).map((s) => ({ ...s })), 8);
      h += panel(60, 560, 960, 480, `<div class="pin"><div style="display:flex;justify-content:space-between">${label("Stream standings")}<span class="lb" style="font-size:12px">Points · SR</span></div><div style="display:flex;flex-direction:column">${st.length ? st.map((s) => `<div class="row${isSelf(s.name) ? " me" : ""}" style="height:50px;font-size:21px"><span class="pos" style="font-size:22px">${s.rank}</span><span class="f">${esc(s.name)}</span><span class="d" style="font-size:26px;width:70px;text-align:right">${s.pts}</span><span class="k" style="width:70px;text-align:right">${fmtSR(s.sr)}</span></div>`).join("") : `<div class="row"><span class="k">${lg?.races.some((r) => r.fun) ? "Christmas races: just for fun, no points" : "No races tonight"}</span></div>`}</div></div>`);
    }
  }
  return h;
}
function displayName(race, norm) {
  const c = L.classification(race.s).find((x) => L.normName(x.name) === norm);
  return L.shortName(c?.name || norm);
}
function topWithMe(rows, n) {
  rows = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const top = rows.slice(0, n), me = rows.find((r) => isSelf(r.name));
  if (me && !top.includes(me)) top[n - 1] = me;
  return top;
}
// GreMi's finish in the newest race tonight
function lastPos() { const r = data.league?.last, rows = r ? (r.st.rows || r.st) : [], m = rows.find((c) => isSelf(L.shortName(c.name)) || L.isMe(c.name)); return m ? "P" + m.pos : "—"; }
function hoursLive() { const m = Math.floor((Date.now() - night.start) / 60000); return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0"); }

function resultsWide() {
  const lg = data.league, r = lg?.last, waiting = lg?.live?.waiting;
  if (!r || waiting) {
    return panel(1108, 10, 802, 1060, `<div class="pin">${label(waiting ? "Race just finished" : "Race result")}<div class="d" style="font-size:84px">Race <span class="gt">result</span></div><div class="k" style="font-size:26px;margin-top:20px">${waiting ? "Results coming in…" : "No race yet tonight"}</div></div>`, "slide");
  }
  const rows = r.st.rows || r.st, me = rows.find((c) => isSelf(L.shortName(c.name))), srm = r.sr;
  const srOf = (c) => srm?.get(L.normName(c.name)) || srm?.get(L.normName(L.shortName(c.name)));
  const fast = rows.filter((c) => c.best).slice().sort((a, b) => String(a.best).localeCompare(String(b.best)))[0];
  const gainOf = (c) => (c.grid || c.pos) - c.pos;
  const most = rows.slice().sort((a, b) => gainOf(b) - gainOf(a))[0];
  const laps = rows[0]?.laps;
  const meSR = me ? srOf(me) : null;
  const cell = (v, l, cls = "") => `<div style="display:flex;flex-direction:column;gap:6px"><span class="d ${cls}" style="font-size:56px">${v}</span><span class="lb" style="font-size:13px">${l}</span></div>`;
  let h = panel(400, 640, 698, 430, `<div class="pin">${label("Race stats · " + esc(r.track))}<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:64px 20px;margin-top:auto">${
    cell(me ? "P" + me.pos : "—", "GreMi finish", "r") + cell(me?.grid ? "P" + me.grid : "—", "Started") + cell(esc(L.fmtLap(me?.best) || "—"), "GreMi best lap") +
    cell(meSR ? sign(meSR.race) : "…", "Safety rating", "pu") + cell(esc(L.fmtLap(fast?.best) || "—"), "Fastest lap · " + esc(L.shortName(fast?.name || ""))) +
    cell(most && gainOf(most) > 0 ? "▲ " + gainOf(most) : "—", "Most gained · " + esc(L.shortName(most?.name || "")), "r")}</div></div>`, "slide", "transition-delay:.15s");
  h += panel(1108, 10, 802, 1060, `<div class="pin">${label(`Race ${lg.races.length} · ${esc(r.track)}${laps ? " · " + laps + " laps" : ""}`)}<div class="d" style="font-size:84px">Race <span class="gt">result</span></div><div class="lb" style="font-size:12px;gap:16px;padding:0 14px"><span style="width:30px">Pos</span><span style="width:44px"></span><span style="flex:1">Driver</span><span style="width:150px">Team</span><span style="width:100px">Best lap</span><span style="width:60px;text-align:right">SR</span></div><div style="display:flex;flex-direction:column">${
    topWithMe(rows.map((c) => ({ ...c, name: L.shortName(c.name) })), 8).map((c, i) => { const gn = gainOf(c), s = srOf(c);
      return `<div class="row${isSelf(c.name) ? " me" : ""}" style="height:88px;font-size:24px;transition-delay:${(i * .06).toFixed(2)}s"><span class="pos">${c.pos}</span><span class="${gn >= 0 ? "up" : "dn"}" style="width:44px">${gn ? (gn > 0 ? "▲ " : "▼ ") + Math.abs(gn) : ""}</span><span class="f">${esc(c.name)}</span><span class="s" style="width:150px">${esc(c.team)}</span><span class="s" style="width:100px;color:#fff">${esc(L.fmtLap(c.best))}</span><span class="d" style="width:60px;text-align:right;font-size:24px">${s ? fmtSR(s.sr) : "…"}</span></div>`; }).join("")}</div></div>`, "slide");
  return h;
}
function endingWide() {
  const lg = data.league, top = topSupporter(), n = lg?.races.length || 0;
  let h = `<div class="abs" style="left:40px;top:120px;display:flex;flex-direction:column;gap:22px"><div class="lb" style="color:#ff6b63"><span class="sq"></span>GG everyone · see you next race night</div><div class="d" style="font-size:120px;line-height:.84">Thanks for <span class="gt">watching</span></div></div>`;
  [[hoursLive(), "Hours live"], [fmt(night.peak), "Peak viewers"], ["+" + fmt(night.follows), "New followers"], [fmt(night.subs), "New subs"], [fmt(night.chat), "Chat messages"], [n, "Races"]]
    .forEach((c, i) => { h += panel(40 + (i % 3) * 308, 330 + Math.floor(i / 3) * 202, 284, 178, stStat(c[0], c[1])); });
  h += panel(40, 734, 900, 190, `<div class="pin"><div style="display:flex;flex-direction:column;justify-content:space-between;height:100%">${label("Top supporter tonight")}<div style="display:flex;align-items:baseline;gap:22px"><span class="d" style="font-size:72px;max-width:520px;overflow:hidden;text-overflow:ellipsis">${esc(top?.name || "Everyone in chat")}</span>${top ? `<span class="d r" style="font-size:52px">${eur(top.euro)}</span>` : ""}<span class="k" style="margin-left:auto;font-size:20px">Thank you for the support</span></div></div></div>`);
  const st = topWithMe(lg?.standings || [], 8);
  h += panel(988, 330, 892, 594, `<div class="pin"><div style="display:flex;justify-content:space-between;align-items:center">${label(`Stream standings · ${n} race${n === 1 ? "" : "s"}`)}<span class="lb" style="font-size:13px;gap:0"><span style="width:70px;text-align:right">Wins</span><span style="width:90px;text-align:right">Points</span><span style="width:120px;text-align:right">SR</span></span></div><div style="display:flex;flex-direction:column;margin-top:auto">${
    st.length ? st.map((s) => `<div class="row${isSelf(s.name) ? " me" : ""}" style="height:56px"><span class="pos" style="color:${s.rank === 1 ? "#ff4d45" : "#fff"}">${s.rank}</span><span class="f">${esc(s.name)}</span><span class="s" style="width:70px;text-align:right;color:#fff">${s.wins}</span><span class="d" style="width:90px;text-align:right;font-size:28px">${s.pts}</span><span style="width:120px;text-align:right"><b class="w">${fmtSR(s.sr)}</b> ${s.chg != null ? `<span class="${s.chg >= 0 ? "up" : "dn"}">${sign(s.chg)}</span>` : ""}</span></div>`).join("") : `<div class="row"><span class="k">${lg?.races.some((r) => r.fun) ? "Christmas races: just for fun, no points" : "No races tonight"}</span></div>`}</div></div>`);
  return h;
}

// ---------------------------------------------------------------- persistent parts
let chatEl = null, stripEl = null, camEl = null, contentEl = null, decoEl = null, bgEl = null, goalsEl = null;
function decorations() {
  if (!XMAS) return "";
  let h = `<div class="snow"></div><svg style="position:absolute;left:0;top:0;z-index:51;pointer-events:none" width="${W}" height="30"><path d="M 0 6${Array.from({ length: Math.ceil(W / 64) }, (_, i) => ` Q ${i * 64 + 32} 22 ${i * 64 + 64} 6`).join("")}" stroke="#2b2430" stroke-width="2" fill="none"/></svg>`;
  const cols = ["#ff3b30", "#ffd34d", "#2ecc71", "#f4f8ff"];
  for (let i = 0, x = 26; x < W + 40; i++, x += 64) h += `<span class="bulb" style="left:${x}px;top:14px;background:${cols[i % 4]};box-shadow:0 0 10px 2px ${cols[i % 4]};animation-delay:${-(i % 5) * .5}s"></span>`;
  h += `<svg style="position:absolute;left:0;bottom:0;z-index:49;pointer-events:none;opacity:.9" width="${W}" height="26" viewBox="0 0 ${W} 26" preserveAspectRatio="none"><path d="M0 26 L0 14${Array.from({ length: Math.ceil(W / 40) }, (_, i) => ` Q ${i * 40 + 20} ${[4, 7, 10][i % 3]} ${i * 40 + 40} 14`).join("")} L${W} 26 Z" fill="#eef4ff"/></svg>`;
  return h;
}
function buildBase() {
  stage.innerHTML = "";
  bgEl = document.createElement("div"); bgEl.className = "scene"; stage.appendChild(bgEl);
  contentEl = document.createElement("div"); contentEl.className = "scene"; stage.appendChild(contentEl);
  camEl = document.createElement("div"); camEl.className = "camw"; camEl.innerHTML = `<div class="ring"></div><div class="tag"><span class="lb" style="font-size:10px;color:#ff6b63">EA</span><span class="d" style="font-size:16px">GreMi_Gaming</span></div>`; stage.appendChild(camEl);
  stripEl = document.createElement("div"); stage.appendChild(stripEl);
  goalsEl = document.createElement("div"); stage.appendChild(goalsEl);
  chatEl = document.createElement("div"); chatEl.className = "chat"; stage.appendChild(chatEl);
  alertHost = document.createElement("div"); stage.appendChild(alertHost);
  decoEl = document.createElement("div"); decoEl.className = "deco"; decoEl.style.zIndex = 52; decoEl.innerHTML = decorations(); stage.appendChild(decoEl);
}
function placeBase() {
  const l = lay();
  // backdrop + scene shades
  let bg = "";
  if (l.bg) bg = backdrop();
  if (!TALL) {
    if (["lobby", "racing", "between"].includes(scene)) bg += shadeBL();
    if (scene === "between" && !wheelTime()) bg += shadeR();
    if (scene === "fullcam") bg += `<div style="position:absolute;right:0;top:0;width:900px;height:100%;background:linear-gradient(270deg,rgba(7,6,11,.8),rgba(7,6,11,0))"></div><div style="position:absolute;left:0;bottom:0;width:100%;height:240px;background:linear-gradient(0deg,rgba(7,6,11,.82),rgba(7,6,11,0))"></div><div style="position:absolute;left:0;top:0;width:700px;height:260px;background:radial-gradient(ellipse at 0% 0%,rgba(7,6,11,.85),rgba(7,6,11,0) 70%)"></div>`;
    if (l.brand) bg += brand(l.brand);
    if (l.chip) bg += chip();
  }
  bgEl.innerHTML = bg;
  // in the TikTok full-cam scene the backdrop sits under the cam: leave the cam area (0..1150) clear
  bgEl.style.clipPath = TALL && scene === "fullcam" ? "inset(1150px 0 0 0)" : "";
  // cam frame
  if (l.cam) { const [x, y, s] = l.cam; Object.assign(camEl.style, { display: "", left: x + "px", top: y + "px", width: s + "px", height: s + "px" });
    camEl.querySelector(".ring").style.clipPath = ringPath(s, s); }
  else camEl.style.display = "none";
  // chat
  if (l.chat) { const [x, y, w, hh, al] = l.chat; Object.assign(chatEl.style, { display: "", left: x + "px", top: y + "px", width: w + "px", height: hh + "px" }); chatEl.classList.toggle("right", al === "right"); }
  else chatEl.style.display = "none";
  // TikTok goals
  goalsEl.innerHTML = l.goals ? goalsHtml(l.goals) : "";
  drawStrip();
}
let stripSig = "";
function drawStrip() {
  const l = lay();
  if (l.strip) { const [x, y, w] = l.strip; stripEl.className = "strip"; Object.assign(stripEl.style, { display: "", left: x + "px", top: y + "px", width: w + "px", height: "50px" }); }
  else if (l.sup) { const [x, y, w] = l.sup; stripEl.className = "sup"; Object.assign(stripEl.style, { display: "", left: x + "px", top: y + "px", width: w + "px", height: "64px" }); }
  else { stripEl.style.display = "none"; return; }
  const html = stripHtml(l.sup ? "sup" : "strip"), sig = html.replace(/animation-delay:[^;"]+/g, "");
  if (sig !== stripSig) { stripSig = sig; stripEl.innerHTML = html; }
}

// chat bubbles (chat.html look)
const CHAT_HIDE = +(q.get("hide") ?? 60), CHAT_MAX = 12;
function addChat(m) {
  if (/^\s*!/.test(m.text)) return;
  const el = document.createElement("div");
  el.className = `cm ${C.tier(m)}${m.roles.has("first") ? " first" : ""}`;
  el.innerHTML = C.who(m) + m.html;
  chatEl.appendChild(el);
  while (chatEl.children.length > CHAT_MAX) chatEl.firstChild.remove();
  while (chatEl.children.length > 1 && chatEl.firstChild.offsetTop < 0) chatEl.firstChild.remove();   // keep inside the box
  if (CHAT_HIDE > 0) setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 700); }, CHAT_HIDE * 1000);
}

// alerts: one at a time, slide in from the right
let alertHost = null; const alertQ = []; let alertBusy = false;
const ALERT_SECS = +(q.get("secs") || 6);
function alert(a) { if (LAYER === "bg") return; alertQ.push(a); if (alertQ.length > 30) alertQ.shift(); nextAlert(); }
function nextAlert() {
  if (alertBusy || !alertQ.length || !alertHost) return;
  alertBusy = true;
  const a = alertQ.shift(), [x, y, w, side] = lay().alert, g = gv(), tall = TALL;
  const hgt = a.boost ? 144 : tall ? 120 : 104;
  const right = tall || side === "left" ? `left:${x}px` : `right:${x}px`;   // landscape: x is the gap to the right edge
  const valCls = a.cls === "amt" ? "amt" : a.cls;
  alertHost.innerHTML = `<div class="p slide" style="${right};top:${y}px;width:${w}px;height:${hgt}px;z-index:40"><div class="bar"></div><div style="display:flex;flex-direction:column;justify-content:center;gap:12px;height:${hgt - 4}px;padding:0 ${tall ? 28 : 22}px"><div style="display:flex;align-items:center;gap:${tall ? 22 : 16}px"><span class="sq${a.red ? "" : " a"}" style="width:14px;height:${tall ? 44 : 40}px"></span><div style="display:flex;flex-direction:column;gap:4px;min-width:0"><span class="lb" style="font-size:13px">${esc(a.label)}</span><span class="d" style="font-size:${tall ? 40 : 34}px;overflow:hidden;text-overflow:ellipsis">${esc(a.name)}</span></div><span class="d" style="margin-left:auto;font-size:${tall ? 34 : 26}px"><span class="${valCls}"${valCls === "amt" ? ' style="font-size:inherit"' : ""}>${esc(a.value)}</span></span></div>${a.boost && g ? `<div style="display:flex;flex-direction:column;gap:6px">${meter(g.pct)}<span class="k" style="font-size:16px">${fmt(g.points)} / ${fmt(g.goal)} points · €${g.euro} prize</span></div>` : ""}</div></div>`;
  const el = alertHost.firstChild;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
  setTimeout(() => { el.classList.remove("in"); setTimeout(() => { alertHost.innerHTML = ""; alertBusy = false; nextAlert(); }, 750); }, ALERT_SECS * 1000);
}

// ---------------------------------------------------------------- render loop
let contentSig = "";
// shrink [data-fit] titles until they fit their box (long track names, "Join the lobby")
function fitText(root) {
  root.querySelectorAll("[data-fit]").forEach((el) => {
    el.style.overflow = "hidden"; el.style.display = "block";
    let fs = parseFloat(el.style.fontSize) || 72;
    el.dataset.fit = el.dataset.fit || fs; fs = +el.dataset.fit; el.style.fontSize = fs + "px";
    while (el.scrollWidth > el.clientWidth + 1 && fs > 24) { fs -= 2; el.style.fontSize = fs + "px"; }
  });
}
document.fonts?.ready.then(() => contentEl && fitText(contentEl));
function renderContent(slideIn) {
  const html = content();
  if (!slideIn && html === contentSig) return;
  contentSig = html;
  contentEl.innerHTML = html;
  fitText(contentEl);
  const slides = contentEl.querySelectorAll(".p.slide");
  if (slideIn) requestAnimationFrame(() => requestAnimationFrame(() => slides.forEach((s) => s.classList.add("in"))));
  else slides.forEach((s) => { s.style.transition = "none"; s.classList.add("in"); s.querySelectorAll(".row").forEach((r) => (r.style.transition = "none")); });
}
function setScene(s) {
  if (!s || s === scene && contentEl) return;
  scene = s; sceneAt = Date.now();
  document.body.dataset.scene = s;
  if (LAYER === "bg") return renderBg();
  placeBase(); renderContent(true);
}
function refresh() {
  if (!contentEl) return;
  if (LAYER === "bg") return;
  drawStrip();
  const l = lay(); if (l.goals) goalsEl.innerHTML = goalsHtml(l.goals);
  if (!TALL && scene === "between" && shadeSig !== wheelTime()) { shadeSig = wheelTime(); placeBase(); }
  renderContent(false);
}
let shadeSig = null;
let soon = 0; function refreshSoon() { clearTimeout(soon); soon = setTimeout(refresh, 500); }
function renderBg() {   // ?layer=bg: the dark backdrop behind the squeezed game (Results) and the full-screen scenes
  stage.innerHTML = `<div class="scene">${backdrop()}</div>`;   // snow and lights come from the overlay on top
}
setInterval(() => { const c = contentEl?.querySelector("[data-clock]"); if (c) c.textContent = countdown(); }, 250);

// ---------------------------------------------------------------- OBS scene following
function followObs() {
  const o = window.obsstudio; if (!o || q.get("s")) return;
  try { o.getCurrentScene((sc) => setScene(sceneOf(sc?.name))); } catch { /* old OBS or no permission */ }
  window.addEventListener("obsStreamingStarted", () => { onAir(); refresh(); });
  window.addEventListener("obsSceneChanged", (e) => setScene(sceneOf(e.detail?.name)));
}

// ---------------------------------------------------------------- demo
function demo() {
  night = freshNight(); night.start = Date.now() - 121 * 60e3; night.peak = 41; night.follows = 12; night.subs = 3; night.chat = 1284;
  night.latest = { name: "Jari_APD11", platform: "twitch", shown: "€5.00" }; night.follower = { name: "markbonner189", platform: "tiktok" };
  night.support = { a: { name: "Jari_APD11", platform: "twitch", euro: 10 } }; night.likers = { ebenflash: 2410, markbonner189: 1180, "lisa.f1": 860 }; night.likes = 742; night.ttFollows = 31;
  data.socials = { followers: { twitch: 1700, youtube: 2800, tiktok: 4304 }, viewers: { twitch: 18, youtube: 9, tiktok: 14 } };
  data.giveaway = { bar: { points: 3100, goal: 5000, euro: 10, status: "filling" }, tiktok: { likes: 742, like_goal: 1000, follows: 31 } };
  data.queue = ["ebenflash", "lisa.f1", "Timur_fck", "spicychicken87", "NEX"]; data.track = data.track || "Spain"; data.liveSession = "5 laps";
  const drivers = [["sprintstar-1", "Mercedes", "1:10.284", 9, 78.2, 3, 142, 2.1], ["Thimopro123", "RB", "1:10.511", 5, 69.0, 0, 47, .6], ["GreMi_Gaming", "RB", "1:10.640", 2, 70.3, 0, 88, 1.4],
    ["NEX", "Audi", "1:10.702", 9, 74.9, 1, 101, 1.2], ["pensadorr", "Red Bull Racing", "1:10.915", 11, 80.5, 1, 118, .8], ["zynwav", "Red Bull Racing", "1:11.020", 8, 66.4, 0, 30, .2],
    ["Hamburgeross", "Cadillac", "1:11.188", 4, 61.7, 0, 22, -.3], ["Slywhite", "McLaren", "1:11.240", 13, 72.4, 0, 58, -.9]];
  const rows = drivers.map((d, i) => ({ name: d[0], team: d[1], best: d[2], grid: d[3], pos: i + 1, laps: 5 }));
  const sr = new Map(drivers.map((d) => [L.normName(d[0]), { sr: d[4], race: d[0] === "GreMi_Gaming" ? 1.4 : .5 }]));
  const s = { "classification-data": drivers.map((d, i) => ({ "driver-name": d[0], team: d[1], "final-classification": { position: i + 1 } })) };
  const last = { track: "Brazil", s, st: { rows }, sr };
  data.league = { races: [1, 2, 3, 4].map(() => last), mine: [{ pos: 7 }, { pos: 6 }, { pos: 3 }, { pos: 4 }, { pos: 6 }, { pos: 6 }, { pos: 3 }].slice(0, 4), last,
    standings: drivers.map((d) => ({ name: d[0], pts: d[6], wins: d[5], sr: d[4], chg: d[7] })).sort((a, b) => b.pts - a.pts),
    me: { sr: 70.3, history: [60, 63, 62, 66, 68, 70.3].map((v) => ({ sr: v })) }, live: null };
  if (q.get("challenge")) plan = { challenge: { text: q.get("challenge"), at: Date.now() }, left: { n: +(q.get("left") || 3), at: Date.now() } };
  else plan = {};
  const demoChat = [["twitch", "hiddegaming", "#00d26a", "clean drivers only, lets go", ["mod"], [C.BADGE.mod]], ["tiktok", "ebenflash", null, "gremi can you invite me", []],
    ["twitch", "Jari_APD11", "#c7a6ff", "that start was insane", ["sub"], [C.BADGE.sub]], ["youtube", "Timur_fck", "#ff6b6b", "what track is next?", ["sub"], [C.BADGE.member]],
    ["twitch", "spicychicken87", "#ff7b00", "p3 again lets goo", []], ["twitch", "GreMi_Gaming", "#ffcf40", "Austria, then Brazil", ["broadcaster"], [C.BADGE.owner]]];
  demoChat.forEach(([platform, name, color, text, roles, badges]) => addChat({ platform, name, color, text, html: C.esc(text), roles: new Set(roles), badges: badges || [] }));
  if (q.get("alert")) {
    const A = { follow: ["follow", "New follower", "markbonner189", "Twitch", "k"], sub: ["sub", "New subscriber", "Jari_APD11", "6 months", "pu"], tip: ["tip", "Tip", "Timur_fck", "€5.00", "amt", 1],
      gift: ["gift", "TikTok gift", "ebenflash", "10x Rose", "r", 1], raid: ["raid", "Raid", "spicychicken87", "24 viewers", "pu"], bits: ["bits", "Bits", "hiddegaming", "500 bits", "pu"],
      boost: ["boost", "Giveaway boost", "lisa.f1", "+250 pts", "r", 1, 1] };
    const loop = q.get("alert") === "all" ? Object.keys(A) : [q.get("alert")];
    let i = 0; const go = () => { const a = A[loop[i++ % loop.length]]; if (a) alert({ kind: a[0], label: a[1], name: a[2], value: a[3], cls: a[4], red: !!a[5], boost: !!a[6] }); };
    go(); setInterval(go, (ALERT_SECS + 1) * 1000);
  }
}

// ---------------------------------------------------------------- start
if (LAYER === "bg") { renderBg(); }
else {
  buildBase(); placeBase(); renderContent(true);
  if (DEMO) { demo(); refresh(); }
  else {
    C.connectSB({ chat: onChat, event: onEvent }); C.connectTF({ chat: onChat, event: onEvent }); connectTips(); connectLikes();
    pollSocials(); pollGiveaway(); pollQueue(); pollLive(); pollLeague(); pollMode();
    setInterval(pollMode, 60000); setInterval(pollSocials, 10000); setInterval(pollGiveaway, 5000); setInterval(pollQueue, 8000); setInterval(pollLive, 15000); setInterval(pollLeague, 20000);
  }
}
document.body.dataset.scene = scene;
followObs();
window.addEventListener("obsSourceActiveChanged", (e) => { if (e.detail?.active && !DEMO) { pollLeague(); pollQueue(); } });
