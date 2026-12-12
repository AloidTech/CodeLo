let latestUpdateState = {
  status: "idle",
  currentVersion: "",
  availableVersion: null,
  percent: 0,
  transferred: 0,
  total: 0,
  bytesPerSecond: 0,
  message: "Updates only run when you check manually.",
  error: null,
  isPackaged: true,
};

function FormatUpdateBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num <= 0) return "0 MB";
  const mb = num / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = num / 1024;
  return `${Math.max(1, Math.round(kb))} KB`;
}

function RenderUpdateState(state) {
  if (!state) return;
  latestUpdateState = { ...latestUpdateState, ...state };

  const status = latestUpdateState.status || "idle";
  const currentVer = latestUpdateState.currentVersion || "1.1.2";
  const availVer = latestUpdateState.availableVersion;

  const pillEl = document.getElementById("nav-update-pill");
  if (pillEl) {
    pillEl.className = "nav-update-pill";
    if (status === "available") {
      pillEl.textContent = "Update";
      pillEl.classList.add("has-update");
    } else if (status === "downloading") {
      pillEl.textContent = `${Math.max(0, Math.min(100, Math.round(latestUpdateState.percent || 0)))}%`;
      pillEl.classList.add("has-update");
    } else if (status === "downloaded") {
      pillEl.textContent = "Ready";
      pillEl.classList.add("is-ready");
    } else if (status === "checking") {
      pillEl.textContent = "...";
    } else {
      pillEl.textContent = `v${currentVer}`;
    }
  }

  const subEl = document.getElementById("update-version-subtitle");
  if (subEl) {
    subEl.textContent = `Current version: v${currentVer}`;
  }

  const boxEl = document.getElementById("update-status-box");
  const iconEl = document.getElementById("update-status-icon");
  const titleEl = document.getElementById("update-status-title");
  const detailEl = document.getElementById("update-status-detail");
  const progressWrap = document.getElementById("update-progress-wrap");
  const progressFill = document.getElementById("update-progress-fill");
  const progressMeta = document.getElementById("update-progress-meta");
  const actionBtn = document.getElementById("update-action-btn");
  const closeBtn = document.getElementById("update-close-btn");

  const variantMap = {
    idle: {
      cls: "is-idle",
      icon: "ti-shield-check",
      title: "Automatic checks are off",
      detail:
        latestUpdateState.message ||
        "Click Check for Updates below whenever you want to look for a new release.",
    },
    checking: {
      cls: "is-checking",
      icon: "ti-loader-2 update-spin",
      title: "Checking GitHub for updates...",
      detail: "Looking up the latest CodeLo release on AloidTech/CodeLo.",
    },
    available: {
      cls: "is-available",
      icon: "ti-download",
      title: availVer ? `CodeLo v${availVer} is available` : "Update available",
      detail:
        "Click Download below when you are ready (~110 MB). Nothing restarts until you confirm.",
    },
    "up-to-date": {
      cls: "is-up-to-date",
      icon: "ti-circle-check",
      title: `You're up to date (v${currentVer})`,
      detail: "No newer release was found on GitHub.",
    },
    downloading: {
      cls: "is-downloading",
      icon: "ti-cloud-download",
      title: availVer
        ? `Downloading CodeLo v${availVer}...`
        : "Downloading update...",
      detail: "You can keep setting up your session while this downloads.",
    },
    downloaded: {
      cls: "is-downloaded",
      icon: "ti-circle-check",
      title: availVer
        ? `CodeLo v${availVer} is ready to install`
        : "Update ready to install",
      detail:
        "Restart now to apply the update, or close this dialog to install automatically when you exit. Avoid restarting during an active exam session.",
    },
    error: {
      cls: "is-error",
      icon: "ti-alert-circle",
      title: latestUpdateState.message || "Update check failed",
      detail:
        latestUpdateState.error ||
        "Check your internet connection or click Open log for details.",
    },
  };

  const view = variantMap[status] || variantMap.idle;
  if (boxEl) {
    boxEl.className = `update-status-box ${view.cls}`;
  }
  if (iconEl) {
    iconEl.innerHTML = `<i class="ti ${view.icon}"></i>`;
  }
  if (titleEl) {
    titleEl.textContent = view.title;
  }
  if (detailEl) {
    detailEl.textContent = view.detail;
  }

  if (progressWrap) {
    const showProgress = status === "downloading";
    progressWrap.style.display = showProgress ? "flex" : "none";
    if (showProgress) {
      const pct = Math.max(
        0,
        Math.min(100, Math.round(latestUpdateState.percent || 0)),
      );
      if (progressFill) progressFill.style.width = `${pct}%`;
      if (progressMeta) {
        const transferred = FormatUpdateBytes(latestUpdateState.transferred);
        const total = FormatUpdateBytes(latestUpdateState.total);
        const speed = latestUpdateState.bytesPerSecond
          ? ` • ${FormatUpdateBytes(latestUpdateState.bytesPerSecond)}/s`
          : "";
        progressMeta.textContent =
          latestUpdateState.total > 0
            ? `${pct}% (${transferred} / ${total}${speed})`
            : `${pct}%`;
      }
    }
  }

  if (closeBtn) {
    closeBtn.textContent = status === "downloaded" ? "Later" : "Close";
  }

  if (actionBtn) {
    actionBtn.disabled = false;
    actionBtn.className = "btn btn-primary";
    if (status === "checking") {
      actionBtn.disabled = true;
      actionBtn.innerHTML = '<i class="ti ti-loader-2 update-spin"></i> Checking...';
    } else if (status === "downloading") {
      actionBtn.disabled = true;
      actionBtn.innerHTML = '<i class="ti ti-cloud-download"></i> Downloading...';
    } else if (status === "available") {
      actionBtn.innerHTML = `<i class="ti ti-download"></i> Download ${availVer ? `v${availVer}` : "Update"}`;
    } else if (status === "downloaded") {
      actionBtn.innerHTML = '<i class="ti ti-refresh"></i> Restart & Install Now';
    } else if (status === "error" || status === "up-to-date") {
      actionBtn.innerHTML = '<i class="ti ti-refresh"></i> Check Again';
    } else {
      actionBtn.innerHTML = '<i class="ti ti-refresh"></i> Check for Updates';
    }
  }

  if (status === "downloaded") {
    OpenOverlayDiv("update-modal");
  }
}

async function OpenUpdateModal() {
  OpenOverlayDiv("update-modal");
  if (window.api?.getUpdateState) {
    try {
      const state = await window.api.getUpdateState();
      RenderUpdateState(state);
    } catch {}
  }
}

function CloseUpdateModal() {
  CloseOverlay("update-modal");
}

async function HandleUpdateAction() {
  const status = latestUpdateState.status || "idle";
  if (!window.api) return;
  if (status === "available") {
    await window.api.downloadUpdate();
  } else if (status === "downloaded") {
    await window.api.installUpdate();
  } else if (status !== "checking" && status !== "downloading") {
    await window.api.checkForUpdates();
  }
}

async function OpenUpdaterLog() {
  if (window.api?.openUpdaterLog) {
    await window.api.openUpdaterLog();
  }
}

function InitUpdaterUi() {
  if (window.api?.onUpdaterStatus) {
    window.api.onUpdaterStatus((state) => {
      RenderUpdateState(state);
    });
  }
  if (window.api?.getUpdateState) {
    window.api
      .getUpdateState()
      .then((state) => RenderUpdateState(state))
      .catch(() => {});
  }
}

InitUpdaterUi();
