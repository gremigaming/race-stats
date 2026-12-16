// GridMi Desktop: local web server.
// Serves the GridMi site from the app's own copy (dist/), at the same address
// layout as the website (/race-stats/...). Anything the app does not have
// locally (league data, track images, ...) is fetched from the website, so the
// app works exactly like https://gremigaming.github.io/race-stats/.
// Later, a local "league" folder (made on this PC) is served before the website.

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const BASE = "/race-stats/";
const SITE = "https://gremigaming.github.io";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".gz": "application/gzip",
  ".txt": "text/plain; charset=utf-8",
};

// Returns an existing file inside root for this url path, or null.
function localFile(root, urlPath) {
  if (!root) return null;
  const rel = decodeURIComponent(urlPath).replace(/^\/+/, "");
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null; // no ../ tricks
  try {
    const st = fs.statSync(full);
    if (st.isFile()) return full;
    if (st.isDirectory()) {
      const idx = path.join(full, "index.html");
      if (fs.existsSync(idx)) return idx;
    }
  } catch {}
  return null;
}

function sendFile(res, file) {
  const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Cache-Control": file.endsWith(".html") ? "no-store" : "public, max-age=300",
  });
  fs.createReadStream(file).pipe(res);
}

async function sendFromWebsite(req, res, url) {
  try {
    const upstream = await fetch(SITE + url.pathname + url.search, {
      headers: { "User-Agent": "GridMi-Desktop" },
      cache: "no-store",
    });
    const headers = { "Cache-Control": "no-store" };
    const type = upstream.headers.get("content-type");
    if (type) headers["Content-Type"] = type;
    res.writeHead(upstream.status, headers);
    if (req.method === "HEAD" || !upstream.body) return res.end();
    const reader = upstream.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Could not reach the GridMi website: " + err.message);
  }
}

// distDir: the built site. localDir (optional): data made on this PC,
// laid out like the site (e.g. localDir/league/index.json).
function startServer({ distDir, localDir = null, port = 0 }) {
  const dist = path.resolve(distDir);
  const local = localDir ? path.resolve(localDir) : null;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/" || url.pathname === "/race-stats") {
      res.writeHead(302, { Location: BASE });
      return res.end();
    }
    if (!url.pathname.startsWith(BASE)) {
      res.writeHead(404);
      return res.end();
    }
    const inner = url.pathname.slice(BASE.length - 1); // keeps the leading /

    const file = localFile(local, inner) || localFile(dist, inner);
    if (file) return sendFile(res, file);

    // Not in the app: page routes get the app, data comes from the website.
    const looksLikeFile = path.extname(inner) !== "";
    if (!looksLikeFile) return sendFile(res, path.join(dist, "index.html"));
    return sendFromWebsite(req, res, url);
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}${BASE}` });
    });
  });
}

module.exports = { startServer };

if (require.main === module) {
  // Test run without Electron: node server.cjs <dist> [port]
  startServer({ distDir: process.argv[2] || "dist", port: Number(process.argv[3] || 0) }).then(
    ({ url }) => console.log("GridMi running at " + url),
  );
}
