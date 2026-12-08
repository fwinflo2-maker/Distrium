// Distrium : coquille de bureau Windows.
// Ne contient ni serveur ni base : ouvre le lien de référence (config.json) dans une fenêtre dédiée.
const { app, BrowserWindow, ipcMain, shell, session, Menu, net } = require("electron");
const path = require("path");
const fs = require("fs");

// ── Configuration : variable DISTRIUM_URL > config.json de l'utilisateur > config.json livré
function loadConfig() {
  const files = [
    path.join(app.getPath("userData"), "config.json"),
    path.join(process.resourcesPath || "", "config.json"),
    path.join(__dirname, "config.json"),
  ];
  let cfg = {};
  for (const f of files.reverse()) {
    try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(f, "utf8")) }; } catch { /* absent */ }
  }
  if (process.env.DISTRIUM_URL) cfg.appUrl = process.env.DISTRIUM_URL;
  return { minSplashMs: 1200, retrySeconds: 10, ...cfg, appUrl: String(cfg.appUrl || "").replace(/\/$/, "") };
}

if (!app.requestSingleInstanceLock()) app.quit();

let cfg, splash, win;
const origin = () => new URL(cfg.appUrl).origin;

function progress(value, text) {
  if (splash && !splash.isDestroyed()) splash.webContents.send("splash:progress", { value, text });
}

async function healthy() {
  try {
    const res = await net.fetch(`${cfg.appUrl}/api/health`, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

function createSplash() {
  splash = new BrowserWindow({
    width: 560, height: 260, frame: false, transparent: true, resizable: false, movable: true, center: true,
    show: false, skipTaskbar: false, alwaysOnTop: true, backgroundColor: "#00000000", title: "Distrium",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, additionalArguments: ["--distrium-splash"] },
  });
  splash.loadFile(path.join(__dirname, "splash", "index.html"));
  splash.once("ready-to-show", () => splash.show());
  // filet de sécurité si WebGL ne répond jamais
  setTimeout(() => splash && !splash.isDestroyed() && splash.show(), 1500);
}

function createMain() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 680, show: false, backgroundColor: "#f2f4f3", title: "Distrium",
    icon: path.join(__dirname, "build", "icon.png"), autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false,
      partition: "persist:distrium", // cookie de session conservé entre deux ouvertures
      spellcheck: false,
    },
  });
  win.removeMenu();

  // liens externes dans le navigateur ; navigation limitée au lien de référence
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(origin())) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(origin()) && !url.startsWith("file://")) { e.preventDefault(); shell.openExternal(url); }
  });
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3) showOffline();
  });
  const remember = (_e, url) => { if (url.startsWith(origin())) lastUrl = url; };
  win.webContents.on("did-navigate", remember);
  win.webContents.on("did-navigate-in-page", remember);
  win.on("closed", () => (win = null));
}

let lastUrl = null;
function showOffline() {
  if (!win) return;
  win.loadFile(path.join(__dirname, "offline.html"), { query: { retry: String(cfg.retrySeconds) } });
  revealMain();
}

let revealed = false;
function revealMain() {
  if (revealed || !win) return;
  revealed = true;
  progress(1, "Prêt.");
  setTimeout(() => {
    win.maximize();
    win.show();
    if (splash && !splash.isDestroyed()) splash.close();
    splash = null;
  }, 650);
}

async function boot() {
  const started = Date.now();
  createMain();
  progress(0.15, "Vérification de la connexion…");
  const ok = await healthy();
  if (!ok) {
    progress(0.6, "Serveur injoignable.");
    await wait(Math.max(0, cfg.minSplashMs - (Date.now() - started)));
    return showOffline();
  }
  progress(0.45, "Ouverture de votre espace…");
  win.webContents.once("did-finish-load", async () => {
    progress(0.9, "Presque prêt…");
    await wait(Math.max(0, cfg.minSplashMs - (Date.now() - started)));
    revealMain();
  });
  win.loadURL(cfg.appUrl);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Pont avec l'interface
ipcMain.handle("app:retry", async () => {
  if (!win) return false;
  if (await healthy()) { win.loadURL(lastUrl ?? cfg.appUrl); return true; }
  return false;
});
ipcMain.handle("app:health", () => healthy());
ipcMain.handle("app:info", () => ({ version: app.getVersion(), appUrl: cfg.appUrl }));
ipcMain.handle("print:list", async () => (win ? (await win.webContents.getPrintersAsync()).map((p) => ({ name: p.name, isDefault: p.isDefault })) : []));

// Impression silencieuse (ticket 80 mm ou A4) d'un HTML fourni par l'application, sans boîte de dialogue.
ipcMain.handle("print:html", async (_e, { html, format = "80mm", printer, copies = 1 }) => {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  await w.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  const deviceName = printer || (format === "80mm" ? cfg.ticketPrinter : cfg.a4Printer) || undefined;
  const pageSize = format === "80mm" ? { width: 80000, height: 297000 } : format;
  return new Promise((resolve) => {
    w.webContents.print({ silent: true, printBackground: true, deviceName, copies, pageSize, margins: { marginType: "none" } }, (ok, reason) => {
      w.close();
      resolve({ ok, reason: ok ? null : reason });
    });
  });
});

ipcMain.on("splash:ready", () => {});

app.on("second-instance", () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

app.whenReady().then(() => {
  cfg = loadConfig();
  Menu.setApplicationMenu(null);
  session.fromPartition("persist:distrium").setPermissionRequestHandler((_wc, perm, cb) => cb(["clipboard-sanitized-write", "notifications"].includes(perm)));
  createSplash();
  boot();

  // mises à jour automatiques de la coquille (les fonctionnalités se mettent à jour côté serveur)
  if (app.isPackaged) {
    try {
      const { autoUpdater } = require("electron-updater");
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    } catch { /* pas de mise à jour disponible */ }
  }
});

app.on("window-all-closed", () => app.quit());
