const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const {
  startServer,
  getLocalIP,
  setSettings,
  getSettings,
  startSession,
  endSession,
  setBrowserExamKey,
  setEnforceBrowserExamKey,
  setGeneratedSebFile,
  getSwitchRequests,
  resolveSwitchRequest,
  getRetryRequests,
  resolveRetryRequest,
  getDeviceMetadataForSession,
  getSebLogReports,
  dismissSebLogReport,
} = require("./server");
const { computeSebConfigKey } = require("./sebConfigKey");
const { execFile } = require("child_process");
const os = require("os");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const plist = require("plist");
const XLSX = require("xlsx");

const { dialog } = require("electron");
const { autoUpdater } = require("electron-updater");

Menu.setApplicationMenu(null);

let win;
let serverInfo = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 900,
    minHeight: 600,
    resizable: true,
    frame: false,
    backgroundColor: "#ffffff",
    webPreferences: {
      zoomFactor: 1.0,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  win.loadFile(path.join(__dirname, "admin", "index.html"));
  //win.webContents.openDevTools();
}

ipcMain.handle("start-session", (event) => {
  startSession();
});

ipcMain.handle("end-session", (event) => {
  endSession();
});

ipcMain.on("close-window", () => {
  app.quit();
});

ipcMain.on("minimize-window", () => {
  BrowserWindow.getFocusedWindow()?.minimize();
});

ipcMain.on("maximize-window", () => {
  const focused = BrowserWindow.getFocusedWindow();
  if (!focused) return;
  if (focused.isMaximized()) {
    focused.unmaximize();
  } else {
    focused.maximize();
  }
});

ipcMain.handle("set-enforce-seb-key", (event, enabled) => {
  return setEnforceBrowserExamKey(enabled);
});

function runExecFile(cmd, args, timeoutMs = 2500) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout) => {
      if (err) return resolve("");
      resolve(String(stdout || ""));
    });
  });
}

function getActiveInterfaceName(targetIp) {
  const interfaces = os.networkInterfaces();
  for (const [name, iface] of Object.entries(interfaces)) {
    for (const net of iface || []) {
      if (net.family === "IPv4" && !net.internal && net.address === targetIp) {
        return name;
      }
    }
  }
  return "";
}

async function getCurrentNetworkStatus() {
  const ip = getLocalIP();
  const port = serverInfo?.port || 3000;
  if (serverInfo) {
    serverInfo.ip = ip;
  }

  let networkName = "";

  if (process.platform === "win32") {
    const wlanOut = await runExecFile("netsh", ["wlan", "show", "interfaces"]);
    if (/State\s*:\s*connected/i.test(wlanOut)) {
      const ssidMatch = wlanOut.match(/^\s*SSID\s*:\s*(.+)$/m);
      if (ssidMatch && ssidMatch[1].trim()) {
        networkName = ssidMatch[1].trim();
      }
    }
    if (!networkName) {
      const profileOut = await runExecFile("powershell", [
        "-NoProfile",
        "-Command",
        "(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Name)",
      ]);
      if (profileOut.trim()) {
        networkName = profileOut.trim();
      }
    }
  } else if (process.platform === "darwin") {
    const out = await runExecFile("networksetup", ["-getairportnetwork", "en0"]);
    const m = out.match(/Current Wi-Fi Network:\s*(.+)/i);
    if (m && m[1].trim()) networkName = m[1].trim();
  } else {
    const out = await runExecFile("iwgetid", ["-r"]);
    if (out.trim()) networkName = out.trim();
  }

  if (!networkName) {
    const ifaceName = getActiveInterfaceName(ip);
    networkName = ifaceName || (ip === "localhost" ? "Disconnected / Localhost" : "Local Network");
  }

  return { ip, port, networkName };
}

ipcMain.handle("get-network-status", async () => {
  return getCurrentNetworkStatus();
});

ipcMain.handle("get-server-info", () => serverInfo);

ipcMain.handle("save-settings", (event, config) => {
  setSettings(config);
});

ipcMain.handle("choose-folder", async () => {
  const result = await dialog.showOpenDialog(win, {
    properties: ["openDirectory"],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle("open-folder", (event, folderPath) => {
  shell.openPath(folderPath);
});

ipcMain.handle("show-file-in-folder", (event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return true;
  }
  return false;
});

ipcMain.handle("save-seb-as", async (event, sourcePath) => {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    return { canceled: true, error: "SEB file not found" };
  }
  const defaultName = path.basename(sourcePath);
  const result = await dialog.showSaveDialog(win, {
    title: "Save Safe Exam Browser Config",
    defaultPath: defaultName,
    filters: [{ name: "Safe Exam Browser Config", extensions: ["seb"] }],
  });
  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }
  fs.copyFileSync(sourcePath, result.filePath);
  return { canceled: false, filePath: result.filePath };
});

const HEADER_KEYWORDS = new Set([
  "name",
  "names",
  "student",
  "students",
  "student name",
  "student names",
  "full name",
  "fullname",
  "username",
  "candidate",
  "candidate name",
  "learner",
  "learner name",
]);

function parseRegistryFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  let rows = [];
  let sheetName = "";

  if (ext === ".txt") {
    const text = fs.readFileSync(filePath, "utf8");
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    rows = lines.map((line) => {
      if (line.includes("\t")) return line.split("\t").map((c) => c.trim());
      if (line.includes(",")) return line.split(",").map((c) => c.trim());
      return [line.trim()];
    });
    sheetName = "Text";
  } else {
    const workbook = XLSX.readFile(filePath);
    const firstSheetName = workbook.SheetNames[0];
    sheetName = firstSheetName || "Sheet1";
    if (firstSheetName) {
      const sheet = workbook.Sheets[firstSheetName];
      rows = XLSX.utils.sheet_to_json(sheet, {
        header: 1,
        blankrows: false,
        raw: false,
        defval: "",
      });
    }
  }

  let maxCols = 0;
  const normalizedRows = rows.map((row) => {
    const arr = Array.isArray(row)
      ? row.map((cell) => String(cell ?? "").trim())
      : [String(row ?? "").trim()];
    if (arr.length > maxCols) maxCols = arr.length;
    return arr;
  });

  if (maxCols === 0) maxCols = 1;
  const grid = normalizedRows.map((arr) => {
    while (arr.length < maxCols) arr.push("");
    return arr;
  });

  let defaultColIndex = 0;
  if (grid.length > 0) {
    const headerIdx = grid[0].findIndex((cell) =>
      HEADER_KEYWORDS.has(String(cell || "").trim().toLowerCase()),
    );
    if (headerIdx !== -1) {
      defaultColIndex = headerIdx;
    }
  }

  // Default to row 2 (1-based) as requested, unless the sheet has fewer than 2 rows
  const defaultStartRow = grid.length >= 2 ? 2 : 1;

  return {
    sheetName,
    rows: grid,
    colCount: maxCols,
    rowCount: grid.length,
    defaultColIndex,
    defaultStartRow,
  };
}

ipcMain.handle("choose-registry-file", async () => {
  const result = await dialog.showOpenDialog(win, {
    title: "Select Allowed Names Registry",
    properties: ["openFile"],
    filters: [
      { name: "Spreadsheets & Lists", extensions: ["xlsx", "xls", "csv", "txt"] },
      { name: "Excel Files", extensions: ["xlsx", "xls"] },
      { name: "CSV / Text Files", extensions: ["csv", "txt"] },
    ],
  });
  if (result.canceled || !result.filePaths[0]) {
    return null;
  }

  const filePath = result.filePaths[0];
  try {
    const parsed = parseRegistryFile(filePath);
    return {
      ok: true,
      filePath,
      fileName: path.basename(filePath),
      ...parsed,
    };
  } catch (err) {
    console.error("Failed to parse registry file:", err);
    return { ok: false, error: err.message || "Could not read file" };
  }
});

ipcMain.handle("list-switch-requests", () => {
  return getSwitchRequests();
});

ipcMain.handle("resolve-switch-request", (event, { requestId, approve }) => {
  return resolveSwitchRequest(requestId, Boolean(approve));
});

ipcMain.handle("list-retry-requests", () => {
  return getRetryRequests();
});

ipcMain.handle("resolve-retry-request", (event, { requestId, approve }) => {
  return resolveRetryRequest(requestId, Boolean(approve));
});

ipcMain.handle("list-seb-logs", () => {
  return getSebLogReports();
});

ipcMain.handle("dismiss-seb-log", (event, { reportId }) => {
  return dismissSebLogReport(reportId);
});

ipcMain.handle("list-submissions", () => {
  const settings = getSettings();
  if (!settings || !settings.submissionsFolder || !settings.sessionName) {
    return [];
  }

  const sessionDir = path.join(
    settings.submissionsFolder,
    settings.sessionName,
  );
  if (!fs.existsSync(sessionDir)) {
    return [];
  }

  const { bySafeName, namesByIp, namesByToken } = getDeviceMetadataForSession();

  const people = fs
    .readdirSync(sessionDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"));

  const submissions = people.map((person) => {
    const personDir = path.join(sessionDir, person.name);
    const entries = fs.readdirSync(personDir, { withFileTypes: true });

    let count = 0;
    let lastUpload = 0;

    for (const entry of entries) {
      const fullPath = path.join(personDir, entry.name);
      if (entry.isFile() && entry.name.endsWith(".html")) {
        count++;
        const { mtimeMs } = fs.statSync(fullPath);
        if (mtimeMs > lastUpload) lastUpload = mtimeMs;
      } else if (entry.isDirectory()) {
        count++;
        let dirMtime = fs.statSync(fullPath).mtimeMs;
        for (const child of fs.readdirSync(fullPath)) {
          const { mtimeMs } = fs.statSync(path.join(fullPath, child));
          if (mtimeMs > dirMtime) dirMtime = mtimeMs;
        }
        if (dirMtime > lastUpload) lastUpload = dirMtime;
      }
    }

    const meta = bySafeName.get(person.name) || null;
    const displayName = meta?.personName || person.name;
    const sharedSet = new Set();

    if (meta?.ip && namesByIp.has(meta.ip)) {
      for (const other of namesByIp.get(meta.ip)) {
        if (other.toLowerCase() !== displayName.toLowerCase()) {
          sharedSet.add(other);
        }
      }
    }
    if (meta?.deviceToken && namesByToken.has(meta.deviceToken)) {
      for (const other of namesByToken.get(meta.deviceToken)) {
        if (other.toLowerCase() !== displayName.toLowerCase()) {
          sharedSet.add(other);
        }
      }
    }

    return {
      name: displayName,
      folderName: person.name,
      count,
      lastUpload,
      deviceType: meta?.deviceType || "PC",
      ip: meta?.ip || "Unknown",
      shortId: meta?.shortId || "Unknown",
      os: meta?.os || "Unknown OS",
      browser: meta?.browser || "Browser",
      sharedWith: Array.from(sharedSet),
    };
  });

  submissions.sort((a, b) => b.lastUpload - a.lastUpload);
  return submissions;
});

const updaterLogPath = path.join(app.getPath("userData"), "updater.log");

function writeUpdaterLog(level, args) {
  try {
    const line = `[${new Date().toISOString()}] [${level}] ${args
      .map((a) =>
        a instanceof Error
          ? a.stack || a.message
          : typeof a === "object"
            ? JSON.stringify(a)
            : String(a),
      )
      .join(" ")}\n`;
    fs.mkdirSync(path.dirname(updaterLogPath), { recursive: true });
    fs.appendFileSync(updaterLogPath, line, "utf8");
  } catch {}
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.logger = {
  info: (...args) => {
    console.log(...args);
    writeUpdaterLog("INFO", args);
  },
  warn: (...args) => {
    console.warn(...args);
    writeUpdaterLog("WARN", args);
  },
  error: (...args) => {
    console.error(...args);
    writeUpdaterLog("ERROR", args);
  },
  debug: (...args) => {
    writeUpdaterLog("DEBUG", args);
  },
};

const updateState = {
  status: "idle",
  currentVersion: app.getVersion(),
  availableVersion: null,
  percent: 0,
  transferred: 0,
  total: 0,
  bytesPerSecond: 0,
  message: "Updates only run when you check manually.",
  error: null,
  isPackaged: app.isPackaged,
};

function broadcastUpdateState(patch = {}) {
  Object.assign(updateState, patch, {
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
  });
  if (win && !win.isDestroyed()) {
    win.webContents.send("updater-status", { ...updateState });
  }
  return { ...updateState };
}

app.whenReady().then(async () => {
  const assetsDir = path.join(app.getPath("userData"), "assets");
  serverInfo = await startServer(Number(process.env.CODELO_PORT) || 3000, {
    assetsDir,
  });
  createWindow();
});

autoUpdater.on("checking-for-update", () => {
  broadcastUpdateState({
    status: "checking",
    message: "Checking GitHub for updates...",
    error: null,
    percent: 0,
  });
});

autoUpdater.on("update-available", (info) => {
  broadcastUpdateState({
    status: "available",
    availableVersion: info?.version || null,
    message: `CodeLo v${info?.version || ""} is available to download.`,
    error: null,
  });
});

autoUpdater.on("update-not-available", (info) => {
  broadcastUpdateState({
    status: "up-to-date",
    availableVersion: info?.version || app.getVersion(),
    message: `You're on the latest version (v${app.getVersion()}).`,
    error: null,
  });
});

autoUpdater.on("download-progress", (p) => {
  const pct = Math.round(p?.percent || 0);
  broadcastUpdateState({
    status: "downloading",
    percent: pct,
    transferred: p?.transferred || 0,
    total: p?.total || 0,
    bytesPerSecond: p?.bytesPerSecond || 0,
    message: `Downloading update (${pct}%)...`,
    error: null,
  });
});

autoUpdater.on("update-downloaded", (info) => {
  const ver = info?.version || updateState.availableVersion || "";
  broadcastUpdateState({
    status: "downloaded",
    availableVersion: ver || null,
    percent: 100,
    message: `CodeLo ${ver ? `v${ver}` : "update"} is ready to install.`,
    error: null,
  });
});

autoUpdater.on("error", (err) => {
  broadcastUpdateState({
    status: "error",
    message: "Update check failed.",
    error: err?.message || String(err),
  });
});

ipcMain.handle("get-update-state", () => {
  return {
    ...updateState,
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
  };
});

ipcMain.handle("check-for-updates", async () => {
  if (!app.isPackaged) {
    return broadcastUpdateState({
      status: "error",
      message: "Unavailable in development mode.",
      error: "Install the packaged Windows setup (.exe) to check for GitHub releases.",
    });
  }
  if (
    updateState.status === "checking" ||
    updateState.status === "downloading"
  ) {
    return { ...updateState };
  }
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    return broadcastUpdateState({
      status: "error",
      message: "Could not check for updates.",
      error: err?.message || String(err),
    });
  }
  return { ...updateState };
});

ipcMain.handle("download-update", async () => {
  if (updateState.status !== "available") {
    return { ...updateState };
  }
  broadcastUpdateState({
    status: "downloading",
    percent: 0,
    transferred: 0,
    total: 0,
    bytesPerSecond: 0,
    message: "Starting download...",
    error: null,
  });
  try {
    await autoUpdater.downloadUpdate();
  } catch (err) {
    return broadcastUpdateState({
      status: "error",
      message: "Failed to download update.",
      error: err?.message || String(err),
    });
  }
  return { ...updateState };
});

ipcMain.handle("install-update", () => {
  if (updateState.status !== "downloaded") {
    return { ok: false };
  }
  autoUpdater.quitAndInstall();
  return { ok: true };
});

ipcMain.handle("open-updater-log", () => {
  try {
    fs.mkdirSync(path.dirname(updaterLogPath), { recursive: true });
    if (!fs.existsSync(updaterLogPath)) {
      fs.writeFileSync(
        updaterLogPath,
        `[${new Date().toISOString()}] [INFO] CodeLo v${app.getVersion()} updater log initialized\n`,
        "utf8",
      );
    }
    shell.openPath(updaterLogPath);
    return { ok: true, path: updaterLogPath };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
});

function sha256Upper(value) {
  return crypto.createHash("sha256").update(value).digest("hex").toUpperCase();
}

function rncryptorV3(plaintext, password) {
  const encSalt = crypto.randomBytes(8);
  const hmacSalt = crypto.randomBytes(8);
  const iv = crypto.randomBytes(16);

  const encKey = crypto.pbkdf2Sync(password, encSalt, 10000, 32, "sha1");
  const hmacKey = crypto.pbkdf2Sync(password, hmacSalt, 10000, 32, "sha1");

  const cipher = crypto.createCipheriv("aes-256-cbc", encKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);

  const header = Buffer.concat([
    Buffer.from([0x03, 0x01]),
    encSalt,
    hmacSalt,
    iv,
    ciphertext,
  ]);

  const hmac = crypto.createHmac("sha256", hmacKey).update(header).digest();
  return Buffer.concat([header, hmac]);
}

function buildEncryptedSeb(xml, password) {
  const inner = zlib.gzipSync(Buffer.from(xml, "utf8"));
  const encrypted = rncryptorV3(inner, password);
  return zlib.gzipSync(
    Buffer.concat([Buffer.from("pswd", "ascii"), encrypted]),
  );
}

ipcMain.handle(
  "generate-seb",
  async (
    e,
    { quitPassword, settingsPassword, link, submissionsFolder, sessionName },
  ) => {
    const host = link.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    const ipOnly = host.split(":")[0].replace(/\./g, "\\.");
    const port = host.split(":")[1];

    const config = {
      originatorVersion: "SEB_Win_3.5.0",
      startURL: link,
      sebServerURL: "",
      hashedQuitPassword: sha256Upper(quitPassword),
      allowQuit: true,

      // Fullscreen
      browserViewMode: 1,
      mainBrowserWindowWidth: "100%",
      mainBrowserWindowHeight: "100%",
      mainBrowserWindowPositioning: 1,

      // Toolbar + taskbar
      enableBrowserWindowToolbar: true,
      hideBrowserWindowToolbar: false,
      showTaskBar: true,
      taskBarHeight: 40,
      showSideMenu: true,
      showTime: true,

      // Clipboard
      clipboardPolicy: 2,
      enablePrivateClipboard: true,

      // Reload
      browserWindowAllowReload: true,
      newBrowserWindowAllowReload: true,
      showReloadButton: true,

      // Block new windows
      newBrowserWindowByLinkPolicy: 0,
      newBrowserWindowByScriptPolicy: 0,
      newBrowserWindowByLinkBlockForeign: true,
      newBrowserWindowByScriptBlockForeign: true,
      blockPopUpWindows: true,

      // URL filter (Windows keys)
      enableURLFilter: true,
      enableURLContentFilter: true,
      urlFilterRegex: true,
      urlFilterTrustedContent: false,
      blacklistURLFilter: "",
      whitelistURLFilter: `^.*?:\\/\\/((${ipOnly})|(.*?\\.${ipOnly})):${port}\\/((/.*?)|(/.*?))(()|(\\?.*?))$`,

      // No back/forward
      allowBrowsingBackForward: false,
      newBrowserWindowNavigation: false,
      showNavigationButtons: false,
      browserWindowAllowAddressBar: false,
      newBrowserWindowAllowAddressBar: false,
      allowPreferencesWindow: false,

      // Config & Browser Exam Key headers
      sendBrowserExamKey: true,

      // Don't clear browser session
      examSessionClearCookiesOnStart: false,
      examSessionClearCookiesOnEnd: false,

      // Allow custom Windows cursors (prevents SEB SystemSentinel abort on custom cursor packs)
      enableCursorVerification: false,
    };

    const xml = plist.build(config);
    const configKey = computeSebConfigKey(config);

    const safeName = sessionName.replace(/[<>:"/\\|?*]/g, "_");
    const dir = path.join(submissionsFolder, safeName);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${safeName}.seb`);

    if (settingsPassword) {
      fs.writeFileSync(filePath, buildEncryptedSeb(xml, settingsPassword));
    } else {
      fs.writeFileSync(filePath, xml);
    }

    setBrowserExamKey(configKey);
    setGeneratedSebFile({
      filePath,
      fileName: `${safeName}.seb`,
      sessionName,
    });

    return { filePath, browserExamKey: configKey, configKey };
  },
);
