let serverUrl = null;
let serverPort = 3000;
let registryNames = [];
let registryFileName = "";
let registrySavedSheet = null;
let registryDraft = null;

function ColumnIndexToLetter(index) {
  let n = index;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

function ExtractNamesFromDraft(draft) {
  if (!draft || !Array.isArray(draft.rows)) return [];
  const startIdx = Math.max(0, (Number(draft.startRow) || 1) - 1);
  const colIdx = Math.max(0, Number(draft.selectedCol) || 0);
  const seen = new Set();
  const names = [];

  for (let r = startIdx; r < draft.rows.length; r++) {
    const row = draft.rows[r];
    if (!Array.isArray(row)) continue;
    const cleaned = String(row[colIdx] || "")
      .trim()
      .replace(/\s+/g, " ");
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(cleaned);
    }
  }
  return names;
}

function StepMaxSubmissions(delta) {
  const input = document.getElementById("max-submissions-input");
  if (!input) return;
  const current = parseInt(input.value, 10) || 1;
  const next = Math.min(99, Math.max(1, current + delta));
  input.value = String(next);
  input.dispatchEvent(new Event("change"));
}

function UpdateAccessControlUI() {
  const restrictToggle = document.getElementById("restrict-registry-toggle");
  const lockToggle = document.getElementById("lock-browser-toggle");
  const limitToggle = document.getElementById("limit-submissions-toggle");
  const uploadRow = document.getElementById("registry-upload-row");
  const limitRow = document.getElementById("submission-limit-row");
  const badge = document.getElementById("access-control-badge");

  const restrictOn = Boolean(restrictToggle?.checked);
  const lockOn = Boolean(lockToggle?.checked);
  const limitOn = Boolean(limitToggle?.checked);

  if (uploadRow) {
    uploadRow.style.display = restrictOn ? "flex" : "none";
  }
  if (limitRow) {
    limitRow.style.display = limitOn ? "flex" : "none";
  }

  if (badge) {
    if (restrictOn || lockOn || limitOn) {
      badge.textContent = "Active";
      badge.className = "badge badge-success";
    } else {
      badge.textContent = "Off";
      badge.className = "badge badge-neutral";
    }
  }
}

function OpenRegistryModal() {
  const uploadStage = document.getElementById("registry-upload-stage");
  const previewStage = document.getElementById("registry-preview-stage");
  const applyBtn = document.getElementById("registry-apply-btn");

  if (registrySavedSheet) {
    registryDraft = { ...registrySavedSheet };
    if (uploadStage) uploadStage.style.display = "none";
    if (previewStage) previewStage.style.display = "flex";
    RenderRegistryPreview();
  } else {
    registryDraft = null;
    if (uploadStage) uploadStage.style.display = "flex";
    if (previewStage) previewStage.style.display = "none";
    if (applyBtn) {
      applyBtn.textContent = "Use 0 Names";
      applyBtn.disabled = true;
    }
  }

  OpenOverlayDiv("registry-modal");
}

function CloseRegistryModal() {
  registryDraft = null;
  CloseOverlay("registry-modal");
}

async function PickRegistryFile() {
  const res = await window.api.chooseRegistryFile();
  if (!res) return;
  if (!res.ok) {
    CloseRegistryModal();
    Confirm(res.error || "Could not read the selected registry sheet.");
    return;
  }

  if (!res.rows || res.rows.length === 0) {
    AlertMsg("The selected file is empty.");
    return;
  }

  registryDraft = {
    fileName: res.fileName || "Registry",
    sheetName: res.sheetName || "",
    rows: res.rows,
    colCount: res.colCount || 1,
    rowCount: res.rowCount || res.rows.length,
    selectedCol: res.defaultColIndex ?? 0,
    startRow: res.defaultStartRow ?? 2,
  };

  const uploadStage = document.getElementById("registry-upload-stage");
  const previewStage = document.getElementById("registry-preview-stage");
  if (uploadStage) uploadStage.style.display = "none";
  if (previewStage) previewStage.style.display = "flex";

  RenderRegistryPreview();
}

function StepRegistryStartRow(delta) {
  if (!registryDraft) return;
  const maxRow = Math.max(1, registryDraft.rowCount);
  const next = Math.min(maxRow, Math.max(1, (Number(registryDraft.startRow) || 2) + delta));
  registryDraft.startRow = next;
  RenderRegistryPreview();
}

function RenderRegistryPreview() {
  if (!registryDraft) return;

  const filenameEl = document.getElementById("registry-preview-filename");
  const countBadge = document.getElementById("registry-preview-count");
  const colSelect = document.getElementById("registry-col-select");
  const startRowInput = document.getElementById("registry-start-row");
  const tableEl = document.getElementById("registry-preview-table");
  const footnoteEl = document.getElementById("registry-preview-footnote");
  const applyBtn = document.getElementById("registry-apply-btn");

  const extracted = ExtractNamesFromDraft(registryDraft);
  const nameCount = extracted.length;

  if (filenameEl) filenameEl.textContent = registryDraft.fileName;
  if (countBadge) {
    countBadge.textContent = `${nameCount} ${nameCount === 1 ? "name" : "names"}`;
    countBadge.className = nameCount > 0 ? "badge badge-success" : "badge badge-warn";
  }

  if (startRowInput) {
    startRowInput.max = String(Math.max(1, registryDraft.rowCount));
    startRowInput.value = String(registryDraft.startRow);
  }

  if (colSelect) {
    colSelect.innerHTML = "";
    const firstRow = registryDraft.rows[0] || [];
    for (let c = 0; c < registryDraft.colCount; c++) {
      const opt = document.createElement("option");
      const letter = ColumnIndexToLetter(c);
      const sample = firstRow[c] ? ` — ${firstRow[c]}` : "";
      opt.value = String(c);
      opt.textContent = `Column ${letter}${sample}`;
      if (c === registryDraft.selectedCol) opt.selected = true;
      colSelect.appendChild(opt);
    }
  }

  if (tableEl) {
    tableEl.innerHTML = "";
    const thead = document.createElement("thead");
    const headerTr = document.createElement("tr");

    const cornerTh = document.createElement("th");
    cornerTh.className = "sheet-row-num";
    cornerTh.textContent = "#";
    headerTr.appendChild(cornerTh);

    for (let c = 0; c < registryDraft.colCount; c++) {
      const th = document.createElement("th");
      const letter = ColumnIndexToLetter(c);
      th.className = "col-clickable";
      if (c === registryDraft.selectedCol) {
        th.classList.add("col-selected");
        th.innerHTML = `${letter}<span class="col-active-tag">Using</span>`;
      } else {
        th.textContent = letter;
      }
      th.addEventListener("click", () => {
        registryDraft.selectedCol = c;
        RenderRegistryPreview();
      });
      headerTr.appendChild(th);
    }
    thead.appendChild(headerTr);
    tableEl.appendChild(thead);

    const tbody = document.createElement("tbody");
    const previewLimit = 50;
    const rowsToShow = Math.min(registryDraft.rows.length, previewLimit);

    for (let r = 0; r < rowsToShow; r++) {
      const tr = document.createElement("tr");
      const oneBasedRow = r + 1;
      const isSkipped = oneBasedRow < registryDraft.startRow;
      if (isSkipped) tr.classList.add("row-skipped");

      const numTd = document.createElement("td");
      numTd.className = "sheet-row-num";
      numTd.textContent = String(oneBasedRow);
      tr.appendChild(numTd);

      const rowArr = registryDraft.rows[r] || [];
      for (let c = 0; c < registryDraft.colCount; c++) {
        const td = document.createElement("td");
        td.textContent = rowArr[c] || "";
        if (!isSkipped && c === registryDraft.selectedCol) {
          td.classList.add("cell-active-col");
        }
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    }
    tableEl.appendChild(tbody);

    if (footnoteEl) {
      const colLetter = ColumnIndexToLetter(registryDraft.selectedCol);
      const extra =
        registryDraft.rows.length > previewLimit
          ? ` Showing first ${previewLimit} of ${registryDraft.rows.length} rows.`
          : "";
      footnoteEl.textContent = `Click any column header to change the active column. Reading Column ${colLetter} starting from Row ${registryDraft.startRow}.${extra}`;
    }
  }

  if (applyBtn) {
    applyBtn.textContent = `Use ${nameCount} ${nameCount === 1 ? "Name" : "Names"}`;
    applyBtn.disabled = nameCount === 0;
  }
}

function ApplyRegistrySelection() {
  if (!registryDraft) return;
  const extracted = ExtractNamesFromDraft(registryDraft);
  if (extracted.length === 0) {
    AlertMsg("No names found in the selected column and start row.");
    return;
  }

  registryNames = extracted;
  registryFileName = registryDraft.fileName;
  registrySavedSheet = { ...registryDraft };

  const fileDisplay = document.getElementById("registry-file-display");
  const countBadge = document.getElementById("registry-count-badge");
  const clearBtn = document.getElementById("registry-clear-btn");
  const uploadBtn = document.getElementById("registry-upload-btn");

  const colLetter = ColumnIndexToLetter(registrySavedSheet.selectedCol);
  if (fileDisplay) {
    fileDisplay.textContent = `${registryFileName} (Col ${colLetter}, Row ${registrySavedSheet.startRow}+)`;
  }
  if (countBadge) {
    countBadge.textContent = `${registryNames.length} ${registryNames.length === 1 ? "name" : "names"}`;
    countBadge.style.display = "inline-flex";
  }
  if (clearBtn) {
    clearBtn.style.display = "inline-flex";
  }
  if (uploadBtn) {
    uploadBtn.innerHTML = `<i class="ti ti-adjustments"></i> Edit sheet`;
  }

  CloseRegistryModal();
  AlertMsg(`Loaded ${registryNames.length} allowed names from ${registryFileName}`);
}

function ClearRegistryFile() {
  registryNames = [];
  registryFileName = "";
  registrySavedSheet = null;
  registryDraft = null;
  const fileDisplay = document.getElementById("registry-file-display");
  const countBadge = document.getElementById("registry-count-badge");
  const clearBtn = document.getElementById("registry-clear-btn");
  const uploadBtn = document.getElementById("registry-upload-btn");
  if (fileDisplay) fileDisplay.textContent = "No registry sheet selected";
  if (countBadge) countBadge.style.display = "none";
  if (clearBtn) clearBtn.style.display = "none";
  if (uploadBtn) {
    uploadBtn.innerHTML = `<i class="ti ti-file-spreadsheet"></i> Upload sheet`;
  }
}

async function Init() {
  const { ip, port } = await window.api.getServerInfo();
  serverPort = port || 3000;
  serverUrl = `http://${ip}:${serverPort}`;
  const sidebarUrl = document.getElementById("sidebar-server-url");
  if (sidebarUrl) {
    sidebarUrl.textContent = `${ip}:${port}`;
  }

  const restrictToggle = document.getElementById("restrict-registry-toggle");
  const lockToggle = document.getElementById("lock-browser-toggle");
  const limitToggle = document.getElementById("limit-submissions-toggle");
  restrictToggle?.addEventListener("change", UpdateAccessControlUI);
  lockToggle?.addEventListener("change", UpdateAccessControlUI);
  limitToggle?.addEventListener("change", UpdateAccessControlUI);

  const colSelect = document.getElementById("registry-col-select");
  colSelect?.addEventListener("change", (e) => {
    if (!registryDraft) return;
    registryDraft.selectedCol = Number(e.target.value) || 0;
    RenderRegistryPreview();
  });

  const startRowInput = document.getElementById("registry-start-row");
  startRowInput?.addEventListener("input", (e) => {
    if (!registryDraft) return;
    const val = parseInt(e.target.value, 10);
    if (!Number.isNaN(val) && val >= 1) {
      registryDraft.startRow = Math.min(registryDraft.rowCount, val);
      RenderRegistryPreview();
    }
  });

  UpdateAccessControlUI();
}
Init();

function SetActiveDashboardView(isLive) {
  const navSetup = document.getElementById("nav-setup");
  const navLive = document.getElementById("nav-live");
  const navLiveDot = document.getElementById("nav-live-dot");
  const breadcrumb = document.getElementById("topbar-breadcrumb");
  const liveTitle = document.getElementById("live-session-title");

  if (navSetup) navSetup.classList.toggle("active", !isLive);
  if (navLive) navLive.classList.toggle("active", isLive);
  if (navLiveDot) navLiveDot.classList.toggle("visible", isLive);
  if (breadcrumb) {
    breadcrumb.textContent = isLive ? "Live Session" : "Session Setup";
  }
  if (liveTitle && isLive && settings.sessionName.value) {
    liveTitle.textContent = settings.sessionName.value;
  }
}

async function SaveSettings() {
  const rawTime = settings.sessionTime.value;
  let endTime = NaN;
  if (rawTime) {
    if (rawTime.includes("T")) {
      endTime = new Date(rawTime).getTime();
    } else {
      const [h, m] = rawTime.split(":");
      const end = new Date();
      end.setHours(Number(h), Number(m), 0, 0);
      endTime = end.getTime();
    }
  }

  const codeFile = settings.templateCode.files[0];
  const refrenceFiles = Array.from(settings.refrenceImg.files || []);
  let referenceImages = [];

  if (codeFile) {
    const code = await codeFile.text();

    const response = await fetch(
      `http://localhost:${serverPort}/upload-template`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code }),
      },
    );
  }

  if (refrenceFiles.length > 0) {
    const fd = new FormData();
    for (const file of refrenceFiles) {
      fd.append("assets", file);
    }
    const { urls } = await fetch(
      `http://localhost:${serverPort}/upload-assets`,
      {
        method: "POST",
        body: fd,
      },
    ).then((r) => r.json());
    referenceImages = urls || [];
  }

  const restrictToRegistry = Boolean(
    document.getElementById("restrict-registry-toggle")?.checked,
  );
  const lockOneNamePerBrowser = Boolean(
    document.getElementById("lock-browser-toggle")?.checked,
  );
  const limitSubmissions = Boolean(
    document.getElementById("limit-submissions-toggle")?.checked,
  );
  const maxSubmissionsInput = document.getElementById("max-submissions-input");
  const maxSubmissions = limitSubmissions
    ? Math.max(1, parseInt(maxSubmissionsInput?.value, 10) || 1)
    : 0;

  if (restrictToRegistry && registryNames.length === 0) {
    Confirm(
      "Please upload an Excel, CSV, or TXT registry sheet with allowed names, or disable registry restriction.",
    );
    return "HANDLED_ERROR";
  }

  const data = {
    sessionName: settings.sessionName.value,
    endTime: endTime,
    autocompleteHtml: settings.htmlCheckbox.checked,
    autocompleteCss: settings.cssCheckbox.checked,
    autocompleteJs: settings.jsCheckbox.checked,
    submissionsFolder: submissionsFolder,
    hasRefrence: referenceImages.length > 0,
    referenceImages: referenceImages,
    restrictToRegistry,
    allowedNames: restrictToRegistry ? registryNames : [],
    lockOneNamePerBrowser,
    limitSubmissions,
    maxSubmissions,
  };

  if (!data.submissionsFolder) {
    return false;
  }
  if (!data.sessionName) {
    return false;
  }
  if (!data.endTime) {
    return false;
  }

  await window.api.saveSettings(data);
  return true;
}

let sessionStartNetwork = null;
let networkWatchInterval = null;

function UpdateLiveNetworkDisplay(net) {
  if (!net) return;
  serverUrl = `http://${net.ip}:${net.port}`;
  const sidebarUrl = document.getElementById("sidebar-server-url");
  if (sidebarUrl) {
    sidebarUrl.textContent = `${net.ip}:${net.port}`;
  }
  const sessionLinkEl = document.getElementById("session-link");
  if (sessionLinkEl) {
    sessionLinkEl.textContent = `http://${net.ip}:${net.port}/editor.html`;
  }
  const liveSebLinkEl = document.getElementById("live-seb-link");
  if (liveSebLinkEl) {
    liveSebLinkEl.textContent = `http://${net.ip}:${net.port}/seb`;
  }
  const sebHelpLinkEl = document.getElementById("seb-help-link");
  if (sebHelpLinkEl) {
    sebHelpLinkEl.textContent = `http://${net.ip}:${net.port}/seb-help`;
  }
  const netNameEl = document.getElementById("live-network-name");
  if (netNameEl) {
    netNameEl.textContent = net.networkName || "Local Network";
  }
  const netInlineEl = document.getElementById("live-network-inline");
  if (netInlineEl) {
    netInlineEl.textContent = net.networkName || "Local Network";
  }
}

function HideNetworkChangedBanner() {
  const banner = document.getElementById("network-changed-banner");
  if (banner) banner.style.display = "none";
}

async function CheckNetworkStatus() {
  if (!sessionStartNetwork) return;
  try {
    const current = await window.api.getNetworkStatus();
    if (!current) return;

    const ipChanged = current.ip !== sessionStartNetwork.ip;
    const nameChanged =
      current.networkName &&
      sessionStartNetwork.networkName &&
      current.networkName !== sessionStartNetwork.networkName;

    const banner = document.getElementById("network-changed-banner");
    const details = document.getElementById("network-changed-details");

    if (ipChanged || nameChanged) {
      if (details) {
        details.textContent = `Started on "${sessionStartNetwork.networkName}" (${sessionStartNetwork.ip}), now on "${current.networkName}" (${current.ip}). Students on the previous network can no longer reach this session — restart to use the new network.`;
      }
      if (banner) banner.style.display = "flex";
    } else {
      HideNetworkChangedBanner();
    }
  } catch {
    // ignore transient poll error
  }
}

function StartNetworkMonitor() {
  StopNetworkMonitor();
  networkWatchInterval = setInterval(CheckNetworkStatus, 4000);
}

function StopNetworkMonitor() {
  if (networkWatchInterval) {
    clearInterval(networkWatchInterval);
    networkWatchInterval = null;
  }
  HideNetworkChangedBanner();
}

async function RestartSessionOnNewNetwork() {
  const net = await window.api.getNetworkStatus();
  await window.api.endSession();
  await window.api.startSession();

  sessionStartNetwork = net;
  UpdateLiveNetworkDisplay(net);
  HideNetworkChangedBanner();

  if (typeof sebLinkField !== "undefined" && sebLinkField) {
    sebLinkField.style.display = "none";
  }
  StartLiveMonitoring();
  StartNetworkMonitor();
  AlertMsg(`Session restarted on ${net.networkName} (${net.ip})`);
}

async function StartSession() {
  const ok = await SaveSettings();
  if (ok === "HANDLED_ERROR") {
    return;
  }
  if (!ok) {
    Confirm("You haven't filled out all required fields!");
  } else {
    const net = await window.api.getNetworkStatus();
    window.api.startSession();
    sessionStartNetwork = net;
    UpdateLiveNetworkDisplay(net);
    HideNetworkChangedBanner();
    sessionMenu.style.display = "flex";
    editorSettings.style.display = "none";
    SetActiveDashboardView(true);
    StartLiveMonitoring();
    StartNetworkMonitor();
  }
}

async function EndSession() {
  StopLiveMonitoring();
  StopNetworkMonitor();
  sessionStartNetwork = null;
  sessionMenu.style.display = "none";
  editorSettings.style.display = "flex";
  SetActiveDashboardView(false);
  window.api.endSession();
  document.getElementById("submission-list-rows").innerHTML = "";
  const switchCard = document.getElementById("switch-requests-card");
  if (switchCard) switchCard.style.display = "none";
  const retryCard = document.getElementById("retry-requests-card");
  if (retryCard) retryCard.style.display = "none";
  const sebLogsCard = document.getElementById("seb-logs-card");
  if (sebLogsCard) sebLogsCard.style.display = "none";
  const sebLogsList = document.getElementById("seb-logs-list");
  if (sebLogsList) sebLogsList.innerHTML = "";
  sebLinkField.style.display = "none";
  const resetBtn = document.getElementById("reset-exam-btn");
  if (resetBtn) {
    resetBtn.disabled = false;
    resetBtn.title = "Clear fields for a new exam";
  }
}
