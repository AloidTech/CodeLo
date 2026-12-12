const sessionMenu = document.getElementById("session-menu");
const editorSettings = document.getElementById("editor-settings");
const refreshSubmissionListBtn = document.getElementById(
  "refresh-submission-list-btn",
);
const deviceTooltip = document.getElementById("device-tooltip");

let livePollInterval = null;

refreshSubmissionListBtn.addEventListener("click", () => {
  LoadSubmissionList();
  LoadSwitchRequests();
  LoadRetryRequests();
  LoadSebLogs(true);
});

function StartLiveMonitoring() {
  StopLiveMonitoring();
  LoadSubmissionList();
  LoadSwitchRequests();
  LoadRetryRequests();
  LoadSebLogs(true);
  livePollInterval = setInterval(() => {
    LoadSubmissionList();
    LoadSwitchRequests();
    LoadRetryRequests();
    LoadSebLogs();
  }, 2500);
}

function StopLiveMonitoring() {
  if (livePollInterval) {
    clearInterval(livePollInterval);
    livePollInterval = null;
  }
  HideDeviceTooltip();
}

function FormatUploadTime(ms) {
  if (!ms) return "-";
  return new Date(ms).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function GetDeviceIconClass(deviceType) {
  const type = String(deviceType || "PC").toLowerCase();
  if (type === "mac") return "ti-device-laptop";
  if (type === "phone") return "ti-device-mobile";
  if (type === "tablet") return "ti-device-tablet";
  return "ti-device-desktop";
}

function EscapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function ShowDeviceTooltip(targetEl, info) {
  if (!deviceTooltip) return;
  const sharedList = Array.isArray(info.sharedWith) ? info.sharedWith : [];

  let sharedHtml = "";
  if (sharedList.length > 0) {
    sharedHtml = `
      <div class="tooltip-shared-alert">
        <i class="ti ti-alert-triangle"></i>
        <span>Same device also submitted as: <strong>${EscapeHtml(sharedList.join(", "))}</strong></span>
      </div>
    `;
  }

  deviceTooltip.innerHTML = `
    <div class="tooltip-header">
      <span class="tooltip-title">${EscapeHtml(info.name)}</span>
      <span class="device-pill">
        <i class="ti ${GetDeviceIconClass(info.deviceType)}"></i>
        ${EscapeHtml(info.deviceType || "PC")}
      </span>
    </div>
    <div class="tooltip-grid">
      <span class="tooltip-label">IP Address</span>
      <span class="tooltip-val">${EscapeHtml(info.ip || "Unknown")}</span>
      <span class="tooltip-label">Device ID</span>
      <span class="tooltip-val">${EscapeHtml(info.shortId || "Unknown")}</span>
      <span class="tooltip-label">Platform</span>
      <span class="tooltip-val">${EscapeHtml(info.os || "Unknown OS")} • ${EscapeHtml(info.browser || "Browser")}</span>
    </div>
    ${sharedHtml}
  `;

  deviceTooltip.classList.add("visible");
  deviceTooltip.setAttribute("aria-hidden", "false");
  PositionDeviceTooltip(targetEl);
}

function PositionDeviceTooltip(targetEl) {
  if (!deviceTooltip || !targetEl) return;
  const rect = targetEl.getBoundingClientRect();
  const tipRect = deviceTooltip.getBoundingClientRect();
  const margin = 10;

  let left = rect.left;
  if (left + tipRect.width > window.innerWidth - margin) {
    left = window.innerWidth - tipRect.width - margin;
  }
  if (left < margin) left = margin;

  let top = rect.bottom + 8;
  if (top + tipRect.height > window.innerHeight - margin) {
    top = rect.top - tipRect.height - 8;
  }
  if (top < margin) top = margin;

  deviceTooltip.style.left = `${Math.round(left)}px`;
  deviceTooltip.style.top = `${Math.round(top)}px`;
}

function HideDeviceTooltip() {
  if (!deviceTooltip) return;
  deviceTooltip.classList.remove("visible");
  deviceTooltip.setAttribute("aria-hidden", "true");
}

function AttachTooltip(el, info) {
  el.addEventListener("mouseenter", () => ShowDeviceTooltip(el, info));
  el.addEventListener("mouseleave", HideDeviceTooltip);
}

async function LoadSubmissionList() {
  const submissions = await window.api.listSubmissions();
  const rows = document.getElementById("submission-list-rows");
  if (!rows) return;
  rows.innerHTML = "";

  if (submissions.length === 0) {
    const empty = document.createElement("div");
    empty.id = "submission-list-empty";
    empty.textContent = "No submissions yet";
    rows.appendChild(empty);
    return;
  }

  for (const submission of submissions) {
    const row = document.createElement("div");
    row.className = "submission-row";

    const studentCell = document.createElement("div");
    studentCell.className = "student-cell";
    if (Array.isArray(submission.sharedWith) && submission.sharedWith.length > 0) {
      studentCell.classList.add("student-cell-shared");
    }

    const nameSpan = document.createElement("span");
    nameSpan.className = "student-name-text";
    nameSpan.textContent = submission.name;

    const deviceBadge = document.createElement("span");
    deviceBadge.className = "device-pill";
    deviceBadge.innerHTML = `<i class="ti ${GetDeviceIconClass(submission.deviceType)}"></i>${EscapeHtml(submission.deviceType || "PC")}`;

    studentCell.append(nameSpan, deviceBadge);
    AttachTooltip(studentCell, submission);

    const lastUpload = document.createElement("span");
    lastUpload.textContent = FormatUploadTime(submission.lastUpload);

    const count = document.createElement("span");
    count.textContent = submission.count;

    row.append(studentCell, lastUpload, count);
    rows.appendChild(row);
  }
}

async function ResolveSwitch(requestId, approve, reqInfo) {
  const res = await window.api.resolveSwitchRequest({ requestId, approve });
  if (res && res.ok) {
    AlertMsg(
      approve
        ? `Approved name switch: ${reqInfo.fromName} → ${reqInfo.toName}`
        : `Denied name switch request from ${reqInfo.fromName}`,
    );
  }
  LoadSwitchRequests();
  LoadSubmissionList();
}

async function LoadSwitchRequests() {
  const card = document.getElementById("switch-requests-card");
  const listEl = document.getElementById("switch-requests-list");
  const countEl = document.getElementById("switch-requests-count");
  if (!card || !listEl || !countEl) return;

  const allRequests = await window.api.listSwitchRequests();
  const pending = (allRequests || []).filter((r) => r.status === "pending");

  if (pending.length === 0) {
    card.style.display = "none";
    listEl.innerHTML = "";
    return;
  }

  card.style.display = "block";
  countEl.textContent = `${pending.length} pending`;
  listEl.innerHTML = "";

  for (const reqItem of pending) {
    const row = document.createElement("div");
    row.className = "switch-request-row";

    const info = document.createElement("div");
    info.className = "switch-request-info";

    const namesLine = document.createElement("div");
    namesLine.className = "switch-request-names";

    const requesterWrap = document.createElement("div");
    requesterWrap.className = "student-cell";

    const fromNameEl = document.createElement("span");
    fromNameEl.className = "switch-from-name";
    fromNameEl.textContent = reqItem.fromName;

    const devBadge = document.createElement("span");
    devBadge.className = "device-pill";
    devBadge.innerHTML = `<i class="ti ${GetDeviceIconClass(reqItem.deviceType)}"></i>${EscapeHtml(reqItem.deviceType || "PC")}`;

    requesterWrap.append(fromNameEl, devBadge);
    AttachTooltip(requesterWrap, {
      name: reqItem.fromName,
      deviceType: reqItem.deviceType,
      ip: reqItem.ip,
      shortId: reqItem.shortId,
      os: reqItem.os,
      browser: reqItem.browser,
      sharedWith: [],
    });

    const arrow = document.createElement("span");
    arrow.className = "switch-arrow";
    arrow.innerHTML = `<i class="ti ti-arrow-right"></i>`;

    const toNameEl = document.createElement("span");
    toNameEl.className = "switch-to-name";
    toNameEl.textContent = reqItem.toName;

    namesLine.append(requesterWrap, arrow, toNameEl);

    const meta = document.createElement("div");
    meta.className = "switch-request-meta";
    meta.textContent = `${reqItem.fromName} requested to switch to ${reqItem.toName} at ${FormatUploadTime(reqItem.requestedAt)}`;

    info.append(namesLine, meta);

    const actions = document.createElement("div");
    actions.className = "switch-request-actions";

    const approveBtn = document.createElement("button");
    approveBtn.type = "button";
    approveBtn.className = "btn btn-approve btn-sm";
    approveBtn.innerHTML = `<i class="ti ti-check"></i> Approve`;
    approveBtn.addEventListener("click", () =>
      ResolveSwitch(reqItem.id, true, reqItem),
    );

    const denyBtn = document.createElement("button");
    denyBtn.type = "button";
    denyBtn.className = "btn btn-secondary btn-sm";
    denyBtn.innerHTML = `<i class="ti ti-x"></i> Deny`;
    denyBtn.addEventListener("click", () =>
      ResolveSwitch(reqItem.id, false, reqItem),
    );

    actions.append(approveBtn, denyBtn);
    row.append(info, actions);
    listEl.appendChild(row);
  }
}

async function ResolveRetry(requestId, approve, reqInfo) {
  const res = await window.api.resolveRetryRequest({ requestId, approve });
  if (res && res.ok) {
    AlertMsg(
      approve
        ? `Approved retry for ${reqInfo.personName} (deleted "${reqInfo.lastLabel}")`
        : `Denied retry request from ${reqInfo.personName}`,
    );
  }
  LoadRetryRequests();
  LoadSubmissionList();
}

async function LoadRetryRequests() {
  const card = document.getElementById("retry-requests-card");
  const listEl = document.getElementById("retry-requests-list");
  const countEl = document.getElementById("retry-requests-count");
  if (!card || !listEl || !countEl) return;

  const allRequests = await window.api.listRetryRequests();
  const pending = (allRequests || []).filter((r) => r.status === "pending");

  if (pending.length === 0) {
    card.style.display = "none";
    listEl.innerHTML = "";
    return;
  }

  card.style.display = "block";
  countEl.textContent = `${pending.length} pending`;
  listEl.innerHTML = "";

  for (const reqItem of pending) {
    const row = document.createElement("div");
    row.className = "switch-request-row";

    const info = document.createElement("div");
    info.className = "switch-request-info";

    const topLine = document.createElement("div");
    topLine.className = "switch-request-names";

    const requesterWrap = document.createElement("div");
    requesterWrap.className = "student-cell";

    const nameEl = document.createElement("span");
    nameEl.className = "switch-from-name";
    nameEl.textContent = reqItem.personName;

    const devBadge = document.createElement("span");
    devBadge.className = "device-pill";
    devBadge.innerHTML = `<i class="ti ${GetDeviceIconClass(reqItem.deviceType)}"></i>${EscapeHtml(reqItem.deviceType || "PC")}`;

    requesterWrap.append(nameEl, devBadge);
    AttachTooltip(requesterWrap, {
      name: reqItem.personName,
      deviceType: reqItem.deviceType,
      ip: reqItem.ip,
      shortId: reqItem.shortId,
      os: reqItem.os,
      browser: reqItem.browser,
      sharedWith: [],
    });

    const labelPill = document.createElement("span");
    labelPill.className = "retry-label-pill";
    labelPill.innerHTML = `<i class="ti ti-trash"></i> ${EscapeHtml(reqItem.lastLabel || "Last submission")}`;

    topLine.append(requesterWrap, labelPill);

    const meta = document.createElement("div");
    meta.className = "switch-request-meta";
    meta.textContent = `${reqItem.personName} requested to delete their last submission (${FormatUploadTime(reqItem.lastSubmittedAt)}) and retry`;

    info.append(topLine, meta);

    const actions = document.createElement("div");
    actions.className = "switch-request-actions";

    const approveBtn = document.createElement("button");
    approveBtn.type = "button";
    approveBtn.className = "btn btn-approve btn-sm";
    approveBtn.innerHTML = `<i class="ti ti-check"></i> Approve &amp; Delete`;
    approveBtn.addEventListener("click", () =>
      ResolveRetry(reqItem.id, true, reqItem),
    );

    const denyBtn = document.createElement("button");
    denyBtn.type = "button";
    denyBtn.className = "btn btn-secondary btn-sm";
    denyBtn.innerHTML = `<i class="ti ti-x"></i> Deny`;
    denyBtn.addEventListener("click", () =>
      ResolveRetry(reqItem.id, false, reqItem),
    );

    actions.append(approveBtn, denyBtn);
    row.append(info, actions);
    listEl.appendChild(row);
  }
}

const SEB_CATEGORY_LABELS = {
  cursor: "Cursor",
  prohibited_app: "Blocked App",
  display: "Display",
  remote_session: "Remote Session",
  vm: "Virtual Machine",
  ease_of_access: "Accessibility",
  version: "Version",
  service: "SEB Service",
  network: "Network",
  password: "Password",
  unknown: "Unexpected Error",
  healthy: "No Error",
};

let lastSebLogsSignature = null;
let activeSebModalReport = null;
let activeSebModalFileIdx = 0;

function RenderSebModalFile() {
  const preEl = document.getElementById("seb-log-raw-pre");
  const tabsEl = document.getElementById("seb-log-file-tabs");
  if (!preEl || !tabsEl || !activeSebModalReport) return;

  const files = Array.isArray(activeSebModalReport.rawLogs)
    ? activeSebModalReport.rawLogs
    : [];
  if (files.length === 0) {
    tabsEl.innerHTML = "";
    preEl.textContent = "No raw log text stored.";
    return;
  }

  if (activeSebModalFileIdx >= files.length) {
    activeSebModalFileIdx = 0;
  }

  tabsEl.innerHTML = "";
  files.forEach((f, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `seb-log-file-tab${idx === activeSebModalFileIdx ? " active" : ""}`;
    btn.textContent = f.fileName || `Log ${idx + 1}`;
    btn.addEventListener("click", () => {
      activeSebModalFileIdx = idx;
      RenderSebModalFile();
    });
    tabsEl.appendChild(btn);
  });

  preEl.textContent = files[activeSebModalFileIdx]?.content || "";
}

function OpenSebLogModal(report) {
  if (!report) return;
  activeSebModalReport = report;
  activeSebModalFileIdx = 0;

  const titleEl = document.getElementById("seb-log-modal-title");
  const subEl = document.getElementById("seb-log-modal-subtitle");
  const summaryEl = document.getElementById("seb-modal-diag-summary");
  const offendingEl = document.getElementById("seb-modal-offending");
  const expEl = document.getElementById("seb-modal-diag-exp");
  const stepsEl = document.getElementById("seb-modal-diag-steps");
  const metaEl = document.getElementById("seb-log-meta-strip");

  const diag = report.diagnosis || {};
  const meta = diag.metadata || {};

  if (titleEl) {
    titleEl.textContent = `SEB Crash Report — ${report.studentName || "Unknown"}`;
  }
  if (subEl) {
    const parts = [
      report.computerName && report.computerName !== report.studentName
        ? `PC: ${report.computerName}`
        : null,
      report.ip ? `IP: ${report.ip}` : null,
      report.submittedAt ? `Sent at ${FormatUploadTime(report.submittedAt)}` : null,
    ].filter(Boolean);
    subEl.textContent = parts.join(" • ");
  }

  if (summaryEl) {
    const catLabel = SEB_CATEGORY_LABELS[diag.category] || "SEB Error";
    summaryEl.innerHTML = `<span class="badge ${diag.severity === "error" ? "badge-danger" : diag.severity === "warning" ? "badge-warn" : "badge-neutral"}">${EscapeHtml(catLabel)}</span><span>${EscapeHtml(diag.summary || "SEB Error")}</span>`;
  }

  if (offendingEl) {
    offendingEl.innerHTML = "";
    const offending = Array.isArray(diag.offendingItems) ? diag.offendingItems : [];
    if (offending.length > 0) {
      offendingEl.style.display = "flex";
      for (const item of offending) {
        const pill = document.createElement("span");
        pill.className = "seb-offending-pill";
        pill.textContent = item;
        offendingEl.appendChild(pill);
      }
    } else {
      offendingEl.style.display = "none";
    }
  }

  if (expEl) {
    expEl.textContent = diag.explanation || "";
  }

  if (stepsEl) {
    stepsEl.innerHTML = "";
    for (const step of Array.isArray(diag.steps) ? diag.steps : []) {
      const li = document.createElement("li");
      li.textContent = step;
      stepsEl.appendChild(li);
    }
  }

  if (metaEl) {
    metaEl.innerHTML = "";
    const pills = [
      meta.sebVersion ? `SEB ${meta.sebVersion}` : null,
      meta.os || null,
      meta.configFile ? `Config: ${meta.configFile}` : null,
    ].filter(Boolean);
    if (pills.length > 0) {
      metaEl.style.display = "flex";
      for (const p of pills) {
        const span = document.createElement("span");
        span.className = "device-pill";
        span.textContent = p;
        metaEl.appendChild(span);
      }
    } else {
      metaEl.style.display = "none";
    }
  }

  RenderSebModalFile();
  OpenOverlayDiv("seb-log-modal");
}

function CloseSebLogModal() {
  activeSebModalReport = null;
  CloseOverlay("seb-log-modal");
}

async function CopyRawSebLog() {
  if (!activeSebModalReport) return;
  const files = Array.isArray(activeSebModalReport.rawLogs)
    ? activeSebModalReport.rawLogs
    : [];
  const text = files[activeSebModalFileIdx]?.content || "";
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    AlertMsg("Copied raw SEB log to clipboard");
  } catch {
    AlertMsg("Could not copy raw log");
  }
}

async function DismissSebLog(reportId, studentName) {
  const res = await window.api.dismissSebLog({ reportId });
  if (res && res.ok) {
    AlertMsg(`Dismissed SEB report from ${studentName || "student"}`);
  }
  LoadSebLogs(true);
}

async function LoadSebLogs(force = false) {
  const card = document.getElementById("seb-logs-card");
  const listEl = document.getElementById("seb-logs-list");
  const countEl = document.getElementById("seb-logs-count");
  if (!card || !listEl || !countEl || !window.api.listSebLogs) return;

  const reports = (await window.api.listSebLogs()) || [];
  const signature = reports.map((r) => r.id).join(",");
  if (!force && signature === lastSebLogsSignature) {
    return;
  }
  lastSebLogsSignature = signature;

  if (reports.length === 0) {
    card.style.display = "none";
    listEl.innerHTML = "";
    return;
  }

  card.style.display = "block";
  countEl.textContent = `${reports.length} ${reports.length === 1 ? "report" : "reports"}`;
  listEl.innerHTML = "";

  for (const report of reports) {
    const diag = report.diagnosis || {};
    const row = document.createElement("div");
    row.className = "seb-log-row";

    const info = document.createElement("div");
    info.className = "switch-request-info";

    const topLine = document.createElement("div");
    topLine.className = "switch-request-names";

    const studentWrap = document.createElement("div");
    studentWrap.className = "student-cell";

    const nameEl = document.createElement("span");
    nameEl.className = "switch-from-name";
    nameEl.textContent = report.studentName || "Unknown Student";

    const devBadge = document.createElement("span");
    devBadge.className = "device-pill";
    devBadge.innerHTML = `<i class="ti ${GetDeviceIconClass(report.deviceType)}"></i>${EscapeHtml(report.deviceType || "PC")}`;

    studentWrap.append(nameEl, devBadge);
    AttachTooltip(studentWrap, {
      name: report.studentName || "Unknown Student",
      deviceType: report.deviceType,
      ip: report.ip,
      shortId: report.shortId,
      os: report.sebOs || report.os,
      browser: report.browser,
      sharedWith: [],
    });

    topLine.appendChild(studentWrap);

    if (
      report.computerName &&
      report.computerName.toLowerCase() !==
        String(report.studentName || "").toLowerCase()
    ) {
      const pcTag = document.createElement("span");
      pcTag.className = "device-pill";
      pcTag.textContent = report.computerName;
      topLine.appendChild(pcTag);
    }

    const catBadge = document.createElement("span");
    const catLabel = SEB_CATEGORY_LABELS[diag.category] || "Error";
    catBadge.className = `badge ${diag.severity === "error" ? "badge-danger" : diag.severity === "warning" ? "badge-warn" : "badge-neutral"}`;
    catBadge.textContent = catLabel;
    topLine.appendChild(catBadge);

    const offending = Array.isArray(diag.offendingItems)
      ? diag.offendingItems.slice(0, 3)
      : [];
    for (const item of offending) {
      const pill = document.createElement("span");
      pill.className = "seb-offending-pill";
      pill.textContent = item;
      topLine.appendChild(pill);
    }

    const diagLine = document.createElement("div");
    diagLine.className = "seb-log-diagnosis";
    diagLine.textContent = diag.summary || "SEB startup error reported";

    const metaLine = document.createElement("div");
    metaLine.className = "switch-request-meta";
    const metaParts = [
      report.sebVersion ? `SEB ${report.sebVersion}` : null,
      Array.isArray(report.fileNames) ? report.fileNames.join(", ") : null,
      FormatUploadTime(report.submittedAt),
    ].filter(Boolean);
    metaLine.textContent = metaParts.join(" • ");

    info.append(topLine, diagLine, metaLine);

    const actions = document.createElement("div");
    actions.className = "switch-request-actions";

    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.className = "btn btn-secondary btn-sm";
    viewBtn.innerHTML = `<i class="ti ti-file-text"></i> View log`;
    viewBtn.addEventListener("click", () => OpenSebLogModal(report));

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "btn btn-secondary btn-sm";
    dismissBtn.innerHTML = `<i class="ti ti-x"></i> Dismiss`;
    dismissBtn.addEventListener("click", () =>
      DismissSebLog(report.id, report.studentName),
    );

    actions.append(viewBtn, dismissBtn);
    row.append(info, actions);
    listEl.appendChild(row);
  }
}
