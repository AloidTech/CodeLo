function CloseApp() {
  window.win.close();
}

function MinimizeApp() {
  window.win.minimize();
}

function MaximizeApp() {
  if (window.win.maximize) {
    window.win.maximize();
  }
}

function InitSebEnforcementToggle() {
  const toggles = document.querySelectorAll(".seb-enforce-toggle");
  const badge = document.getElementById("seb-enforce-badge-setup");
  const tabBadge = document.getElementById("tab-seb-badge");

  const syncUi = (enabled) => {
    toggles.forEach((el) => {
      el.checked = enabled;
    });
    if (badge) {
      badge.textContent = enabled ? "On" : "Off";
      badge.className = enabled ? "badge badge-success" : "badge badge-neutral";
    }
    if (tabBadge) {
      tabBadge.textContent = enabled ? "On" : "Off";
      tabBadge.className = enabled ? "tab-pill on" : "tab-pill";
    }
  };

  toggles.forEach((toggle) => {
    toggle.addEventListener("change", async (e) => {
      const enabled = e.target.checked;
      syncUi(enabled);
      await window.api.setEnforceSebKey(enabled);
      AlertMsg(
        enabled
          ? "Browser Exam Key enforcement enabled"
          : "Browser Exam Key enforcement disabled",
      );
    });
  });
}
InitSebEnforcementToggle();

function InitSetupTabs() {
  const tabBtns = document.querySelectorAll("[data-setup-tab]");
  const panes = document.querySelectorAll(".setup-tab-pane");
  if (!tabBtns.length) return;

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.setupTab;
      tabBtns.forEach((b) => {
        const active = b.dataset.setupTab === target;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      panes.forEach((pane) => {
        pane.classList.toggle("active", pane.id === `setup-tab-${target}`);
      });
    });
  });
}
InitSetupTabs();

function Pad2(n) {
  return String(n).padStart(2, "0");
}

function Format12HourLabel(d) {
  const h24 = d.getHours();
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${Pad2(h12)}:${Pad2(d.getMinutes())} ${period}`;
}

function InitSessionTimeGuard() {
  const hiddenInput = document.getElementById("session-time-input");
  const picker = document.getElementById("datetime-picker");
  const hourEl = document.getElementById("dt-hour");
  const minuteEl = document.getElementById("dt-minute");
  const ampmBtns = document.querySelectorAll("#dt-ampm-toggle .ampm-btn");
  const timeError = document.getElementById("session-time-error");
  const startBtn = document.getElementById("start-session-btn");
  const presetBtns = document.querySelectorAll(".dt-preset-btn");

  if (!hiddenInput || !picker || !hourEl || !minuteEl) {
    return;
  }

  let period = new Date().getHours() >= 12 ? "PM" : "AM";

  const syncPeriodBtns = () => {
    ampmBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.period === period);
    });
  };
  syncPeriodBtns();

  const setError = (msg) => {
    picker.classList.add("input-invalid");
    if (timeError) {
      timeError.textContent = msg;
      timeError.style.display = "block";
    }
    if (startBtn) startBtn.disabled = true;
    hiddenInput.value = "";
  };

  const clearError = () => {
    picker.classList.remove("input-invalid");
    if (timeError) {
      timeError.textContent = "";
      timeError.style.display = "none";
    }
    if (startBtn) startBtn.disabled = false;
  };

  const validateTime = () => {
    const hStr = hourEl.value.trim();
    const minStr = minuteEl.value.trim();

    if (!hStr && !minStr) {
      clearError();
      hiddenInput.value = "";
      return true;
    }

    if (!hStr || !minStr) {
      hiddenInput.value = "";
      clearError();
      return false;
    }

    const h12 = Number(hStr);
    const minute = Number(minStr);

    if (h12 < 1 || h12 > 12 || minute < 0 || minute > 59) {
      setError("Enter a valid Hour (1–12) and Min (00–59)");
      return false;
    }

    let h24 = h12 % 12;
    if (period === "PM") h24 += 12;

    const now = new Date();
    const selected = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      h24,
      minute,
      0,
      0,
    );
    const nowFloor = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      now.getHours(),
      now.getMinutes(),
      0,
      0,
    );

    if (selected.getTime() < nowFloor.getTime()) {
      setError(`Must be ${Format12HourLabel(now)} or later`);
      return false;
    }

    clearError();
    hiddenInput.value = `${Pad2(h24)}:${Pad2(minute)}`;
    return true;
  };

  const segs = [hourEl, minuteEl];
  segs.forEach((seg, idx) => {
    seg.addEventListener("input", () => {
      seg.value = seg.value.replace(/\D/g, "").slice(0, 2);
      if (seg.value.length === 2 && idx === 0) {
        minuteEl.focus();
        minuteEl.select();
      }
      validateTime();
    });

    seg.addEventListener("blur", () => {
      if (seg.value.length === 1) {
        seg.value = Pad2(seg.value);
      }
      validateTime();
    });

    seg.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && seg.value === "" && idx === 1) {
        hourEl.focus();
      }
    });
  });

  ampmBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      period = btn.dataset.period;
      syncPeriodBtns();
      validateTime();
    });
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mins = Number(btn.dataset.addMins || 0);
      const target = new Date(Date.now() + mins * 60 * 1000);
      const h24 = target.getHours();
      period = h24 >= 12 ? "PM" : "AM";
      const h12 = h24 % 12 || 12;
      hourEl.value = Pad2(h12);
      minuteEl.value = Pad2(target.getMinutes());
      syncPeriodBtns();
      validateTime();
    });
  });

  validateTime();
  setInterval(validateTime, 15000);
}
InitSessionTimeGuard();

function InitAutoSavePreferences() {
  const ENABLED_KEY = "codelo-autosave-enabled";
  const DATA_KEY = "codelo-saved-prefs";

  const toggle = document.getElementById("autosave-prefs-toggle");
  const badge = document.getElementById("autosave-prefs-badge");
  if (!toggle) return;

  const getControls = () => ({
    htmlCheckbox: document.querySelector('input[name="htmlCheckbox"]'),
    cssCheckbox: document.querySelector('input[name="cssCheckbox"]'),
    jsCheckbox: document.querySelector('input[name="jsCheckbox"]'),
    sebSettingsPassword: document.getElementById("seb-settings-password"),
    sebQuitPassword: document.getElementById("seb-quit-password"),
    sebEnforceKey: document.getElementById("seb-enforce-key-setup"),
    lockOneNamePerBrowser: document.getElementById("lock-browser-toggle"),
    limitSubmissions: document.getElementById("limit-submissions-toggle"),
    maxSubmissions: document.getElementById("max-submissions-input"),
  });

  const syncBadge = (enabled) => {
    toggle.checked = enabled;
    if (badge) {
      badge.textContent = enabled ? "On" : "Off";
      badge.className = enabled ? "badge badge-success" : "badge badge-neutral";
    }
  };

  const savePrefs = () => {
    if (!toggle.checked) return;
    const c = getControls();
    const payload = {
      submissionsFolder:
        typeof submissionsFolder === "string" ? submissionsFolder : "",
      htmlCheckbox: Boolean(c.htmlCheckbox?.checked),
      cssCheckbox: Boolean(c.cssCheckbox?.checked),
      jsCheckbox: Boolean(c.jsCheckbox?.checked),
      sebSettingsPassword: c.sebSettingsPassword?.value ?? "",
      sebQuitPassword: c.sebQuitPassword?.value ?? "",
      sebEnforceKey: Boolean(c.sebEnforceKey?.checked),
      lockOneNamePerBrowser: Boolean(c.lockOneNamePerBrowser?.checked),
      limitSubmissions: Boolean(c.limitSubmissions?.checked),
      maxSubmissions: Math.max(1, parseInt(c.maxSubmissions?.value, 10) || 1),
    };
    localStorage.setItem(DATA_KEY, JSON.stringify(payload));
  };

  const restorePrefs = () => {
    const raw = localStorage.getItem(DATA_KEY);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      const c = getControls();

      if (
        typeof saved.submissionsFolder === "string" &&
        saved.submissionsFolder &&
        typeof SetSubmissionsFolder === "function"
      ) {
        SetSubmissionsFolder(saved.submissionsFolder);
      }
      if (c.htmlCheckbox && typeof saved.htmlCheckbox === "boolean") {
        c.htmlCheckbox.checked = saved.htmlCheckbox;
      }
      if (c.cssCheckbox && typeof saved.cssCheckbox === "boolean") {
        c.cssCheckbox.checked = saved.cssCheckbox;
      }
      if (c.jsCheckbox && typeof saved.jsCheckbox === "boolean") {
        c.jsCheckbox.checked = saved.jsCheckbox;
      }
      if (
        c.sebSettingsPassword &&
        typeof saved.sebSettingsPassword === "string"
      ) {
        c.sebSettingsPassword.value = saved.sebSettingsPassword;
      }
      if (c.sebQuitPassword && typeof saved.sebQuitPassword === "string") {
        c.sebQuitPassword.value = saved.sebQuitPassword;
      }
      if (c.sebEnforceKey && typeof saved.sebEnforceKey === "boolean") {
        c.sebEnforceKey.checked = saved.sebEnforceKey;
        if (saved.sebEnforceKey) {
          window.api?.setEnforceSebKey?.(true);
        }
      }
      // Always leave restrictRegistry OFF on startup when no sheet is loaded
      const restrictEl = document.getElementById("restrict-registry-toggle");
      if (restrictEl && (!Array.isArray(window.registryNames) || window.registryNames.length === 0)) {
        restrictEl.checked = false;
        restrictEl.dispatchEvent(new Event("change"));
      }
      if (
        c.lockOneNamePerBrowser &&
        typeof saved.lockOneNamePerBrowser === "boolean"
      ) {
        c.lockOneNamePerBrowser.checked = saved.lockOneNamePerBrowser;
        c.lockOneNamePerBrowser.dispatchEvent(new Event("change"));
      }
      if (c.maxSubmissions && Number(saved.maxSubmissions) >= 1) {
        c.maxSubmissions.value = String(
          Math.min(99, Math.max(1, parseInt(saved.maxSubmissions, 10) || 1)),
        );
      }
      if (c.limitSubmissions && typeof saved.limitSubmissions === "boolean") {
        c.limitSubmissions.checked = saved.limitSubmissions;
        c.limitSubmissions.dispatchEvent(new Event("change"));
      }
    } catch (err) {
      console.error("Failed to restore saved preferences:", err);
    }
  };

  const isEnabled = localStorage.getItem(ENABLED_KEY) === "true";
  syncBadge(isEnabled);
  if (isEnabled) {
    window.addEventListener("DOMContentLoaded", restorePrefs);
    if (document.readyState !== "loading") {
      setTimeout(restorePrefs, 0);
    }
  }

  toggle.addEventListener("change", () => {
    const enabled = toggle.checked;
    syncBadge(enabled);
    localStorage.setItem(ENABLED_KEY, String(enabled));
    if (enabled) {
      savePrefs();
      AlertMsg("Auto-save preferences enabled");
    } else {
      localStorage.removeItem(DATA_KEY);
      AlertMsg("Auto-save preferences disabled");
    }
  });

  const controls = Object.values(getControls()).filter(Boolean);
  controls.forEach((el) => {
    const evt = el.type === "checkbox" ? "change" : "input";
    el.addEventListener(evt, savePrefs);
    if (el.type === "number") {
      el.addEventListener("change", savePrefs);
    }
  });
  window.addEventListener("codelo-folder-changed", savePrefs);
}
InitAutoSavePreferences();

async function ResetExamForm() {
  const sessionNameInput = document.querySelector('input[name="sessionName"]');
  if (sessionNameInput) sessionNameInput.value = "";

  const hourEl = document.getElementById("dt-hour");
  const minuteEl = document.getElementById("dt-minute");
  const hiddenTime = document.getElementById("session-time-input");
  if (hourEl) hourEl.value = "";
  if (minuteEl) minuteEl.value = "";
  if (hiddenTime) hiddenTime.value = "";
  hourEl?.dispatchEvent(new Event("input"));

  ClearInput("template-input");
  ClearInput("refrence-input");

  if (typeof ClearRegistryFile === "function") {
    ClearRegistryFile();
  }

  const checkboxes = [
    'input[name="htmlCheckbox"]',
    'input[name="cssCheckbox"]',
    'input[name="jsCheckbox"]',
    "#restrict-registry-toggle",
    "#lock-browser-toggle",
    "#limit-submissions-toggle",
  ];
  checkboxes.forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) {
      el.checked = false;
      el.dispatchEvent(new Event("change"));
    }
  });

  const maxSubInput = document.getElementById("max-submissions-input");
  if (maxSubInput) {
    maxSubInput.value = "1";
    maxSubInput.dispatchEvent(new Event("change"));
  }

  const sebUnlock = document.getElementById("seb-settings-password");
  const sebQuit = document.getElementById("seb-quit-password");
  const sebEnforce = document.getElementById("seb-enforce-key-setup");
  const sebField = document.getElementById("seb-download-field");
  if (sebUnlock) sebUnlock.value = "";
  if (sebQuit) sebQuit.value = "";
  if (sebEnforce && sebEnforce.checked) {
    sebEnforce.checked = false;
    await window.api?.setEnforceSebKey?.(false);
  }
  if (sebField) sebField.style.display = "none";

  if (typeof UpdateAccessControlUI === "function") {
    UpdateAccessControlUI();
  }

  const resetBtn = document.getElementById("reset-exam-btn");
  if (resetBtn) {
    resetBtn.disabled = true;
    resetBtn.title = "Available after a session has started and ended";
  }

  AlertMsg("Form reset for a new exam");
}

async function CopyLink(linkEl) {
  const link = linkEl.textContent;
  await navigator.clipboard.writeText(link);
  AlertMsg("Copied Link!");
}

function ClearInput(id) {
  const input = document.getElementById(id);
  input.value = "";
  input.dispatchEvent(new Event("change"));
}
