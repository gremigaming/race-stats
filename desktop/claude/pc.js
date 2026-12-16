// GridMi Claude app: the "PC" panel. Runs GreMi's PC scripts (race uploader with
// the telemetry recorder, stream uploader, clip uploader) inside the app, restarts
// them when they stop, and shows their status and output. Replaces the .bat files.
// The scripts themselves are unchanged: the app keeps a copy in
// %USERPROFILE%\GridMi\scripts and updates it from GitHub when they aren't running.
(() => {
  "use strict";
  const RAW = "https://raw.githubusercontent.com/gremigaming/race-stats/main/uploader/";
  // GreMi, 16 Dec 2026: the GridMi Hub (race-stats hub/) is the live race server on this PC. The OBS
  // overlay reads it straight from here (~0.3 s behind the game). It's installed on first start:
  // Python's small embeddable build from python.org and one zip from GitHub, nothing to set up.
  const HUB_ZIP = "https://raw.githubusercontent.com/gremigaming/race-stats/main/hub/gridmi-hub.zip";
  const PY_ZIP = "https://www.python.org/ftp/python/3.12.8/python-3.12.8-embed-amd64.zip";
  const SCRIPTS = [
    {
      id: "hub",
      name: "GridMi Hub",
      what: "Live race on this PC for the OBS overlay (fast)",
      hub: true,
    },
    {
      id: "race",
      name: "Race uploader",
      what: "Race files, live data and your telemetry",
      file: "RaceUploader.ps1",
      config: "GreMiRaceUploader\\config.json",
      startup: "GreMi Race Uploader.bat",
      fetch: [["RaceUploader.ps1", RAW + "RaceUploader.ps1"], ["TelemetryRecorder.cs", RAW + "TelemetryRecorder.cs"], ["ClassificationCapture.ps1", RAW + "ClassificationCapture.ps1"]],
    },
    {
      id: "stream",
      name: "Stream uploader",
      what: "Voice track, cuts and best moments of each stream",
      file: "StreamUploader.ps1",
      config: "GreMiStreamUploader\\config.json",
      startup: "GreMi Stream Uploader.bat",
      // clip-studio is private: fetched with the stream uploader's own GitHub token (see UPDATE_PRIVATE)
      private: ["pc/StreamUploader.ps1", "StreamUploader.ps1"],
    },
    {
      id: "clip",
      name: "Clip uploader",
      what: "OBS replay clips (only if you use the replay buffer)",
      file: "ClipUploader.ps1",
      config: "GreMiClipUploader\\config.json",
      startup: "GreMi Clip Uploader.bat",
      fetch: [["ClipUploader.ps1", RAW + "ClipUploader.ps1"]],
    },
  ];

  // Fetches one file from the private clip-studio repo with the stream uploader's saved token.
  const UPDATE_PRIVATE = `param($Path, $Out)
$ErrorActionPreference = "Stop"
$c = Get-Content (Join-Path $env:APPDATA "GreMiStreamUploader\\config.json") -Raw | ConvertFrom-Json
$t = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR(($c.token | ConvertTo-SecureString)))
$h = @{ Authorization = "Bearer $t"; Accept = "application/vnd.github.raw"; "User-Agent" = "GridMi-App" }
Invoke-WebRequest -UseBasicParsing -Headers $h -Uri "https://api.github.com/repos/gremigaming/clip-studio/contents/$Path" -OutFile $Out
`;

  // Lists running PowerShell scripts, to spot uploaders started outside the app (old .bat or Windows startup).
  const LIST_RUNNING = `Get-CimInstance Win32_Process -Filter "Name='powershell.exe' OR Name='pwsh.exe'" | ForEach-Object { "$($_.ProcessId)|$($_.CommandLine)" }`;

  const el = (tag, css, text) => {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const FONT = "font-family:Geist,system-ui,sans-serif";
  const COLORS = { running: "#22c55e", starting: "#eab308", outside: "#3b82f6", stopped: "#71717a", crashed: "#ef4444", setup: "#f97316" };
  const LABEL = { running: "Running", starting: "Starting", outside: "Running outside the app", stopped: "Off", crashed: "Stopped, restarting", setup: "Needs setup" };

  let d = null; // desktop API
  let home = "";
  let appdata = "";
  let dir = "";
  const state = Object.fromEntries(SCRIPTS.map((s) => [s.id, { status: "stopped", log: [], proc: null, wanted: false, restarts: 0, outsidePids: [] }]));
  const prefsKey = "gridmi.pc.enabled";
  const enabled = (() => {
    try {
      return JSON.parse(localStorage.getItem(prefsKey)) || { race: true, stream: true, clip: false };
    } catch {
      return { race: true, stream: true, clip: false };
    }
  })();
  if (enabled.hub === undefined) enabled.hub = true; // new: on by default
  const saveEnabled = () => {
    try {
      localStorage.setItem(prefsKey, JSON.stringify(enabled));
    } catch {}
  };

  const ps = (args, opts) => d.childProcess.exec(`powershell.exe -NoProfile -ExecutionPolicy Bypass ${args}`, opts);
  // Inline PowerShell, passed encoded so cmd.exe never sees its quotes and pipes.
  const psRun = (script, opts) => {
    const bytes = new Uint8Array(script.length * 2);
    for (let i = 0; i < script.length; i++) {
      const c = script.charCodeAt(i);
      bytes[i * 2] = c & 255;
      bytes[i * 2 + 1] = c >> 8;
    }
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return ps(`-EncodedCommand ${btoa(bin)}`, opts);
  };
  const quote = (p) => `"${p.replace(/"/g, '""')}"`;

  function addLog(id, text) {
    const st = state[id];
    for (const line of String(text).split(/\r?\n/)) {
      if (!line.trim()) continue;
      st.log.push(line.replace(/\x1b\[[0-9;]*m/g, ""));
    }
    if (st.log.length > 400) st.log.splice(0, st.log.length - 400);
    render();
  }
  function setStatus(id, status) {
    state[id].status = status;
    render();
    updateTray();
  }

  // ---------- scripts on disk
  async function hasConfig(s) {
    return d.fs.exists(`${appdata}\\${s.config}`).catch(() => false);
  }
  async function updateScripts(s) {
    await d.fs.mkdir(dir, { recursive: true }).catch(() => {});
    try {
      if (s.fetch) {
        for (const [name, url] of s.fetch) {
          const tmp = `${dir}\\${name}.new`;
          const r = await d.childProcess.exec(`curl.exe -sSfL -o ${quote(tmp)} ${quote(url)}`, { timeout: 60000 });
          if (r.code === 0) await d.fs.rename(tmp, `${dir}\\${name}`);
          else addLog(s.id, `Couldn't update ${name}, using the copy already here.`);
        }
      } else if (s.private) {
        const helper = `${dir}\\_fetch_private.ps1`;
        await d.fs.writeFile(helper, UPDATE_PRIVATE, "utf8");
        const tmp = `${dir}\\${s.private[1]}.new`;
        const r = await ps(`-File ${quote(helper)} -Path ${quote(s.private[0])} -Out ${quote(tmp)}`, { timeout: 60000 });
        if (r.code === 0) await d.fs.rename(tmp, `${dir}\\${s.private[1]}`);
        else addLog(s.id, "Couldn't update the script from GitHub, using the copy already here.");
      }
    } catch (e) {
      addLog(s.id, "Update failed: " + e.message);
    }
    return d.fs.exists(`${dir}\\${s.file}`).catch(() => false);
  }

  // ---------- the hub: Python + the hub zip + a token the race uploader reads
  let hubReady = null;
  async function prepareHub() {
    const base = `${home}\\GridMi`;
    const py = `${base}\\python\\python.exe`;
    const hubDir = `${base}\\hub`;
    await d.fs.mkdir(hubDir, { recursive: true }).catch(() => {});
    const unzip = (zip, to) => psRun(`Expand-Archive -Force -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${to.replace(/'/g, "''")}'`, { timeout: 120000 });
    if (!(await d.fs.exists(py).catch(() => false))) {
      addLog("hub", "Installing Python for the hub (one time, about 11 MB)…");
      const zip = `${base}\\python.zip`;
      const r = await d.childProcess.exec(`curl.exe -sSfL -o ${quote(zip)} ${quote(PY_ZIP)}`, { timeout: 300000 });
      if (r.code !== 0 || (await unzip(zip, `${base}\\python`)).code !== 0) {
        addLog("hub", "Couldn't install Python. The overlay keeps using the online server.");
        return false;
      }
      await d.fs.rm(zip).catch(() => {});
    }
    const zip = `${hubDir}\\gridmi-hub-new.zip`; // Expand-Archive only takes names ending in .zip
    const r = await d.childProcess.exec(`curl.exe -sSfL -o ${quote(zip)} ${quote(HUB_ZIP)}`, { timeout: 120000 });
    if (r.code === 0) {
      // unpack next to the old copy and swap only when that worked, so a bad download never breaks it
      const code = `${hubDir}\\code`;
      const q = (x) => x.replace(/'/g, "''");
      const u = await unzip(zip, `${code}.new`);
      if (u.code === 0) {
        const sw = await psRun(`Remove-Item -Recurse -Force -LiteralPath '${q(code)}' -ErrorAction SilentlyContinue; Rename-Item -LiteralPath '${q(code)}.new' -NewName 'code'`);
        if (sw.code !== 0) addLog("hub", `Couldn't swap in the hub update: ${String(sw.stderr || "").trim().split("\n")[0]}`);
      } else addLog("hub", `Couldn't unpack the hub update: ${String(u.stderr || u.stdout || "").trim().split("\n")[0] || "unknown error"}`);
      await d.fs.rm(zip).catch(() => {});
    } else addLog("hub", "Couldn't update the hub from GitHub, using the copy already here.");
    if (!(await d.fs.exists(`${hubDir}\\code\\gridmi_hub.py`).catch(() => false))) {
      addLog("hub", "The hub isn't on this PC yet and couldn't be downloaded.");
      return false;
    }
    const tokenFile = `${hubDir}\\token.txt`;
    if (!(await d.fs.exists(tokenFile).catch(() => false))) {
      const t = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
      await d.fs.writeFile(tokenFile, t, "utf8");
    }
    return true;
  }
  async function hubCommand() {
    const base = `${home}\\GridMi`;
    const token = String(await d.fs.readFile(`${base}\\hub\\token.txt`, "utf8")).trim();
    return [`${base}\\python\\python.exe`, ["-u", `${base}\\hub\\code\\gridmi_hub.py`, "--data", `${base}\\hub\\data`, "--token", token, "--port", "8765"], `${base}\\hub`];
  }

  // ---------- running
  async function start(s) {
    const st = state[s.id];
    if (st.proc) return;
    st.wanted = true;
    if (s.hub) {
      setStatus(s.id, "starting");
      hubReady = prepareHub();
      if (!(await hubReady)) {
        // not installed yet (no internet?): try again in 5 minutes; the overlay uses the online server meanwhile
        setTimeout(() => st.wanted && !st.proc && start(s), 300000);
        return setStatus(s.id, "crashed");
      }
    } else {
      if (!(await hasConfig(s))) return setStatus(s.id, "setup");
      if (st.outsidePids.length) return setStatus(s.id, "outside");
      setStatus(s.id, "starting");
      // the race uploader reads the hub's token when it starts: let the hub get set up first
      if (s.id === "race" && hubReady) await Promise.race([hubReady, new Promise((r) => setTimeout(r, 180000))]);
      if (!(await updateScripts(s))) {
        addLog(s.id, "The script isn't on this PC yet and couldn't be downloaded.");
        return setStatus(s.id, "crashed");
      }
    }
    const [exe, args, cwd] = s.hub ? await hubCommand() : ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${dir}\\${s.file}`], dir];
    const proc = d.childProcess.spawn(exe, args, { cwd });
    st.proc = proc;
    const startedAt = Date.now();
    proc.stdout.on("data", (c) => {
      if (st.status === "starting") setStatus(s.id, "running");
      addLog(s.id, c);
      if (/\b(Token|password|Y\/N|Type the number)\b[^\n]*$/i.test(c)) addLog(s.id, "⚠ The script is asking a question: use Set up to answer it in a window.");
    });
    proc.stderr.on("data", (c) => addLog(s.id, c));
    proc.on("error", (e) => addLog(s.id, "Couldn't start: " + e.message));
    proc.on("exit", (code) => {
      st.proc = null;
      if (!st.wanted) return setStatus(s.id, "stopped");
      addLog(s.id, `Stopped (code ${code}).`);
      // quick crash loops back off; a run of 10+ minutes resets the count
      st.restarts = Date.now() - startedAt > 600000 ? 1 : st.restarts + 1;
      const wait = Math.min(300, 10 * 2 ** (st.restarts - 1));
      setStatus(s.id, "crashed");
      if (st.restarts === 3) notify(`${s.name} keeps stopping. Open GridMi > PC to see why.`);
      setTimeout(() => st.wanted && !st.proc && start(s), wait * 1000);
    });
    setTimeout(() => st.status === "starting" && st.proc && setStatus(s.id, "running"), 4000);
  }
  async function stop(s) {
    const st = state[s.id];
    st.wanted = false;
    if (st.proc) await st.proc.kill().catch(() => {});
    st.proc = null;
    setStatus(s.id, "stopped");
  }
  // Opens the script in its own window, for first-time setup or a question it asks.
  async function setup(s) {
    await updateScripts(s);
    await d.childProcess.exec(`cmd.exe /c start "${s.name} setup" powershell.exe -NoProfile -ExecutionPolicy Bypass -File ${quote(`${dir}\\${s.file}`)}`);
    addLog(s.id, "Opened in its own window. Answer the questions there, then close that window and press Start here.");
  }
  async function takeOver(s) {
    const st = state[s.id];
    for (const pid of st.outsidePids) await psRun(`Stop-Process -Id ${Number(pid)} -Force`).catch(() => {});
    st.outsidePids = [];
    addLog(s.id, "Stopped the copy that ran outside the app.");
    start(s);
  }

  // Old Windows-startup entries would start a second copy next to the app's.
  async function startupEntries() {
    const folder = `${appdata}\\Microsoft\\Windows\\Start Menu\\Programs\\Startup`;
    const found = [];
    for (const s of SCRIPTS) if (await d.fs.exists(`${folder}\\${s.startup}`).catch(() => false)) found.push([s, `${folder}\\${s.startup}`]);
    return found;
  }
  async function moveStartupEntries() {
    const keep = `${home}\\GridMi\\old-startup`;
    await d.fs.mkdir(keep, { recursive: true }).catch(() => {});
    for (const [s, path] of await startupEntries()) {
      await d.fs.rename(path, `${keep}\\${s.startup}`).catch((e) => addLog(s.id, "Couldn't move the startup entry: " + e.message));
    }
    render();
  }

  async function scanOutside() {
    try {
      const r = await psRun(LIST_RUNNING, { timeout: 20000 });
      const mine = new Set();
      for (const st of Object.values(state)) if (st.proc) mine.add(await st.proc.pid);
      for (const s of SCRIPTS) {
        if (s.hub) continue;
        const st = state[s.id];
        st.outsidePids = r.stdout
          .split(/\r?\n/)
          .filter((l) => l.toLowerCase().includes(s.file.toLowerCase()))
          .map((l) => Number(l.split("|")[0]))
          .filter((pid) => pid && !mine.has(pid));
        if (st.outsidePids.length && !st.proc && st.status !== "outside") setStatus(s.id, "outside");
        if (!st.outsidePids.length && st.status === "outside") {
          setStatus(s.id, "stopped");
          if (enabled[s.id]) start(s);
        }
      }
    } catch {}
  }

  // TikTok poster stays a Windows scheduled task (it runs at 18:00 even if GridMi is closed).
  async function tiktokStatus() {
    try {
      const r = await psRun(`$t = Get-ScheduledTask -TaskName 'GreMi TikTok Poster' -ErrorAction Stop; $i = $t | Get-ScheduledTaskInfo; '{0}|{1}|{2}' -f $t.State, $i.LastRunTime, $i.LastTaskResult`, { timeout: 20000 });
      const [st, last, result] = r.stdout.trim().split("|");
      return r.code === 0 && st ? { ok: true, text: `${st}, last run ${last || "never"}${result && result !== "0" ? ` (result ${result})` : ""}` } : { ok: false, text: "Not set up (run Setup TikTok Poster once)" };
    } catch {
      return { ok: false, text: "Unknown" };
    }
  }

  // ---------- tray, notifications, closing
  function notify(body) {
    d?.notification?.show({ body }).catch(() => {});
  }
  function updateTray() {
    if (!d?.tray) return;
    const bad = SCRIPTS.some((s) => enabled[s.id] && ["crashed", "setup"].includes(state[s.id].status));
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = bad ? "#ef4444" : "#e10652";
    g.beginPath();
    g.roundRect(4, 4, 56, 56, 14);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "bold 34px system-ui";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("G", 32, 35);
    d.tray
      .set({
        icon: c.toDataURL("image/png"),
        iconIsTemplate: false,
        toolTip: SCRIPTS.filter((s) => enabled[s.id]).map((s) => `${s.name}: ${LABEL[state[s.id].status]}`).join(" · ").slice(0, 100),
        menu: [{ label: "Open GridMi", click: () => d.window.show().catch(() => {}) }, { label: "Show uploaders", click: () => (d.window.show().catch(() => {}), open(true)) }],
      })
      .catch(() => {});
  }

  // ---------- panel
  let panel = null;
  let shown = false;
  let tiktok = { ok: true, text: "Checking…" };
  let startupFound = [];
  const button = el(
    "button",
    `position:fixed;left:12px;bottom:12px;z-index:2147483645;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:10px;border:1px solid #27272a;background:#18181b;color:#e4e4e7;${FONT};font-size:13px;font-weight:500;cursor:pointer;min-height:36px`,
  );
  button.onclick = () => open(!shown);

  function open(on) {
    shown = on;
    if (on) {
      tiktokStatus().then((t) => ((tiktok = t), render()));
      startupEntries().then((f) => ((startupFound = f), render()));
    }
    render();
  }

  function render() {
    // the floating button: one dot per enabled script
    button.replaceChildren(el("span", "", "PC"));
    for (const s of SCRIPTS) {
      if (!enabled[s.id]) continue;
      button.append(el("span", `width:8px;height:8px;border-radius:50%;background:${COLORS[state[s.id].status]}`));
    }
    if (!shown) return panel?.remove();
    if (!panel) {
      panel = el(
        "div",
        `position:fixed;left:12px;bottom:56px;z-index:2147483645;width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 80px);overflow:auto;border-radius:14px;border:1px solid #27272a;background:#111113;color:#e4e4e7;${FONT};font-size:13px;box-shadow:0 20px 60px #0009`,
      );
    }
    document.body.appendChild(panel);
    const head = el("div", "display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #27272a");
    head.append(el("div", "font-size:15px;font-weight:600", "PC scripts"));
    const close = el("button", "background:none;border:0;color:#a1a1aa;font-size:20px;cursor:pointer;min-width:36px;min-height:36px", "×");
    close.onclick = () => open(false);
    head.append(close);
    const body = el("div", "padding:8px 16px 16px");

    if (startupFound.length) {
      const warn = el("div", "margin:8px 0;padding:10px 12px;border-radius:10px;background:#1c1917;border:1px solid #78350f;color:#fcd34d");
      warn.append(el("div", "", `Windows also starts ${startupFound.map(([s]) => s.name.toLowerCase()).join(" and ")} on its own. Let GridMi do it instead?`));
      const b = el("button", btn("#e10652"), "Let GridMi handle it");
      b.onclick = () => moveStartupEntries().then(() => startupEntries().then((f) => ((startupFound = f), render())));
      warn.append(b);
      body.append(warn);
    }

    for (const s of SCRIPTS) {
      const st = state[s.id];
      const row = el("div", "padding:12px 0;border-bottom:1px solid #1f1f23");
      const top = el("div", "display:flex;align-items:center;gap:10px;flex-wrap:wrap");
      top.append(el("span", `width:10px;height:10px;border-radius:50%;flex:none;background:${enabled[s.id] ? COLORS[st.status] : "#3f3f46"}`));
      const names = el("div", "flex:1;min-width:180px");
      names.append(el("div", "font-weight:600", s.name), el("div", "color:#a1a1aa;font-size:12px", `${s.what} · ${enabled[s.id] ? LABEL[st.status] : "Not used"}`));
      top.append(names);
      const actions = el("div", "display:flex;gap:6px;flex-wrap:wrap");
      const add = (label, color, fn) => {
        const b = el("button", btn(color), label);
        b.onclick = fn;
        actions.append(b);
      };
      if (!enabled[s.id]) add("Use", "#27272a", () => ((enabled[s.id] = true), saveEnabled(), start(s)));
      else {
        if (st.status === "setup" && !s.hub) add("Set up", "#e10652", () => setup(s));
        else if (st.status === "outside") add("Run in GridMi", "#e10652", () => takeOver(s));
        else if (st.proc) add("Restart", "#27272a", () => stop(s).then(() => start(s)));
        else add("Start", "#e10652", () => ((st.restarts = 0), start(s)));
        if (st.proc) add("Stop", "#27272a", () => stop(s));
        add("Don't use", "#27272a", () => ((enabled[s.id] = false), saveEnabled(), stop(s)));
      }
      top.append(actions);
      row.append(top);
      if (enabled[s.id] && st.log.length) {
        const log = el("pre", "margin:10px 0 0;padding:8px 10px;max-height:140px;overflow:auto;border-radius:8px;background:#09090b;color:#a1a1aa;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap", st.log.slice(-40).join("\n"));
        row.append(log);
        requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
      }
      body.append(row);
    }
    const tk = el("div", "padding:12px 0;display:flex;gap:10px;align-items:center");
    tk.append(el("span", `width:10px;height:10px;border-radius:50%;flex:none;background:${tiktok.ok ? "#22c55e" : "#71717a"}`));
    const tkText = el("div", "flex:1");
    tkText.append(el("div", "font-weight:600", "TikTok poster"), el("div", "color:#a1a1aa;font-size:12px", `Posts Shorts at 18:00, run by Windows even when GridMi is closed · ${tiktok.text}`));
    tk.append(tkText);
    body.append(tk);
    body.append(el("div", "color:#71717a;font-size:12px;padding-top:4px", "Keep GridMi open (it can sit in the tray) from before the stream until the recordings are uploaded: the scripts stop when it closes."));
    panel.replaceChildren(head, body);
  }
  function btn(bg) {
    return `padding:6px 12px;border-radius:8px;border:1px solid #3f3f46;background:${bg};color:#fff;${FONT};font-size:13px;font-weight:500;cursor:pointer;min-height:32px;margin-top:6px`;
  }


  // ---------- saving edits (GridMi edit page): races/corrections.json in race-stats, with the race uploader's GitHub token
  const GH = `param($Method, $Path, $BodyFile, $OutFile)
$ErrorActionPreference = "Stop"
$c = Get-Content (Join-Path $env:APPDATA "GreMiRaceUploader\\config.json") -Raw | ConvertFrom-Json
$t = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR(($c.token | ConvertTo-SecureString)))
$h = @{ Authorization = "Bearer $t"; Accept = "application/vnd.github+json"; "User-Agent" = "GridMi-App" }
$u = "https://api.github.com/repos/gremigaming/race-stats/contents/$Path"
try {
  if ($Method -eq "GET") { $r = Invoke-WebRequest -UseBasicParsing -Headers $h -Uri ($u + "?ref=main") }
  else { $r = Invoke-WebRequest -UseBasicParsing -Headers $h -Uri $u -Method PUT -ContentType "application/json" -Body ([IO.File]::ReadAllBytes($BodyFile)) }
  [IO.File]::WriteAllText($OutFile, $r.Content)
  Write-Output 200
} catch {
  $code = 0
  if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
  Write-Output $code
}
`;
  const utf8 = new TextEncoder();
  const b64 = (bytes) => {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  async function gh(method, path, body) {
    const helper = `${dir}\\_gh.ps1`;
    await d.fs.mkdir(dir, { recursive: true }).catch(() => {});
    await d.fs.writeFile(helper, GH, "utf8");
    const stamp = Date.now() + "-" + Math.random().toString(36).slice(2);
    const out = `${dir}\\_gh-${stamp}.json`;
    const inp = `${dir}\\_gh-${stamp}-in.json`;
    if (body) await d.fs.writeFile(inp, JSON.stringify(body), "utf8");
    try {
      const r = await ps(`-File ${quote(helper)} -Method ${method} -Path ${quote(path)} -BodyFile ${quote(inp)} -OutFile ${quote(out)}`, { timeout: 60000 });
      const code = Number((r.stdout.trim().split(/\r?\n/).pop() || "0").trim());
      const text = code === 200 ? await d.fs.readFile(out, "utf8") : null;
      return { code, json: text ? JSON.parse(text.replace(/^﻿/, "")) : null };
    } finally {
      d.fs.rm(out, { force: true }).catch(() => {});
      d.fs.rm(inp, { force: true }).catch(() => {});
    }
  }
  // Reads a JSON file of race-stats, applies edit(data), commits it; reads again when someone else committed in between.
  async function saveJson(path, edit, message) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const got = await gh("GET", path);
      if (got.code !== 200) throw new Error(got.code === 401 || got.code === 403 ? "GitHub refused the race uploader's key" : `GitHub answered ${got.code || "nothing"}`);
      const raw = atob(got.json.content.replace(/\s/g, ""));
      const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (ch) => ch.charCodeAt(0))));
      const result = edit(data);
      const content = b64(utf8.encode(JSON.stringify(data, null, 2) + "\n"));
      const put = await gh("PUT", path, { message, branch: "main", content, sha: got.json.sha });
      if (put.code === 200 || put.code === 201) return result;
      if (put.code !== 409 && put.code !== 422) throw new Error(`GitHub answered ${put.code || "nothing"}`);
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
    throw new Error("Someone else kept changing the file; try again.");
  }
  async function readJson(path) {
    const got = await gh("GET", path);
    if (got.code !== 200) throw new Error(`GitHub answered ${got.code || "nothing"}`);
    const raw = atob(got.json.content.replace(/\s/g, ""));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (ch) => ch.charCodeAt(0))));
  }
  // Files of race-stats the app may change (nothing else).
  const EDITABLE = new Set(["races/corrections.json", "scripts/ai_steward/brief/gremi-general-rules.json"]);
  const checkPath = (path) => {
    if (!EDITABLE.has(path)) throw new Error("GridMi can't change " + path);
    return path;
  };
  // For the GridMi pages (src/league/appEdits.ts).
  window.gridmiApp = {
    ready: () => !!d?.childProcess,
    readFile: (path) => readJson(checkPath(path)),
    saveFile: (path, edit, message) => saveJson(checkPath(path), edit, message),
    readCorrections: () => readJson("races/corrections.json"),
    saveChange: (change, message) =>
      saveJson("races/corrections.json", (data) => {
        const ch = (data.changes = data.changes || []);
        if (change.type === "incident") {
          // one entry per item; the newest wins
          const i = ch.findIndex((x) => x.type === "incident" && x.id === change.id);
          if (i >= 0) ch.splice(i, 1);
        }
        ch.push(change);
      }, message),
    undoChange: (id, message) =>
      saveJson("races/corrections.json", (data) => {
        data.changes = (data.changes || []).filter((x) => x.id !== id);
      }, message),
  };

  // ---------- start up
  (async () => {
    d = await window.__gmDesktop;
    if (!d?.childProcess) return;
    home = await d.os.homedir();
    // %APPDATA%: the scripts keep their settings there
    appdata = (await d.childProcess.exec("cmd.exe /c echo %APPDATA%")).stdout.trim();
    dir = `${home}\\GridMi\\scripts`;
    const mount = () => document.body.appendChild(button);
    document.body ? mount() : document.addEventListener("DOMContentLoaded", mount);
    render();
    updateTray();
    await scanOutside();
    for (const s of SCRIPTS) if (enabled[s.id] && !state[s.id].outsidePids.length) start(s);
    setInterval(scanOutside, 30000);
    startupEntries().then((f) => {
      startupFound = f;
      if (f.length) open(true);
    });
  })();
})();
