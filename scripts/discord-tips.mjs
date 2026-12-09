// Renders every driver's "Driving tips" (personal SR page) as a picture for
// Race Control's /dt command in Discord: <dist>/discord/tips/<slug>.png, listed in
// <dist>/discord/tips.json as { generated, drivers: { "<name>": { picture, hash } } }.
// The hash only changes when the tips card does, so Race Control can cache the picture.
//
//   node scripts/discord-tips.mjs <dist>                  the build (served on localhost)
//   node scripts/discord-tips.mjs <outdir> --base <url>   test against a live site
//   ... --only "Name,Other name"                          a few drivers only
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
const require = createRequire(process.cwd() + "/");
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : null;
};
const liveBase = opt("--base");
const only = opt("--only");
const [dist] = args;
// Bump on a visual change: every hash changes, so cached pictures are dropped
const LAYOUT = "2"; // 2: race dates on the card (GreMi 2026-12-09)

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml",
  ".woff2": "font/woff2" };
let server = null;
if (!liveBase) {
  server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/race-stats\//, "");
    let file = join(dist, path);
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  }).listen(4175);
}
const base = (liveBase ?? "http://localhost:4175/race-stats/").replace(/\/?$/, "/");
const out = join(dist, "discord");
const tipsOut = join(out, "tips");
mkdirSync(tipsOut, { recursive: true });

// Same names and ranks as the bot (race-control-stats bot/links.py)
const HIDDEN = / #\d+$/;
const RANKS = [["S+", 100, "#fcd34d"], ["S", 90, "#c084fc"], ["A", 70, "#4ade80"], ["B", 50, "#facc15"],
  ["C", 40, "#fbbf24"], ["D", 30, "#fb923c"], ["E", 20, "#f87171"], ["F", -1, "#dc2626"]];
const rankOf = (sr) => RANKS.find(([, low]) => sr >= low);
const slug = (name) => {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "driver";
  return `${s}-${createHash("sha256").update(name).digest("hex").slice(0, 6)}`;
};

const safetyFile = liveBase ? null : join(dist, "league", "safety.json");
const safety = safetyFile && existsSync(safetyFile)
  ? JSON.parse(readFileSync(safetyFile, "utf8"))
  : await (await fetch(`${base}league/safety.json`)).json();
let drivers = (safety.drivers ?? []).filter((d) => !HIDDEN.test(d.name));
if (only) {
  const want = new Set(only.split(",").map((s) => s.trim().toLowerCase()));
  drivers = drivers.filter((d) => want.has(d.name.toLowerCase()));
}

// The races the tips look at: the SR's counted races (weight > 0), as in src/league/tips.ts.
// GreMi 2026-12-09: drivers thought old tips were new, so the card and /dt say which races.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOf = (file) => file.match(/(\d{4})_(\d{2})_(\d{2})_\d{2}_\d{2}_\d{2}\.json$/)?.slice(1, 4).join("-") ?? null;
const shortDay = (day) => `${+day.slice(8, 10)} ${MONTHS[+day.slice(5, 7) - 1]}`;
function racesSpan(d) {
  const days = (d.sessions ?? []).filter((s) => s.race && (s.weight ?? 0) > 0).map((s) => dayOf(s.file)).filter(Boolean).sort();
  if (!days.length) return null;
  const from = days[0], to = days[days.length - 1];
  const n = days.length;
  return { races: n, from, to,
    text: `From your last ${n} race${n === 1 ? "" : "s"}: ${shortDay(from)}${from === to ? "" : ` to ${shortDay(to)}`}` };
}

const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2, timezoneId: "Europe/Amsterdam" });
await page.addInitScript(() => localStorage.setItem("league-driver-onboarding-dismissed", "true"));

// The personal SR page shows tips in a tab since 1 Dec 2026 (option C): open it, then wait for the tips
const TAB = "button[role=tab]:has-text('Driving tips')";
const TIPS = process.env.TIPS_SELECTOR ?? "[data-driving-tips]";
const openTips = async (timeout) => {
  // the last driver's picture card sits on top of the page: take it away first, or it catches the click
  await page.evaluate(() => document.getElementById("dt-card")?.remove());
  await page.waitForSelector(TAB, { timeout });
  await page.click(TAB, { timeout: 10_000 });
  await page.waitForSelector(TIPS, { timeout: 15_000 });
};
const keyOf = (name) => name.replace(/\s+/g, " ").trim().toLowerCase();
const index = {};
let first = true;
for (const d of drivers) {
  const query = `?tab=personal&driver=${encodeURIComponent(keyOf(d.name))}`;
  try {
    if (first) {
      await page.goto(`${base}all/safety${query}`);
      await openTips(90_000);
      first = false;
    } else {
      // In-app navigation: the league data stays loaded, so each driver takes about a second
      await page.evaluate((q) => {
        history.pushState({}, "", location.pathname + q);
        dispatchEvent(new PopStateEvent("popstate"));
      }, query);
      await openTips(15_000);
    }
    await page.waitForTimeout(700);
    const [rank, , colour] = rankOf(d.sr ?? 0);
    const span = racesSpan(d);
    const text = await page.evaluate(({ name, sr, rank, colour, races, provisional, banned, span }) => {
      document.getElementById("dt-card")?.remove();
      const section = document.querySelector("[data-driving-tips]") ?? document.querySelector("[role=tabpanel]");
      if (!section) throw new Error("no tips section");
      const card = document.createElement("div");
      card.id = "dt-card";
      card.style.cssText = "position:absolute;left:0;top:0;z-index:2147483647;width:1040px;padding:28px;"
        + "background:#0b0b0c;font-family:inherit";
      const head = document.createElement("div");
      head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 4px 18px";
      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
      head.innerHTML =
        `<div style="min-width:0"><div style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#a1a1aa;font-weight:600">GreMi Gang · Driving tips</div>`
        + `<div style="font-size:30px;font-weight:700;color:#fafafa;line-height:1.2;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(name)}</div>`
        + (span ? `<div style="font-size:13px;color:#a1a1aa;margin-top:4px">${esc(span)}</div>` : "") + `</div>`
        + (banned ? "" :
          `<div style="display:flex;align-items:center;gap:12px;flex-shrink:0">`
          + `<div style="text-align:right"><div style="font-size:12px;color:#a1a1aa">Safety rating${provisional ? " · provisional" : ""}</div>`
          + `<div style="font-family:ui-monospace,monospace;font-size:26px;font-weight:700;color:#fafafa">${sr.toFixed(1)}</div></div>`
          + `<div style="width:52px;height:52px;border-radius:12px;display:flex;align-items:center;justify-content:center;`
          + `font-size:24px;font-weight:800;color:${colour};background:${colour}22;border:1px solid ${colour}55">${esc(rank)}</div></div>`);
      const body = section.cloneNode(true);
      // Nothing to click in a picture: no incident lists, no "more tips"
      body.querySelectorAll("button").forEach((b) => {
        b.parentElement?.remove();
      });
      card.append(head, body);
      const foot = document.createElement("div");
      foot.style.cssText = "margin:14px 4px 0;font-size:12px;color:#71717a;display:flex;justify-content:space-between";
      foot.innerHTML = "<span>Watch the incidents on your personal SR page</span><span>gremigaming.github.io/race-stats</span>";
      card.append(foot);
      document.body.append(card);
      // Only the card on the page, so nothing behind it shows through at the edges
      for (const el of document.body.children) if (el !== card) el.style.visibility = "hidden";
      return body.innerText;
    }, { name: d.name, sr: d.sr ?? 0, rank, colour, races: d.races ?? 0, provisional: !!d.provisional, banned: !!d.banned, span: span?.text });
    const file = `${slug(d.name)}.png`;
    await page.locator("#dt-card").screenshot({ path: join(tipsOut, file) });
    await page.evaluate(() => {
      for (const el of document.body.children) el.style.visibility = "";
    });
    const hash = createHash("sha256").update(LAYOUT + d.name + (d.sr ?? "") + (span?.text ?? "") + text).digest("hex").slice(0, 12);
    index[d.name] = { picture: `tips/${file}`, hash, ...(span ? { races: span.races, from: span.from, to: span.to } : {}) };
  } catch (e) {
    console.log(`tips picture for ${d.name} failed: ${String(e.message ?? e).split("\n")[0]}`);
    if (first) break; // the page never loaded: no point trying everyone
  }
}
writeFileSync(join(out, "tips.json"), JSON.stringify({ generated: new Date().toISOString(), drivers: index }, null, 1));
console.log(`discord tips pictures: ${Object.keys(index).length} of ${drivers.length} drivers`);
await browser.close();
server?.close();
