// GridMi as a Claude app: the bridge.
// A Claude app page may not load anything from the internet itself, but its
// desktop app can run programs on this PC. So every request the site makes to
// another address (race data, live data, maps) is fetched by curl.exe on this
// PC and handed back to the page as if it came straight from the internet.
// Requests for site files the app does not carry (league data) go to the
// website. The site's own code stays the same.
(() => {
  "use strict";
  const SITE = "https://gremigaming.github.io/race-stats/";
  const ownBase = new URL("./", location.href);
  const nativeFetch = window.fetch.bind(window);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- which files the app carries
  let files = null;
  const filesReady = nativeFetch("app-files.json")
    .then((r) => r.json())
    .then((list) => (files = new Set(list)))
    .catch(() => (files = new Set()));

  // ---------- the desktop app (asks for access once, from a click)
  let desktop = null;
  let tmp = null;
  let ready;
  const desktopReady = new Promise((r) => (ready = r));

  function screen(html, button, onClick) {
    let box = document.getElementById("gm-bridge");
    if (!box) {
      box = document.createElement("div");
      box.id = "gm-bridge";
      box.style.cssText =
        "position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#0b0b0f;color:#e8e8ee;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px";
      document.documentElement.appendChild(box);
    }
    box.innerHTML = `<div style="max-width:420px"><img src="gremigaming-logo.jpg" alt="" style="width:72px;height:72px;border-radius:16px;margin-bottom:16px"><p style="margin:0 0 20px">${html}</p></div>`;
    if (button) {
      const b = document.createElement("button");
      b.textContent = button;
      b.style.cssText =
        "font:600 16px system-ui,sans-serif;padding:12px 22px;border-radius:10px;border:0;background:#e10652;color:#fff;cursor:pointer;min-height:44px";
      b.onclick = onClick;
      box.firstChild.appendChild(b);
    }
  }
  const closeScreen = () => document.getElementById("gm-bridge")?.remove();

  function setIcon(d) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const g = c.getContext("2d");
      g.beginPath();
      g.roundRect(0, 0, 256, 256, 56);
      g.clip();
      g.drawImage(img, 0, 0, 256, 256);
      d.app.dock.setIcon(c.toDataURL("image/png")).catch(() => {});
    };
    img.src = "gremigaming-logo.jpg";
  }

  async function start() {
    let d = null;
    for (let i = 0; i < 200 && !window.claude?.use; i++) await sleep(50);
    try {
      d = await window.claude?.use?.("desktop");
    } catch {}
    const whenReady = () => document.readyState !== "loading" ? Promise.resolve() : new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
    await whenReady();

    if (!d?.childProcess) {
      const state = await d?.install?.state().catch(() => "unavailable");
      const offer = (s) => {
        if (s === "available" || (s === "installed" && d.install.open)) {
          const open = s === "installed";
          screen(
            "GridMi runs as an app on your PC, so it can load the race data.",
            open ? "Open GridMi" : "Install GridMi",
            () => d.install[open ? "open" : "request"]().then(offer, () => {}),
          );
        } else if (s !== "opened" && s !== "cancelled") {
          screen("GridMi works only as an app: open this page in the Claude desktop app and choose Install as app.");
        }
      };
      offer(state);
      return; // requests to other addresses stay waiting: they cannot work here
    }

    setIcon(d);
    const askAccess = () =>
      new Promise((resolve) => {
        screen(
          "GridMi loads race data through your PC. Allow it once and it remembers.",
          "Allow access",
          async () => {
            const s = await d.permissions.request(["full-access"]).catch(() => ({}));
            if (s["full-access"] === "granted") resolve();
            else if (s["full-access"] === "denied")
              screen("Access is off. Turn it on in the app's permissions.", "Permissions", () => d.permissions.manage().catch(() => {}));
          },
        );
      });
    const state = await d.permissions.state("full-access").catch(() => "prompt");
    if (state !== "granted") await askAccess();
    closeScreen();

    desktop = d;
    tmp = (await d.os.tmpdir()) + "\\gridmi";
    await d.fs.mkdir(tmp, { recursive: true }).catch(() => {});
    cacheDir = (await d.os.homedir()) + "\\GridMi\\cache";
    await d.fs.mkdir(cacheDir, { recursive: true }).catch(() => (cacheDir = null));
    ready();
  }
  start();
  // For pc.js (uploaders panel): the desktop API once access is granted.
  window.__gmDesktop = desktopReady.then(() => desktop);

  // ---------- requests through curl.exe
  // GET requests are gathered for a moment and fetched by one curl.exe run
  // (in parallel). Race files never change (their address holds their hash),
  // so they are kept in a cache folder and load from disk the next time.
  let n = 0;
  let cacheDir = null;
  const cacheName = (url) =>
    /\/objects\/[0-9a-f]{2}\/[0-9a-f]{64}\//.test(url)
      ? url.replace(/^https?:\/\//, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-180)
      : null;

  function runCurl(args) {
    return new Promise((resolve, reject) => {
      const p = desktop.childProcess.spawn("curl.exe", args);
      let text = "";
      p.stdout.on("data", (c) => (text += c));
      p.on("error", reject);
      p.on("exit", (code) => resolve({ text, code }));
    });
  }

  async function toResponse(file, status, type, method) {
    const body =
      [101, 204, 205, 304].includes(status) || method === "HEAD"
        ? null
        : await desktop.fs.readFile(file).catch(() => new Uint8Array());
    const h = new Headers();
    if (type) h.set("content-type", type);
    return new Response(body, { status: status < 200 ? 200 : status, headers: h });
  }

  let parallel = true; // turned off if this PC's curl is too old for --parallel
  let batch = [];
  let timer = null;
  let active = 0;
  const waiting = [];
  function flush() {
    timer = null;
    if (!batch.length) return;
    if (active >= 3) return void (timer = setTimeout(flush, 20));
    const jobs = batch.splice(0, 60);
    if (batch.length) timer = setTimeout(flush, 0);
    active++;
    runBatch(jobs).finally(() => active--);
  }
  async function runBatch(jobs) {
    const args = ["-sS", "-L", "--compressed", "-A", "GridMi-Claude-App",
      "-w", "%{http_code} %{filename_effective} %{content_type}\n"];
    if (parallel) args.push("-Z", "--parallel-max", "12");
    for (const j of jobs) args.push("-o", j.file, j.url);
    try {
      const { text, code } = await runCurl(args);
      if (parallel && code === 2 && !text.trim()) {
        parallel = false; // unknown option: run the same files one by one
        return runBatch(jobs);
      }
      const byFile = new Map();
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^(\d{3}) (.+?\.bin)(?: (.*))?$/);
        if (m) byFile.set(m[2].toLowerCase(), { status: Number(m[1]), type: m[3] || "" });
      }
      for (const j of jobs) {
        const r = byFile.get(j.file.toLowerCase());
        if (!r || !r.status) j.reject(new TypeError("Failed to fetch " + j.url));
        else j.resolve(r);
      }
    } catch (e) {
      for (const j of jobs) j.reject(e);
    }
  }
  // Small "Loading race data" note while downloads run.
  let pending = 0;
  let pill = null;
  function progress(delta) {
    pending += delta;
    if (!pill && pending > 5) {
      pill = document.createElement("div");
      pill.style.cssText =
        "position:fixed;right:16px;bottom:16px;z-index:2147483646;padding:8px 14px;border-radius:999px;background:#17171d;color:#c9c9d3;font:13px system-ui,sans-serif;border:1px solid #2a2a33;pointer-events:none";
      document.documentElement.appendChild(pill);
    }
    if (pill) {
      if (pending > 0) pill.textContent = `Loading race data (${pending} files left)`;
      else (pill.remove(), (pill = null));
    }
  }
  function download(url, file) {
    progress(1);
    return new Promise((resolve, reject) => {
      batch.push({
        url,
        file,
        resolve: (v) => (progress(-1), resolve(v)),
        reject: (e) => (progress(-1), reject(e)),
      });
      if (!timer) timer = setTimeout(flush, 15);
    });
  }

  async function viaPC(url, method, headers, signal) {
    await desktopReady;
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const aborted = new Promise((_, reject) =>
      signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))),
    );
    aborted.catch(() => {});
    const cached = method === "GET" && cacheDir && cacheName(url);
    if (cached) {
      const path = `${cacheDir}\\${cached}`;
      if (await desktop.fs.exists(path).catch(() => false)) {
        return toResponse(path, 200, url.endsWith(".json") ? "application/json" : "", "GET");
      }
    }
    const file = `${tmp}\\${Date.now()}-${n++}.bin`;
    try {
      let r;
      if (method === "GET" && ![...headers.keys()].length) {
        r = await Promise.race([download(url, file), aborted]);
      } else {
        const args = ["-sS", "-L", "--compressed", "-A", "GridMi-Claude-App", "-o", file,
          "-w", "%{http_code} %{filename_effective} %{content_type}"];
        if (method !== "GET") args.push("-X", method);
        if (method === "HEAD") args.push("-I");
        for (const [k, v] of headers) args.push("-H", `${k}: ${v}`);
        args.push(url);
        const { text } = await Promise.race([runCurl(args), aborted]);
        const m = text.trim().match(/^(\d{3}) (.+?\.bin)(?: (.*))?$/);
        r = { status: m ? Number(m[1]) : 0, type: m?.[3] || "" };
        if (!r.status) throw new TypeError("Failed to fetch " + url);
      }
      if (cached && r.status === 200) {
        await desktop.fs.copyFile(file, `${cacheDir}\\${cached}`).catch(() => {});
      }
      return await toResponse(file, r.status, r.type, method);
    } finally {
      desktop?.fs.rm(file, { force: true }).catch(() => {});
    }
  }

  // Where a request really goes: null = the app's own file.
  async function target(url) {
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.origin !== location.origin) return url.href;
    await filesReady;
    const path = url.pathname.startsWith(ownBase.pathname) ? url.pathname.slice(ownBase.pathname.length) : null;
    if (path === null) return null;
    if (path === "" || files.has(decodeURIComponent(path))) return null;
    return SITE + path + url.search;
  }

  window.fetch = async function (input, init = {}) {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input), location.href);
    const where = await target(url);
    if (!where) return nativeFetch(input, init);
    const method = (init.method || req?.method || "GET").toUpperCase();
    const headers = new Headers(init.headers || req?.headers || {});
    return viaPC(where, method, headers, init.signal || req?.signal);
  };

  // ---------- background workers (race replay chunks)
  // A worker's own requests can't go through the PC, so a message asking a
  // worker to load {url} gets the bytes downloaded here first, as {buf}.
  const NativeWorker = window.Worker;
  window.Worker = class extends NativeWorker {
    postMessage(data, transfer) {
      if (data && typeof data === "object" && typeof data.url === "string" && !data.buf) {
        const send = (extra) => super.postMessage({ ...data, ...extra }, extra.buf ? [extra.buf] : []);
        target(new URL(data.url, location.href))
          .then(async (where) => {
            if (!where) return send({});
            const r = await viaPC(where, "GET", new Headers());
            if (!r.ok) return send({ error: String(r.status) });
            send({ buf: await r.arrayBuffer() });
          })
          .catch((e) => send({ error: String(e) }));
        return;
      }
      return transfer === undefined ? super.postMessage(data) : super.postMessage(data, transfer);
    }
  };

  // ---------- pictures from other addresses (flags, track photos)
  const pictures = new Map();
  async function picture(src) {
    if (!pictures.has(src)) {
      pictures.set(
        src,
        (async () => {
          const where = await target(new URL(src, location.href));
          if (!where) return src;
          const r = await viaPC(where, "GET", new Headers());
          return r.ok ? URL.createObjectURL(await r.blob()) : src;
        })().catch(() => src),
      );
    }
    return pictures.get(src);
  }
  function fixImage(img) {
    const src = img.getAttribute("src");
    if (!src || src.startsWith("data:") || src.startsWith("blob:") || img.dataset.gmSrc === src) return;
    img.dataset.gmSrc = src;
    target(new URL(src, location.href)).then((where) => {
      if (!where) return;
      picture(src).then((blob) => {
        if (img.getAttribute("src") === src && blob !== src) {
          img.dataset.gmSrc = blob;
          img.src = blob;
        }
      });
    });
  }
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "attributes") fixImage(m.target);
      else
        for (const node of m.addedNodes)
          if (node.nodeType === 1) {
            if (node.tagName === "IMG") fixImage(node);
            node.querySelectorAll?.("img").forEach(fixImage);
          }
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });

  // new Image().src = ... (track map tiles, car pictures)
  const srcDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    configurable: true,
    enumerable: srcDesc.enumerable,
    get() {
      return srcDesc.get.call(this);
    },
    set(value) {
      const v = String(value);
      if (v.startsWith("data:") || v.startsWith("blob:")) return srcDesc.set.call(this, v);
      target(new URL(v, location.href)).then((where) =>
        where ? picture(v).then((b) => srcDesc.set.call(this, b)) : srcDesc.set.call(this, v),
      );
    },
  });
})();
