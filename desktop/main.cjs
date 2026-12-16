// GridMi Desktop: the Electron window around the local server.

const { app, BrowserWindow, session, shell, Menu } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { startServer } = require("./server.cjs");

// The built site ships next to the app (extraResources) or, in development, in ../dist.
function findDist() {
  const packed = path.join(process.resourcesPath || "", "site");
  if (fs.existsSync(path.join(packed, "index.html"))) return packed;
  return path.join(__dirname, "..", "dist");
}

// Data made on this PC (later: races processed locally). Served before the website.
const localDir = path.join(app.getPath("userData"), "local-site");

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;

async function createWindow() {
  fs.mkdirSync(localDir, { recursive: true });
  const { url } = await startServer({ distDir: findDist(), localDir });
  const origin = new URL(url).origin;

  // Race replays and live data only allow the website's address. The app is a
  // different address, so let those answers through for the app's own pages.
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = details.responseHeaders || {};
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase().startsWith("access-control-allow-")) delete headers[key];
    }
    headers["Access-Control-Allow-Origin"] = [origin];
    headers["Access-Control-Allow-Headers"] = ["*"];
    headers["Access-Control-Allow-Methods"] = ["GET, HEAD, POST, OPTIONS"];
    callback({ responseHeaders: headers });
  });

  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: "GridMi",
    backgroundColor: "#0b0b0f",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });

  // Links to other sites open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (!target.startsWith(origin)) shell.openExternal(target);
    return { action: target.startsWith(origin) ? "allow" : "deny" };
  });
  win.webContents.on("will-navigate", (event, target) => {
    if (!target.startsWith(origin)) {
      event.preventDefault();
      shell.openExternal(target);
    }
  });

  await win.loadURL(url);
}

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

Menu.setApplicationMenu(
  Menu.buildFromTemplate([
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { role: "togglefullscreen" },
      ],
    },
  ]),
);

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
