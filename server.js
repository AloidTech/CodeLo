const express = require("express");
const os = require("os");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
let assetsDir = path.join(os.tmpdir(), "codelo-assets");

const asset = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(assetsDir, { recursive: true });
      cb(null, assetsDir);
    },
    filename: (req, file, cb) => {
      cb(null, req.body.name + path.extname(file.originalname));
    },
  }),
});

const referenceUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(assetsDir, { recursive: true });
      cb(null, assetsDir);
    },
    filename: (req, file, cb) => {
      const idx = req._refUploadIndex || 0;
      req._refUploadIndex = idx + 1;
      cb(null, `refrenceImg_${idx}${path.extname(file.originalname)}`);
    },
  }),
});

let settings = null;
let sessionActive = false;
let sessionId = null;
let browserExamKey = null;
let enforceBrowserExamKey = false;
let allowedNameMap = new Map();
let deviceBindings = new Map();
let switchRequests = new Map();
let retryRequests = new Map();
let sebLogReports = [];
let generatedSebFile = null;

const crypto = require("crypto");
const { analyzeSebLogs } = require("./sebLogAnalyzer");
const { computeSebRequestHash } = require("./sebConfigKey");

const SEB_PROTECTED_PATHS = new Set([
  "/editor.html",
  "/session",
  "/settings",
  "/submit",
  "/templates",
  "/auth/login",
  "/auth/switch-request",
  "/auth/retry-request",
  "/submissions/status",
]);

function normalizeName(name) {
  return String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function getClientIp(req) {
  let raw = req.socket?.remoteAddress || req.ip || "";
  if (raw.startsWith("::ffff:")) {
    raw = raw.slice(7);
  }
  if (raw === "::1") {
    raw = "127.0.0.1";
  }
  return raw || "unknown";
}

function parseDeviceInfo(req) {
  const ua = String(req.get("user-agent") || "");
  const chPlatform = String(req.get("sec-ch-ua-platform") || "").replace(
    /"/g,
    "",
  );
  const chMobile = String(req.get("sec-ch-ua-mobile") || "");
  const lowerUa = ua.toLowerCase();
  const lowerPlatform = chPlatform.toLowerCase();

  let deviceType = "PC";
  let osName = "Unknown OS";

  if (
    /ipad|tablet|playbook|silk/i.test(ua) ||
    (/android/i.test(ua) && !/mobile/i.test(ua))
  ) {
    deviceType = "Tablet";
    osName = /ipad/i.test(ua) ? "iPadOS" : "Android";
  } else if (
    chMobile === "?1" ||
    /iphone|ipod|android.*mobile|windows phone|blackberry|mobile/i.test(ua)
  ) {
    deviceType = "Phone";
    osName = /iphone|ipod/i.test(ua)
      ? "iOS"
      : /android/i.test(ua)
        ? "Android"
        : "Mobile";
  } else if (
    lowerPlatform.includes("mac") ||
    /macintosh|mac os x/i.test(ua)
  ) {
    deviceType = "Mac";
    osName = "macOS";
  } else if (lowerPlatform.includes("win") || /windows/i.test(ua)) {
    deviceType = "PC";
    osName = "Windows";
  } else if (lowerPlatform.includes("linux") || /linux|cros/i.test(ua)) {
    deviceType = "PC";
    osName = /cros/i.test(ua) ? "ChromeOS" : "Linux";
  }

  let browser = "Browser";
  if (
    /seb/i.test(lowerUa) ||
    req.get("X-SafeExamBrowser-ConfigKeyHash") ||
    req.get("X-SafeExamBrowser-RequestHash")
  ) {
    browser = "SEB";
  } else if (/edg\//i.test(ua)) {
    browser = "Edge";
  } else if (/chrome\//i.test(ua) && !/edg\//i.test(ua)) {
    browser = "Chrome";
  } else if (/firefox\//i.test(ua)) {
    browser = "Firefox";
  } else if (/safari\//i.test(ua) && !/chrome\//i.test(ua)) {
    browser = "Safari";
  }

  return { deviceType, os: osName, browser, userAgent: ua };
}

function parseCookies(req) {
  const header = req.get("cookie") || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

function formatShortId(token) {
  return (
    "DEV-" +
    String(token || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 6)
      .toUpperCase()
  );
}

function getOrCreateDeviceToken(req, res) {
  const cookies = parseCookies(req);
  let token =
    req.body?.deviceToken ||
    req.get("x-codelo-device-token") ||
    cookies.codelo_device_token ||
    "";
  token = String(token).trim();

  if (!token || token.length < 8) {
    token = crypto.randomUUID();
  }

  if (res && cookies.codelo_device_token !== token) {
    res.setHeader(
      "Set-Cookie",
      `codelo_device_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax`,
    );
  }

  return { deviceToken: token, shortId: formatShortId(token) };
}

function isNameAllowed(rawName) {
  const trimmed = String(rawName || "").trim().replace(/\s+/g, " ");
  if (!trimmed) return { allowed: false, canonicalName: "" };
  if (!settings || !settings.restrictToRegistry) {
    return { allowed: true, canonicalName: trimmed };
  }
  const key = normalizeName(trimmed);
  if (allowedNameMap.has(key)) {
    return { allowed: true, canonicalName: allowedNameMap.get(key) };
  }
  return { allowed: false, canonicalName: trimmed };
}

function getMetadataFilePath() {
  if (!settings || !settings.submissionsFolder || !settings.sessionName) {
    return null;
  }
  return path.join(
    settings.submissionsFolder,
    settings.sessionName,
    "metadata.json",
  );
}

function readSubmissionMetadata() {
  const metaPath = getMetadataFilePath();
  if (!metaPath || !fs.existsSync(metaPath)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(metaPath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSubmissionMetadata(list) {
  const metaPath = getMetadataFilePath();
  if (!metaPath) return;
  fs.mkdirSync(path.dirname(metaPath), { recursive: true });
  fs.writeFileSync(metaPath, JSON.stringify(list, null, 2));
}

function appendSubmissionMetadata(entry) {
  const metaPath = getMetadataFilePath();
  if (!metaPath) return;
  const list = readSubmissionMetadata();
  list.push(entry);
  writeSubmissionMetadata(list);
}

function getSafeStudentName(name) {
  return String(name || "")
    .replace(/[^a-zA-Z0-9-_ ]/g, "")
    .trim();
}

function getSafeSubmissionLabel(label) {
  return String(label || "")
    .trim()
    .replace(/[^a-zA-Z0-9-_ ]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 48);
}

function formatSubmissionTimestamp(date = new Date()) {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const rawHours = date.getHours();
  const period = rawHours >= 12 ? "pm" : "am";
  const hours12 = rawHours % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}-${month}-${year}_${hours12}-${minutes} ${period}`;
}

function buildSeparateIndexHtml(rawHtml) {
  return String(rawHtml || "");
}

function getStudentSubmissionFiles(personName) {
  if (!settings || !settings.submissionsFolder || !settings.sessionName) {
    return [];
  }
  const safeName = getSafeStudentName(personName);
  if (!safeName) return [];
  const personDir = path.join(
    settings.submissionsFolder,
    settings.sessionName,
    safeName,
  );
  if (!fs.existsSync(personDir)) {
    return [];
  }

  const metaEntries = readSubmissionMetadata();
  const labelByFile = new Map();
  for (const m of metaEntries) {
    if (m.safeName === safeName && m.file && m.submissionName) {
      labelByFile.set(m.file, m.submissionName);
    }
  }

  const entries = fs.readdirSync(personDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(personDir, entry.name);
    if (entry.isFile() && entry.name.endsWith(".html")) {
      const stat = fs.statSync(fullPath);
      files.push({
        file: entry.name,
        fullPath,
        isFolder: false,
        mtimeMs: stat.mtimeMs,
        label: labelByFile.get(entry.name) || entry.name.replace(/\.html$/i, ""),
      });
    } else if (entry.isDirectory()) {
      let mtimeMs = fs.statSync(fullPath).mtimeMs;
      for (const child of fs.readdirSync(fullPath)) {
        const childStat = fs.statSync(path.join(fullPath, child));
        if (childStat.mtimeMs > mtimeMs) {
          mtimeMs = childStat.mtimeMs;
        }
      }
      files.push({
        file: entry.name,
        fullPath,
        isFolder: true,
        mtimeMs,
        label: labelByFile.get(entry.name) || entry.name,
      });
    }
  }

  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return files;
}

function stripDefaultPortFromHost(hostHeader, protocol) {
  if (!hostHeader) return hostHeader;
  if (protocol === "http" && hostHeader.endsWith(":80")) {
    return hostHeader.slice(0, -3);
  }
  if (protocol === "https" && hostHeader.endsWith(":443")) {
    return hostHeader.slice(0, -4);
  }
  return hostHeader;
}

function verifySebKey(req, res, next) {
  if (!enforceBrowserExamKey || !browserExamKey) {
    return next();
  }
  const isProtected =
    SEB_PROTECTED_PATHS.has(req.path) ||
    req.path.startsWith("/auth/switch-status/") ||
    req.path.startsWith("/auth/retry-status/");
  if (!isProtected) {
    return next();
  }

  const configKeyHash = req.get("X-SafeExamBrowser-ConfigKeyHash");
  const requestHash = req.get("X-SafeExamBrowser-RequestHash");
  const host = req.get("host");
  const fullUrl = `${req.protocol}://${host}${req.originalUrl}`;
  const expectedHash = computeSebRequestHash(fullUrl, browserExamKey);

  const normalizedHost = stripDefaultPortFromHost(host, req.protocol);
  const altUrl =
    normalizedHost !== host
      ? `${req.protocol}://${normalizedHost}${req.originalUrl}`
      : null;
  const expectedAltHash = altUrl
    ? computeSebRequestHash(altUrl, browserExamKey)
    : null;

  const matchesExpected = (headerVal) => {
    if (!headerVal) return false;
    const low = headerVal.toLowerCase();
    return low === expectedHash || (expectedAltHash !== null && low === expectedAltHash);
  };

  if (!matchesExpected(configKeyHash) && !matchesExpected(requestHash)) {
    if (req.path === "/editor.html") {
      return res
        .status(403)
        .send("Access denied: Safe Exam Browser with the session .seb file is required.");
    }
    return res
      .status(403)
      .json({ error: "Safe Exam Browser with the session .seb file is required." });
  }

  return next();
}

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const [name, iface] of Object.entries(interfaces)) {
    for (const net of iface) {
      if (net.family === "IPv4" && !net.internal) {
        if (/^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(net.address)) {
          return net.address;
        }
      }
    }
  }
  return "localhost";
}

function startServer(port = 3000, options = {}) {
  if (options && options.assetsDir) {
    assetsDir = options.assetsDir;
  }
  fs.mkdirSync(assetsDir, { recursive: true });

  const app = express();

  app.use(verifySebKey);
  app.use(express.static(path.join(__dirname, "public")));
  const unpackedRoot = __dirname.includes("app.asar")
    ? __dirname.replace("app.asar", "app.asar.unpacked")
    : __dirname;
  app.use(
    "/vendor/monaco/vs",
    express.static(
      path.join(unpackedRoot, "node_modules", "monaco-editor", "min", "vs"),
    ),
  );
  app.use(
    "/vendor/emmet",
    express.static(
      path.join(unpackedRoot, "node_modules", "emmet-monaco-es", "dist"),
    ),
  );
  app.use(express.json({ limit: "6mb" }));

  app.get("/seb-help", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "seb-help.html"));
  });

  app.post("/seb-logs/report", (req, res) => {
    const rawStudentName = String(req.body?.studentName || "")
      .trim()
      .replace(/\s+/g, " ");
    const inputFiles = Array.isArray(req.body?.files) ? req.body.files : [];

    let normalizedFiles = [];
    for (let i = 0; i < inputFiles.length && normalizedFiles.length < 10; i++) {
      const f = inputFiles[i];
      const content = String(f?.content || "").slice(0, 2 * 1024 * 1024);
      if (!content.trim()) continue;
      const fileName =
        path.basename(String(f?.fileName || `Runtime_${i + 1}.log`).trim()) ||
        `Runtime_${i + 1}.log`;
      normalizedFiles.push({ fileName, content });
    }

    if (normalizedFiles.length === 0 && typeof req.body?.logText === "string") {
      const content = req.body.logText.slice(0, 2 * 1024 * 1024);
      if (content.trim()) {
        const fileName =
          path.basename(String(req.body?.fileName || "pasted_Runtime.log").trim()) ||
          "pasted_Runtime.log";
        normalizedFiles.push({ fileName, content });
      }
    }

    if (normalizedFiles.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "Please select at least one non-empty SEB log file or paste log text.",
      });
    }

    const diagnosis = analyzeSebLogs(normalizedFiles);
    const { shortId } = getOrCreateDeviceToken(req, res);
    const ip = getClientIp(req);
    const deviceInfo = parseDeviceInfo(req);

    const displayName =
      rawStudentName || diagnosis.metadata.computerName || "Unknown Student";

    const logsDir =
      settings && settings.submissionsFolder && settings.sessionName
        ? path.join(settings.submissionsFolder, settings.sessionName, "_seb_logs")
        : path.join(assetsDir, "seb-logs");

    const reportId = crypto.randomUUID();
    const submittedAt = Date.now();
    const safePrefix = `${submittedAt}_${(getSafeStudentName(displayName) || "student").replace(/\s+/g, "_")}`;

    try {
      fs.mkdirSync(logsDir, { recursive: true });
      for (const f of normalizedFiles) {
        const safeFileName =
          f.fileName.replace(/[^a-zA-Z0-9._-]/g, "_") || "seb.log";
        fs.writeFileSync(
          path.join(logsDir, `${safePrefix}_${safeFileName}`),
          f.content,
          "utf8",
        );
      }
      fs.writeFileSync(
        path.join(logsDir, `${safePrefix}_diagnosis.json`),
        JSON.stringify(
          {
            id: reportId,
            studentName: displayName,
            ip,
            shortId,
            deviceType: deviceInfo.deviceType,
            os: deviceInfo.os,
            browser: deviceInfo.browser,
            submittedAt,
            fileNames: normalizedFiles.map((f) => f.fileName),
            diagnosis,
          },
          null,
          2,
        ),
        "utf8",
      );
    } catch (err) {
      console.error("Failed to save SEB log files to disk:", err);
    }

    const report = {
      id: reportId,
      studentName: displayName,
      computerName: diagnosis.metadata.computerName || "",
      sebVersion: diagnosis.metadata.sebVersion || "",
      sebOs: diagnosis.metadata.os || "",
      ip,
      shortId,
      deviceType: deviceInfo.deviceType,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      fileNames: normalizedFiles.map((f) => f.fileName),
      diagnosis,
      rawLogs: normalizedFiles.map((f) => ({
        fileName: f.fileName,
        content: f.content.slice(0, 120000),
      })),
      savedDir: logsDir,
      submittedAt,
      dismissed: false,
    };

    sebLogReports.unshift(report);
    if (sebLogReports.length > 100) {
      sebLogReports.length = 100;
    }

    return res.json({
      ok: true,
      reportId: report.id,
      diagnosis,
      hostNotified: true,
    });
  });

  app.get("/settings", (req, res) => {
    if (!settings) {
      return res.json(null);
    }
    const { allowedNames, ...publicSettings } = settings;
    res.json({
      ...publicSettings,
      restrictToRegistry: Boolean(settings.restrictToRegistry),
      lockOneNamePerBrowser: Boolean(settings.lockOneNamePerBrowser),
      limitSubmissions: Boolean(settings.limitSubmissions),
      maxSubmissions: settings.limitSubmissions
        ? Math.max(1, Number(settings.maxSubmissions) || 1)
        : 0,
      registryCount: Array.isArray(allowedNames) ? allowedNames.length : 0,
    });
  });

  app.get("/session", (req, res) => {
    if (!sessionActive) {
      return res.json({ active: false });
    }
    const msLeft = settings.endTime - Date.now();
    res.json({
      id: sessionId,
      msLeft: msLeft,
      active: sessionActive,
      restrictToRegistry: Boolean(settings?.restrictToRegistry),
      lockOneNamePerBrowser: Boolean(settings?.lockOneNamePerBrowser),
      limitSubmissions: Boolean(settings?.limitSubmissions),
      maxSubmissions: settings?.limitSubmissions
        ? Math.max(1, Number(settings.maxSubmissions) || 1)
        : 0,
    });
  });

  app.get("/submissions/status", (req, res) => {
    if (!sessionActive || !settings) {
      return res.json({
        ok: true,
        count: 0,
        limitSubmissions: false,
        maxSubmissions: 0,
        limitReached: false,
        lastSubmission: null,
        pendingRetryId: null,
      });
    }

    const rawName = String(req.query?.name || "").trim();
    const safeName = getSafeStudentName(rawName);
    const files = safeName ? getStudentSubmissionFiles(rawName) : [];
    const limitSubmissions = Boolean(settings.limitSubmissions);
    const maxSubmissions = limitSubmissions
      ? Math.max(1, Number(settings.maxSubmissions) || 1)
      : 0;
    const limitReached = limitSubmissions && files.length >= maxSubmissions;

    let pendingRetryId = null;
    if (safeName) {
      for (const reqItem of retryRequests.values()) {
        if (reqItem.safeName === safeName && reqItem.status === "pending") {
          pendingRetryId = reqItem.id;
          break;
        }
      }
    }

    const latest = files[0] || null;
    return res.json({
      ok: true,
      count: files.length,
      limitSubmissions,
      maxSubmissions,
      limitReached,
      lastSubmission: latest
        ? { file: latest.file, label: latest.label, mtimeMs: latest.mtimeMs }
        : null,
      pendingRetryId,
    });
  });

  app.post("/auth/retry-request", (req, res) => {
    if (!sessionActive || !settings) {
      return res.status(403).json({ ok: false, error: "No active session." });
    }

    const rawName = String(req.body?.personName || "").trim();
    if (!rawName) {
      return res
        .status(400)
        .json({ ok: false, error: "Student name is required." });
    }

    const { deviceToken, shortId } = getOrCreateDeviceToken(req, res);
    const ip = getClientIp(req);
    const deviceInfo = parseDeviceInfo(req);

    const check = isNameAllowed(rawName);
    const canonicalName = check.canonicalName || rawName;
    const safeName = getSafeStudentName(canonicalName);
    const files = getStudentSubmissionFiles(canonicalName);

    if (files.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "You don't have a submission to retry yet.",
      });
    }

    const latest = files[0];

    for (const reqItem of retryRequests.values()) {
      if (reqItem.safeName === safeName && reqItem.status === "pending") {
        reqItem.lastFile = latest.file;
        reqItem.lastLabel = latest.label;
        reqItem.lastSubmittedAt = latest.mtimeMs;
        reqItem.ip = ip;
        reqItem.deviceType = deviceInfo.deviceType;
        reqItem.os = deviceInfo.os;
        reqItem.browser = deviceInfo.browser;
        reqItem.requestedAt = Date.now();
        return res.json({ ok: true, request: reqItem });
      }
    }

    const requestId = crypto.randomUUID();
    const requestObj = {
      id: requestId,
      personName: canonicalName,
      safeName,
      deviceToken,
      shortId,
      ip,
      deviceType: deviceInfo.deviceType,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      lastFile: latest.file,
      lastLabel: latest.label,
      lastSubmittedAt: latest.mtimeMs,
      status: "pending",
      requestedAt: Date.now(),
      resolvedAt: null,
      deletedLabel: null,
    };

    retryRequests.set(requestId, requestObj);
    return res.json({ ok: true, request: requestObj });
  });

  app.get("/auth/retry-status/:requestId", (req, res) => {
    const reqObj = retryRequests.get(req.params.requestId);
    if (!reqObj) {
      return res.status(404).json({ ok: false, error: "Request not found" });
    }

    const files = getStudentSubmissionFiles(reqObj.personName);
    const limitSubmissions = Boolean(settings?.limitSubmissions);
    const maxSubmissions = limitSubmissions
      ? Math.max(1, Number(settings.maxSubmissions) || 1)
      : 0;
    const limitReached = limitSubmissions && files.length >= maxSubmissions;

    return res.json({
      ok: true,
      id: reqObj.id,
      status: reqObj.status,
      personName: reqObj.personName,
      deletedLabel: reqObj.deletedLabel || reqObj.lastLabel,
      count: files.length,
      maxSubmissions,
      limitSubmissions,
      limitReached,
    });
  });

  app.post("/auth/login", (req, res) => {
    if (!sessionActive || !settings) {
      return res
        .status(403)
        .json({ ok: false, code: "NO_SESSION", error: "No active session." });
    }

    const rawName = String(req.body?.name || "").trim();
    if (!rawName) {
      return res
        .status(400)
        .json({ ok: false, code: "EMPTY_NAME", error: "Name cannot be empty." });
    }

    const { deviceToken, shortId } = getOrCreateDeviceToken(req, res);
    const ip = getClientIp(req);
    const deviceInfo = parseDeviceInfo(req);

    const check = isNameAllowed(rawName);
    if (!check.allowed) {
      return res.status(403).json({
        ok: false,
        code: "NOT_IN_REGISTRY",
        error: "This name is not on the allowed exam registry.",
        deviceToken,
      });
    }

    const canonicalName = check.canonicalName;
    const normalized = normalizeName(canonicalName);
    const existing = deviceBindings.get(deviceToken);

    if (
      settings.lockOneNamePerBrowser &&
      existing &&
      existing.normalizedName !== normalized
    ) {
      let pendingRequest = null;
      for (const reqItem of switchRequests.values()) {
        if (
          reqItem.deviceToken === deviceToken &&
          reqItem.status === "pending"
        ) {
          pendingRequest = reqItem;
          break;
        }
      }

      return res.status(409).json({
        ok: false,
        code: "DEVICE_LOCKED",
        error: `This browser is locked to ${existing.name} for this session.`,
        boundName: existing.name,
        requestedName: canonicalName,
        deviceToken,
        shortId,
        pendingRequestId: pendingRequest ? pendingRequest.id : null,
      });
    }

    deviceBindings.set(deviceToken, {
      name: canonicalName,
      normalizedName: normalized,
      ip,
      deviceToken,
      shortId,
      deviceType: deviceInfo.deviceType,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      userAgent: deviceInfo.userAgent,
      boundAt: existing ? existing.boundAt : Date.now(),
      lastSeen: Date.now(),
    });

    return res.json({
      ok: true,
      boundName: canonicalName,
      deviceToken,
      shortId,
      deviceType: deviceInfo.deviceType,
    });
  });

  app.post("/auth/switch-request", (req, res) => {
    if (!sessionActive || !settings) {
      return res
        .status(403)
        .json({ ok: false, error: "No active session." });
    }

    const { deviceToken, shortId } = getOrCreateDeviceToken(req, res);
    const ip = getClientIp(req);
    const deviceInfo = parseDeviceInfo(req);
    const rawToName = String(req.body?.toName || "").trim();

    if (!rawToName) {
      return res
        .status(400)
        .json({ ok: false, error: "Target name is required." });
    }

    const check = isNameAllowed(rawToName);
    if (!check.allowed) {
      return res.status(403).json({
        ok: false,
        code: "NOT_IN_REGISTRY",
        error: "Requested name is not on the allowed exam registry.",
      });
    }

    const existingBinding = deviceBindings.get(deviceToken);
    const fromName =
      existingBinding?.name ||
      String(req.body?.fromName || "").trim() ||
      "Unknown";
    const toName = check.canonicalName;

    for (const reqItem of switchRequests.values()) {
      if (reqItem.deviceToken === deviceToken && reqItem.status === "pending") {
        reqItem.fromName = fromName;
        reqItem.toName = toName;
        reqItem.ip = ip;
        reqItem.deviceType = deviceInfo.deviceType;
        reqItem.os = deviceInfo.os;
        reqItem.browser = deviceInfo.browser;
        reqItem.requestedAt = Date.now();
        return res.json({ ok: true, request: reqItem });
      }
    }

    const requestId = crypto.randomUUID();
    const requestObj = {
      id: requestId,
      deviceToken,
      shortId,
      ip,
      deviceType: deviceInfo.deviceType,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      fromName,
      toName,
      status: "pending",
      requestedAt: Date.now(),
      resolvedAt: null,
    };

    switchRequests.set(requestId, requestObj);
    return res.json({ ok: true, request: requestObj });
  });

  app.get("/auth/switch-status/:requestId", (req, res) => {
    const reqObj = switchRequests.get(req.params.requestId);
    if (!reqObj) {
      return res.status(404).json({ ok: false, error: "Request not found" });
    }
    return res.json({
      ok: true,
      id: reqObj.id,
      status: reqObj.status,
      fromName: reqObj.fromName,
      toName: reqObj.toName,
    });
  });

  app.get("/seb/info", (req, res) => {
    const info = resolveSebFile();
    res.json({
      ready: Boolean(info),
      fileName: info?.fileName || null,
      sessionName: info?.sessionName || settings?.sessionName || null,
      generatedAt: info?.generatedAt || null,
      downloadUrl: "/seb/download",
    });
  });

  app.get("/seb/download", (req, res) => {
    const info = resolveSebFile();
    if (!info) {
      return res
        .status(404)
        .send("No .seb file has been generated yet. Please ask your exam host to generate it first.");
    }
    return res.download(info.filePath, info.fileName);
  });

  app.get("/seb", (req, res) => {
    if (req.query?.download === "1" || req.query?.raw === "1") {
      const info = resolveSebFile();
      if (!info) {
        return res
          .status(404)
          .send("No .seb file has been generated yet. Please ask your exam host to generate it first.");
      }
      return res.download(info.filePath, info.fileName);
    }
    return res.sendFile(path.join(__dirname, "public", "seb-download.html"));
  });

  app.get("/templates", (req, res) => {
    const file = path.join(assetsDir, "Template.html");
    if (!fs.existsSync(file)) return res.json({ code: null });

    const code = fs.readFileSync(file, "utf8");
    res.json({ code });
  });

  app.post("/upload-template", (req, res) => {
    const { code } = req.body;
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(path.join(assetsDir, "Template.html"), String(code || ""));
    res.json({ response: true });
  });

  app.post("/upload-asset", asset.single("asset"), (req, res) => {
    res.json({ url: "/assets/" + req.file.filename });
  });

  app.post(
    "/upload-assets",
    (req, res, next) => {
      fs.mkdirSync(assetsDir, { recursive: true });
      for (const file of fs.readdirSync(assetsDir)) {
        if (file.startsWith("refrenceImg")) {
          fs.rmSync(path.join(assetsDir, file), { force: true });
        }
      }
      req._refUploadIndex = 0;
      next();
    },
    referenceUpload.array("assets"),
    (req, res) => {
      const urls = (req.files || []).map((file) => "/assets/" + file.filename);
      res.json({ urls });
    },
  );

  app.use("/assets", express.static(assetsDir));

  app.post("/submit", (req, res) => {
    if (!sessionActive || !settings) {
      return res.status(403).json({ error: "No active session" });
    }

    const { html, css, js, mode, personName, submissionName } = req.body;

    if (
      !personName ||
      (typeof html !== "string" && typeof css !== "string" && typeof js !== "string")
    ) {
      return res.status(400).json({ error: "Missing name or work" });
    }

    const { deviceToken, shortId } = getOrCreateDeviceToken(req, res);
    const ip = getClientIp(req);
    const deviceInfo = parseDeviceInfo(req);

    const check = isNameAllowed(personName);
    if (!check.allowed) {
      return res.status(403).json({
        code: "NOT_IN_REGISTRY",
        error: "Your name is not on the allowed exam registry.",
      });
    }

    const canonicalName = check.canonicalName;
    const normalized = normalizeName(canonicalName);
    const existing = deviceBindings.get(deviceToken);

    if (
      settings.lockOneNamePerBrowser &&
      existing &&
      existing.normalizedName !== normalized
    ) {
      return res.status(403).json({
        code: "DEVICE_LOCKED",
        error: `This browser is locked to ${existing.name}. Request a name switch from the host.`,
        boundName: existing.name,
      });
    }

    const existingFiles = getStudentSubmissionFiles(canonicalName);
    const limitSubmissions = Boolean(settings.limitSubmissions);
    const maxSubmissions = limitSubmissions
      ? Math.max(1, Number(settings.maxSubmissions) || 1)
      : 0;

    if (limitSubmissions && existingFiles.length >= maxSubmissions) {
      return res.status(403).json({
        ok: false,
        code: "SUBMISSION_LIMIT_REACHED",
        error: `You have reached the submission limit (${maxSubmissions}).`,
        count: existingFiles.length,
        maxSubmissions,
        limitReached: true,
      });
    }

    deviceBindings.set(deviceToken, {
      name: canonicalName,
      normalizedName: normalized,
      ip,
      deviceToken,
      shortId,
      deviceType: deviceInfo.deviceType,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      userAgent: deviceInfo.userAgent,
      boundAt: existing ? existing.boundAt : Date.now(),
      lastSeen: Date.now(),
    });

    const safeName = getSafeStudentName(canonicalName);
    const now = new Date();
    const submittedAt = now.toISOString();
    const stamp = formatSubmissionTimestamp(now);
    const newCount = existingFiles.length + 1;
    const rawLabel = String(submissionName || "").trim();
    const displayLabel = rawLabel || `Submission ${newCount}`;
    const safeLabel = getSafeSubmissionLabel(rawLabel);
    const personDir = path.join(
      settings.submissionsFolder,
      settings.sessionName,
      safeName,
    );

    fs.mkdirSync(personDir, { recursive: true });

    const rawBaseName = safeLabel ? `${safeLabel}_${stamp}` : stamp;
    let baseName = rawBaseName;
    let dupIndex = 2;
    while (
      fs.existsSync(path.join(personDir, baseName)) ||
      fs.existsSync(path.join(personDir, `${baseName}.html`))
    ) {
      baseName = `${rawBaseName} (${dupIndex})`;
      dupIndex++;
    }

    const submissionMode = mode === "separate" ? "separate" : "mixed";
    let storedRef = `${baseName}.html`;

    if (submissionMode === "separate") {
      const subDir = path.join(personDir, baseName);
      fs.mkdirSync(subDir, { recursive: true });
      fs.writeFileSync(
        path.join(subDir, "index.html"),
        buildSeparateIndexHtml(html || ""),
      );
      fs.writeFileSync(path.join(subDir, "style.css"), String(css || ""));
      fs.writeFileSync(path.join(subDir, "script.js"), String(js || ""));
      storedRef = baseName;
    } else {
      fs.writeFileSync(path.join(personDir, storedRef), String(html || ""));
    }

    appendSubmissionMetadata({
      personName: canonicalName,
      safeName,
      submissionName: displayLabel,
      file: storedRef,
      isFolder: submissionMode === "separate",
      mode: submissionMode,
      submittedAt,
      timestamp: Date.now(),
      ip,
      deviceToken,
      shortId,
      deviceType: deviceInfo.deviceType,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
    });

    const limitReached = limitSubmissions && newCount >= maxSubmissions;

    res.json({
      ok: true,
      deviceToken,
      shortId,
      count: newCount,
      maxSubmissions,
      limitSubmissions,
      limitReached,
      lastSubmission: {
        file: storedRef,
        label: displayLabel,
        mode: submissionMode,
        mtimeMs: Date.now(),
      },
    });
  });

  return new Promise((resolve) => {
    app.listen(port, "0.0.0.0", () => {
      resolve({ port, ip: getLocalIP(), hostname: os.hostname() });
    });
  });
}

function setSettings(config) {
  settings = config;
  allowedNameMap = new Map();
  if (config && Array.isArray(config.allowedNames)) {
    for (const raw of config.allowedNames) {
      const cleaned = String(raw || "").trim().replace(/\s+/g, " ");
      if (!cleaned) continue;
      const key = normalizeName(cleaned);
      if (!allowedNameMap.has(key)) {
        allowedNameMap.set(key, cleaned);
      }
    }
  }
}

function getSettings() {
  return settings;
}

function startSession() {
  sessionId = crypto.randomUUID();
  sessionActive = true;
  deviceBindings = new Map();
  switchRequests = new Map();
  retryRequests = new Map();
}
function endSession() {
  sessionId = 0;
  sessionActive = false;
  browserExamKey = null;
  generatedSebFile = null;
  deviceBindings = new Map();
  switchRequests = new Map();
  retryRequests = new Map();
  sebLogReports = [];
  try {
    fs.rmSync(path.join(assetsDir, "Template.html"), { force: true });
  } catch (err) {}
}

function setGeneratedSebFile(info) {
  if (!info || !info.filePath) {
    generatedSebFile = null;
    return null;
  }
  generatedSebFile = {
    filePath: info.filePath,
    fileName: info.fileName || path.basename(info.filePath),
    sessionName: info.sessionName || "",
    generatedAt: Date.now(),
  };
  return generatedSebFile;
}

function resolveSebFile() {
  if (generatedSebFile?.filePath && fs.existsSync(generatedSebFile.filePath)) {
    return generatedSebFile;
  }
  if (!settings || !settings.submissionsFolder || !settings.sessionName) {
    return null;
  }
  const safeName = String(settings.sessionName).replace(/[<>:"/\\|?*]/g, "_");
  const candidates = [
    path.join(settings.submissionsFolder, safeName, `${safeName}.seb`),
  ];
  if (safeName !== settings.sessionName) {
    candidates.push(
      path.join(
        settings.submissionsFolder,
        settings.sessionName,
        `${settings.sessionName}.seb`,
      ),
    );
  }
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return {
        filePath,
        fileName: `${safeName}.seb`,
        sessionName: settings.sessionName,
        generatedAt: fs.statSync(filePath).mtimeMs,
      };
    }
  }
  return null;
}

function getSebLogReports() {
  return sebLogReports.filter((r) => !r.dismissed);
}

function dismissSebLogReport(reportId) {
  const report = sebLogReports.find((r) => r.id === reportId);
  if (!report) {
    return { ok: false, error: "Report not found" };
  }
  report.dismissed = true;
  return { ok: true };
}

function getRetryRequests() {
  return Array.from(retryRequests.values()).sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (a.status !== "pending" && b.status === "pending") return 1;
    return b.requestedAt - a.requestedAt;
  });
}

function resolveRetryRequest(requestId, approve) {
  const reqObj = retryRequests.get(requestId);
  if (!reqObj) {
    return { ok: false, error: "Request not found" };
  }

  reqObj.status = approve ? "approved" : "denied";
  reqObj.resolvedAt = Date.now();

  if (approve) {
    const files = getStudentSubmissionFiles(reqObj.personName);
    if (files.length > 0) {
      const latest = files[0];
      try {
        fs.rmSync(latest.fullPath, { recursive: true, force: true });
      } catch (err) {
        console.error("Failed to delete last submission:", err);
      }

      const metaList = readSubmissionMetadata();
      const filtered = metaList.filter(
        (m) => !(m.safeName === reqObj.safeName && m.file === latest.file),
      );
      writeSubmissionMetadata(filtered);

      reqObj.deletedFile = latest.file;
      reqObj.deletedLabel = latest.label;
    }
  }

  return { ok: true, request: reqObj };
}

function getSwitchRequests() {
  return Array.from(switchRequests.values()).sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (a.status !== "pending" && b.status === "pending") return 1;
    return b.requestedAt - a.requestedAt;
  });
}

function resolveSwitchRequest(requestId, approve) {
  const reqObj = switchRequests.get(requestId);
  if (!reqObj) {
    return { ok: false, error: "Request not found" };
  }

  reqObj.status = approve ? "approved" : "denied";
  reqObj.resolvedAt = Date.now();

  if (approve) {
    const existing = deviceBindings.get(reqObj.deviceToken);
    deviceBindings.set(reqObj.deviceToken, {
      name: reqObj.toName,
      normalizedName: normalizeName(reqObj.toName),
      ip: reqObj.ip || existing?.ip || "unknown",
      deviceToken: reqObj.deviceToken,
      shortId: reqObj.shortId || formatShortId(reqObj.deviceToken),
      deviceType: reqObj.deviceType || existing?.deviceType || "PC",
      os: reqObj.os || existing?.os || "Unknown OS",
      browser: reqObj.browser || existing?.browser || "Browser",
      userAgent: existing?.userAgent || "",
      boundAt: Date.now(),
      lastSeen: Date.now(),
    });
  }

  return { ok: true, request: reqObj };
}

function getDeviceMetadataForSession() {
  const entries = readSubmissionMetadata();
  const bySafeName = new Map();
  const namesByIp = new Map();
  const namesByToken = new Map();

  for (const entry of entries) {
    const safeName =
      entry.safeName ||
      String(entry.personName || "").replace(/[^a-zA-Z0-9-_ ]/g, "");
    if (!safeName) continue;

    const displayName = entry.personName || safeName;
    const prev = bySafeName.get(safeName);
    if (!prev || (entry.timestamp || 0) >= (prev.timestamp || 0)) {
      bySafeName.set(safeName, {
        personName: displayName,
        ip: entry.ip || "unknown",
        deviceToken: entry.deviceToken || "",
        shortId: entry.shortId || formatShortId(entry.deviceToken),
        deviceType: entry.deviceType || "PC",
        os: entry.os || "Unknown OS",
        browser: entry.browser || "Browser",
        timestamp: entry.timestamp || 0,
      });
    }

    if (entry.ip && entry.ip !== "unknown") {
      if (!namesByIp.has(entry.ip)) namesByIp.set(entry.ip, new Set());
      namesByIp.get(entry.ip).add(displayName);
    }
    if (entry.deviceToken) {
      if (!namesByToken.has(entry.deviceToken)) {
        namesByToken.set(entry.deviceToken, new Set());
      }
      namesByToken.get(entry.deviceToken).add(displayName);
    }
  }

  return { bySafeName, namesByIp, namesByToken };
}

function setBrowserExamKey(key) {
  browserExamKey = key || null;
}

function setEnforceBrowserExamKey(enabled) {
  enforceBrowserExamKey = Boolean(enabled);
  return enforceBrowserExamKey;
}

module.exports = {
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
};
