const path = require("path");

const CATEGORY_PRIORITY = [
  "cursor",
  "prohibited_app",
  "display",
  "remote_session",
  "vm",
  "ease_of_access",
  "version",
  "service",
  "network",
  "password",
  "unknown",
  "healthy",
];

const SEVERITY_RANK = {
  error: 3,
  warning: 2,
  info: 1,
};

function dedupeStrings(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const cleaned = String(item || "").trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function extractConfigBasename(rawUri) {
  const raw = String(rawUri || "").trim();
  if (!raw) return "";
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // Keep raw string if URI decoding fails
  }
  const normalized = decoded.replace(/^file:\/+/i, "");
  const parts = normalized.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : decoded;
}

function extractAppFolderFromPath(filePath) {
  const normalized = String(filePath || "").replace(/\//g, "\\");
  const patterns = [
    /\\AppData\\(?:Local|Roaming|LocalLow)\\([^\\]+)\\/i,
    /\\Program Files(?:\s*\(x86\))?\\([^\\]+)\\/i,
    /\\ProgramData\\([^\\]+)\\/i,
    /\\Users\\[^\\]+\\([^\\]+)\\/i,
  ];
  for (const re of patterns) {
    const m = normalized.match(re);
    if (m && m[1]) {
      return m[1].trim();
    }
  }
  const dir = path.win32.dirname(normalized);
  const base = path.win32.basename(dir);
  if (
    base &&
    !/^(normal|cursors?|assets?|resources?|themes?|default|app)$/i.test(base)
  ) {
    return base;
  }
  const grandParent = path.win32.basename(path.win32.dirname(dir));
  return grandParent && grandParent !== "." ? grandParent : "";
}

function extractMetadata(text) {
  const src = String(text || "");

  const versionMatch = src.match(
    /Safe Exam Browser,\s*Version\s+([^\r\n,]+)/i,
  );
  const osMatch = src.match(/^\s*#\s*Running on\s+([^\r\n]+)/im);
  const computerMatch = src.match(/^\s*#\s*Computer\s+'([^']+)'/im);
  const configMatch = src.match(
    /Found command-line argument for configuration resource:\s*'([^']+)'/i,
  );
  const timeMatch = src.match(/\b(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/);

  return {
    sebVersion: versionMatch ? versionMatch[1].trim() : "",
    os: osMatch ? osMatch[1].trim() : "",
    computerName: computerMatch ? computerMatch[1].trim() : "",
    configFile: configMatch ? extractConfigBasename(configMatch[1]) : "",
    timestamp: timeMatch ? timeMatch[1].trim() : "",
  };
}

function extractKeyLogLines(text, maxLines = 20) {
  const lines = String(text || "").split(/\r?\n/);
  const matched = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (
      /\b(WARNING|ERROR|FATAL):/i.test(line) ||
      /Session Start Failed|terminated automatically|is compromised|prohibited|PasswordInvalid|Failed to verify|Failed to load|Failed to initialize|CreateDesktop/i.test(
        line,
      )
    ) {
      matched.push(line);
      if (matched.length >= maxLines) break;
    }
  }
  return matched;
}

function analyzeCursorRule(text) {
  const compromisedRegex =
    /Configuration of cursor '([^']+)' is compromised:\s*'([^']+)'/gi;
  const cursorNames = [];
  const cursorPaths = [];
  const appFolders = [];
  const offendingDetails = [];

  let match;
  while ((match = compromisedRegex.exec(text)) !== null) {
    const cursorName = (match[1] || "").trim();
    const cursorPath = (match[2] || "").trim();
    if (cursorName) cursorNames.push(cursorName);
    if (cursorPath) {
      cursorPaths.push(cursorPath);
      const appFolder = extractAppFolderFromPath(cursorPath);
      if (appFolder) appFolders.push(appFolder);
      const fileBase = path.win32.basename(cursorPath);
      offendingDetails.push(
        cursorName ? `${cursorName} -> ${fileBase}` : fileBase,
      );
    }
  }

  const hasCursorFailure =
    cursorPaths.length > 0 ||
    /Cursor configuration is compromised|Failed to verify cursor configuration/i.test(
      text,
    );

  if (!hasCursorFailure) return null;

  const uniqueApps = dedupeStrings(appFolders);
  const offendingItems = dedupeStrings([...uniqueApps, ...offendingDetails]);
  const appMention =
    uniqueApps.length > 0
      ? ` from "${uniqueApps.join(", ")}"`
      : "";
  const cursorList =
    offendingDetails.length > 0
      ? ` (${offendingDetails.join(", ")})`
      : "";

  const explanation =
    `Safe Exam Browser aborted startup because Windows is currently using custom mouse cursor files${appMention}${cursorList}. ` +
    `SEB's security check blocks third-party cursor packs by default unless cursor verification is disabled in the .seb file.`;

  const steps = [
    uniqueApps.length > 0
      ? `Close or pause the custom cursor app (${uniqueApps.join(", ")}) from the Windows system tray or Task Manager.`
      : "Close or disable any custom mouse cursor app running in the background.",
    "Open Windows Settings -> Bluetooth & devices -> Mouse -> Additional mouse settings -> Pointers, set Scheme to 'Windows Default (system scheme)', and click Apply.",
    "Ask your exam host for the updated .seb file (CodeLo's latest .seb config allows custom cursors automatically).",
    "Re-open the .seb exam file to join the exam.",
  ];

  return {
    category: "cursor",
    severity: "error",
    summary: "Custom mouse cursor blocked by Safe Exam Browser",
    offendingItems:
      offendingItems.length > 0 ? offendingItems : ["Custom Windows Cursor"],
    explanation,
    steps,
  };
}

function analyzeProhibitedAppRule(text) {
  const apps = [];
  const processes = [];

  const belongsRegex =
    /Process\s+([^\s]+)\s+belongs to application\s+'([^']+)'/gi;
  let m;
  while ((m = belongsRegex.exec(text)) !== null) {
    if (m[1]) processes.push(m[1].trim());
    if (m[2]) apps.push(m[2].trim());
  }

  const foundRegex = /Found prohibited application[^'\r\n]*'([^']+)'/gi;
  while ((m = foundRegex.exec(text)) !== null) {
    if (m[1]) apps.push(m[1].trim());
  }

  const failedTermRegex =
    /Failed to terminate(?:\s+process|\s+application)?\s+'([^']+)'/gi;
  while ((m = failedTermRegex.exec(text)) !== null) {
    if (m[1]) apps.push(m[1].trim());
  }

  const needsTermRegex =
    /Application\s+'([^']+)'\s+(?:is running|must be closed|cannot be running)/gi;
  while ((m = needsTermRegex.exec(text)) !== null) {
    if (m[1]) apps.push(m[1].trim());
  }

  const hasProhibitedText =
    apps.length > 0 ||
    processes.length > 0 ||
    /prohibited\s+(?:process|application)|needs to be terminated/i.test(text);

  if (!hasProhibitedText) return null;

  const offendingItems = dedupeStrings([...apps, ...processes]);
  const appSummaryList = dedupeStrings(apps.length > 0 ? apps : processes);
  const summary =
    appSummaryList.length > 0
      ? `Blocked app running: ${appSummaryList.slice(0, 3).join(", ")}`
      : "A prohibited background application is running";

  const targetText =
    offendingItems.length > 0
      ? `the blocked app or process (${offendingItems.join(", ")})`
      : "a disallowed background application";

  return {
    category: "prohibited_app",
    severity: "error",
    summary,
    offendingItems:
      offendingItems.length > 0 ? offendingItems : ["Prohibited Application"],
    explanation: `Safe Exam Browser detected ${targetText} running on this computer and cannot continue until it is completely closed.`,
    steps: [
      appSummaryList.length > 0
        ? `Completely quit ${appSummaryList.join(", ")} (also check hidden icons in the system tray near the clock on Windows or the menu bar on macOS).`
        : "Close all background chat, screen-recording, remote-control, and browser apps (check the system tray as well).",
      "Open Task Manager (Ctrl + Shift + Esc on Windows) or Activity Monitor (macOS) and End Task on any remaining listed processes.",
      "Wait 5 seconds, then open the .seb exam file again.",
    ],
  };
}

function analyzeDisplayRule(text) {
  const countMatch = text.match(
    /Detected\s+(\d+)\s+active displays?\s+and\s+(\d+)\s+are allowed/i,
  );
  const hasDisplayIssue =
    Boolean(countMatch) ||
    /only internal displays are allowed|Display configuration is not valid|external display(?:s)?\s+(?:are|is)\s+not allowed/i.test(
      text,
    );

  if (!hasDisplayIssue) return null;

  const offendingItems = countMatch
    ? [`${countMatch[1]} displays detected (max ${countMatch[2]} allowed)`]
    : ["External / multiple display"];

  return {
    category: "display",
    severity: "error",
    summary: "Multiple or external monitor detected",
    offendingItems,
    explanation: countMatch
      ? `Safe Exam Browser detected ${countMatch[1]} active monitors, while this exam only allows ${countMatch[2]}.`
      : "Safe Exam Browser detected an external or multi-monitor setup that is not allowed for this exam.",
    steps: [
      "Unplug any external HDMI, DisplayPort, VGA, or USB-C monitors connected to your laptop.",
      "On Windows, press Win + P and choose 'PC screen only' to make sure only the main screen is active.",
      "Re-open the .seb exam file.",
    ],
  };
}

function analyzeRemoteSessionRule(text) {
  const positiveRemote =
    /appears to be a remote session|Remote session is not allowed|running in a remote desktop/i.test(
      text,
    );
  if (!positiveRemote) return null;

  return {
    category: "remote_session",
    severity: "error",
    summary: "Remote desktop / screen sharing session detected",
    offendingItems: ["Remote Desktop / Screen Sharing"],
    explanation:
      "Safe Exam Browser detected that you are connecting over a Remote Desktop or screen-sharing session, which is blocked during exams.",
    steps: [
      "Disconnect from Remote Desktop (RDP), AnyDesk, TeamViewer, Parsec, or any screen-sharing tool.",
      "Sit directly at the physical computer and sign in locally.",
      "Launch the .seb exam file again.",
    ],
  };
}

function analyzeVmRule(text) {
  const positiveVm =
    /appears to be a virtual machine|Virtual machine detected|running inside a virtual machine/i.test(
      text,
    );
  if (!positiveVm) return null;

  return {
    category: "vm",
    severity: "error",
    summary: "Virtual machine detected (not allowed)",
    offendingItems: ["Virtual Machine"],
    explanation:
      "Safe Exam Browser detected that it is running inside a virtual machine, which is disallowed by exam security rules.",
    steps: [
      "Exit VirtualBox, VMware, Parallels, or Hyper-V.",
      "Open the .seb exam file directly on the physical host laptop/PC.",
    ],
  };
}

function analyzeEaseOfAccessRule(text) {
  const compromised =
    /Ease of access configuration is compromised|Failed to verify ease of access/i.test(
      text,
    );
  if (!compromised) return null;

  return {
    category: "ease_of_access",
    severity: "error",
    summary: "Windows Ease of Access / Accessibility tool conflict",
    offendingItems: ["Windows Ease of Access"],
    explanation:
      "Safe Exam Browser detected a modified Windows Ease of Access tool or overlay during startup and stopped the session.",
    steps: [
      "Close Magnifier, Narrator, On-Screen Keyboard, or any third-party screen/accessibility overlay.",
      "Try opening the .seb file again.",
    ],
  };
}

function analyzePasswordRule(text) {
  // Real SEB logs ALWAYS emit an empty-password PasswordNeeded failure before prompting.
  // Only classify as a password failure if parsing did NOT subsequently succeed.
  const hasSuccess = /Finished parsing\s*->\s*Result:\s*Success/i.test(text);
  const hasInvalidPwd =
    /Result:\s*PasswordInvalid|invalid password|wrong password/i.test(text);
  const hasPasswordNeededAbort =
    /Result:\s*PasswordNeeded|The authentication failed due to an invalid password or corrupted data/i.test(
      text,
    ) && !hasSuccess;

  if (!hasPasswordNeededAbort && !(hasInvalidPwd && !hasSuccess)) {
    return null;
  }

  return {
    category: "password",
    severity: "warning",
    summary: "Wrong SEB unlock password or corrupted .seb file",
    offendingItems: ["SEB Configuration Password"],
    explanation:
      "Safe Exam Browser could not unlock or decrypt the .seb configuration file. Either the unlock password entered was incorrect, or the .seb file was corrupted.",
    steps: [
      "Re-open the .seb file and re-type the SEB unlock password carefully (check Caps Lock and keyboard layout).",
      "If it still fails, ask the exam host for a freshly downloaded copy of the .seb file.",
    ],
  };
}

function analyzeVersionRule(text) {
  if (
    !/minimum required version|version is not allowed|SEB version.*not supported|outdated version of Safe Exam Browser/i.test(
      text,
    )
  ) {
    return null;
  }

  return {
    category: "version",
    severity: "error",
    summary: "Safe Exam Browser version is outdated or incompatible",
    offendingItems: ["Safe Exam Browser Version"],
    explanation:
      "Your installed version of Safe Exam Browser does not meet the version required by this exam file.",
    steps: [
      "Install the latest official Safe Exam Browser release (from safeexambrowser.org).",
      "Restart your computer if prompted, then open the .seb file again.",
    ],
  };
}

function analyzeServiceRule(text) {
  if (
    !/SEB Windows Service|Failed to initialize.*service|CreateDesktop.*failed|kiosk mode.*failed|Failed to lock down|Unable to start.*service/i.test(
      text,
    )
  ) {
    return null;
  }

  return {
    category: "service",
    severity: "error",
    summary: "Safe Exam Browser service / kiosk permissions error",
    offendingItems: ["SEB Windows Service / Kiosk Mode"],
    explanation:
      "Safe Exam Browser could not initialize its Windows kiosk/lockdown service or desktop lock.",
    steps: [
      "Restart your computer so the Safe Exam Browser Windows Service resets cleanly.",
      "Make sure your antivirus or Windows Defender is not blocking SafeExamBrowser.exe.",
      "If the issue persists, reinstall Safe Exam Browser with Administrator permissions.",
    ],
  };
}

function analyzeNetworkRule(text) {
  const errMatch = text.match(
    /(ERR_CONNECTION_REFUSED|ERR_CONNECTION_TIMED_OUT|ERR_ADDRESS_UNREACHABLE|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED)/i,
  );
  const hasNetError =
    Boolean(errMatch) ||
    /Failed to load start URL|Unable to connect to|start URL could not be loaded|The connection has timed out/i.test(
      text,
    );

  if (!hasNetError) return null;

  const offendingItems = errMatch
    ? [errMatch[1].toUpperCase()]
    : ["Host Network Connection"];

  return {
    category: "network",
    severity: "warning",
    summary: "Could not connect to the exam host server",
    offendingItems,
    explanation:
      "Safe Exam Browser started, but it could not reach the exam host address on your local network.",
    steps: [
      "Confirm your laptop is connected to the exact same Wi-Fi or LAN network as the exam host.",
      "Confirm the exam host has already clicked 'Start Session' in CodeLo and check that the server IP hasn't changed.",
      "Turn off any VPN or proxy on your computer and click Reload inside SEB.",
    ],
  };
}

function analyzeSebLog(text, fileName = "Runtime.log") {
  const content = String(text || "");
  const metadata = extractMetadata(content);
  const keyLogLines = extractKeyLogLines(content);

  const rules = [
    analyzeCursorRule,
    analyzeProhibitedAppRule,
    analyzeDisplayRule,
    analyzeRemoteSessionRule,
    analyzeVmRule,
    analyzeEaseOfAccessRule,
    analyzeVersionRule,
    analyzeServiceRule,
    analyzeNetworkRule,
    analyzePasswordRule,
  ];

  for (const rule of rules) {
    const match = rule(content);
    if (match) {
      return {
        ...match,
        metadata,
        keyLogLines,
        fileNames: [fileName],
      };
    }
  }

  const hasGenericError =
    /\b(?:ERROR|FATAL):|Session Start Failed|application initialization failed|startup aborted/i.test(
      content,
    ) || keyLogLines.some((l) => /\b(ERROR|FATAL):|Failed/i.test(l));

  if (hasGenericError) {
    const primaryLine =
      keyLogLines.find((l) => /\b(ERROR|FATAL):/i.test(l)) ||
      keyLogLines[0] ||
      "Session startup failed.";
    return {
      category: "unknown",
      severity: "warning",
      summary: "Safe Exam Browser encountered an unexpected error",
      offendingItems: ["See technical log lines"],
      explanation: `Safe Exam Browser stopped with an error (${primaryLine.replace(/^\d{4}-\d{2}-\d{2}\s+[\d:.]+\s*\[\d+\]\s*-\s*/, "").slice(0, 180)}). Your log has been sent to the host for review.`,
      steps: [
        "Close unnecessary background apps (chat, overlays, screen recorders, customizers).",
        "Restart your computer and try opening the .seb file again.",
        "If it fails again, check with your exam host — they have received this log report.",
      ],
      metadata,
      keyLogLines,
      fileNames: [fileName],
    };
  }

  return {
    category: "healthy",
    severity: "info",
    summary: "No crash or error found in this log file",
    offendingItems: [],
    explanation:
      "This log file does not contain a recorded crash or startup block. If Safe Exam Browser just crashed, make sure you selected the newest *_Runtime.log file (and *_Client.log if available) sorted by Date modified.",
    steps: [
      "Open your SEB Logs folder and sort files by Date modified (newest first).",
      "Upload the most recent Runtime.log file from the exact time SEB closed or showed an error.",
    ],
    metadata,
    keyLogLines,
    fileNames: [fileName],
  };
}

function analyzeSebLogs(files) {
  const list = Array.isArray(files) ? files : [];
  if (list.length === 0) {
    return analyzeSebLog("", "Runtime.log");
  }

  const perFile = list.map((f, idx) =>
    analyzeSebLog(f?.content || "", f?.fileName || `Log_${idx + 1}.log`),
  );

  // Merge metadata across files (Runtime.log typically holds OS/PC/SEB version)
  const mergedMetadata = {
    sebVersion: "",
    os: "",
    computerName: "",
    configFile: "",
    timestamp: "",
  };
  for (const res of perFile) {
    for (const key of Object.keys(mergedMetadata)) {
      if (!mergedMetadata[key] && res.metadata[key]) {
        mergedMetadata[key] = res.metadata[key];
      }
    }
  }

  // Pick the highest-priority finding across all uploaded files
  let chosen = perFile[0];
  for (const res of perFile.slice(1)) {
    const chosenSev = SEVERITY_RANK[chosen.severity] || 0;
    const nextSev = SEVERITY_RANK[res.severity] || 0;
    const chosenPri = CATEGORY_PRIORITY.indexOf(chosen.category);
    const nextPri = CATEGORY_PRIORITY.indexOf(res.category);

    if (
      (nextPri !== -1 && nextPri < chosenPri) ||
      (nextPri === chosenPri && nextSev > chosenSev)
    ) {
      chosen = res;
    }
  }

  const multi = perFile.length > 1;
  const combinedLines = [];
  for (let i = 0; i < perFile.length; i++) {
    const fname = list[i]?.fileName || `Log_${i + 1}.log`;
    for (const line of perFile[i].keyLogLines) {
      combinedLines.push(multi ? `[${fname}] ${line}` : line);
      if (combinedLines.length >= 25) break;
    }
    if (combinedLines.length >= 25) break;
  }

  const combinedOffending = dedupeStrings(
    perFile.flatMap((r) => (r.category === chosen.category ? r.offendingItems : [])),
  );

  return {
    ...chosen,
    offendingItems:
      combinedOffending.length > 0 ? combinedOffending : chosen.offendingItems,
    metadata: mergedMetadata,
    keyLogLines: combinedLines,
    fileNames: list.map((f, idx) => f?.fileName || `Log_${idx + 1}.log`),
  };
}

module.exports = {
  analyzeSebLog,
  analyzeSebLogs,
};
