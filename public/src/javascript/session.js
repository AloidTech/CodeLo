const personNameInput = document.getElementById("person-name");
const sessionTimeTxt = document.getElementById("session-time");
const sessionNameTxt = document.getElementById("session-name");
const loginErrorEl = document.getElementById("login-error");
const switchMsgEl = document.getElementById("switch-request-msg");
const switchStatusEl = document.getElementById("switch-request-status");
const switchSendBtn = document.getElementById("switch-send-btn");
const switchContinueBtn = document.getElementById("switch-continue-btn");

const submitNameInput = document.getElementById("submission-name-input");
const submissionCounterPill = document.getElementById("submission-counter-pill");
const limitReachedCounterEl = document.getElementById("limit-reached-counter");
const retryBtn = document.getElementById("retry-btn");
const retryMsgEl = document.getElementById("retry-request-msg");
const retryModalStatusEl = document.getElementById("retry-modal-status");
const retrySendBtn = document.getElementById("retry-send-btn");
const limitTitleEl = document.getElementById("limit-reached-title");
const limitStatusIconEl = document.getElementById("limit-status-icon");
const limitRetryStatusEl = document.getElementById("limit-retry-status");
const limitRetryBtn = document.getElementById("limit-retry-btn");

let settings = null;
let assets = null;
let sessionActive = false;
let loggedIn = false;

let msLeft;
let anchor;
let sessionEnded = false;

let lockedBoundName = null;
let pendingSwitchTarget = null;
let switchPollTimer = null;

let submissionCount = 0;
let maxSubmissions = 0;
let limitSubmissions = false;
let submissionLimitReached = false;
let lastSubmissionInfo = null;
let retryPollTimer = null;
let activeRetryContext = "lockout";

function GetDeviceToken() {
  return localStorage.getItem("codelo_device_token") || "";
}

function SaveDeviceToken(token) {
  if (token) {
    localStorage.setItem("codelo_device_token", token);
  }
}

function ShowLoginError(msg) {
  if (!loginErrorEl) return;
  if (!msg) {
    loginErrorEl.style.display = "none";
    loginErrorEl.textContent = "";
    return;
  }
  loginErrorEl.textContent = msg;
  loginErrorEl.style.display = "block";
}

function StopSwitchPolling() {
  if (switchPollTimer) {
    clearInterval(switchPollTimer);
    switchPollTimer = null;
  }
}

function StopRetryPolling() {
  if (retryPollTimer) {
    clearInterval(retryPollTimer);
    retryPollTimer = null;
  }
}

function UpdateSubmissionCounter() {
  const showBottom = loggedIn && sessionActive;
  const text =
    limitSubmissions && maxSubmissions > 0
      ? `${submissionCount} / ${maxSubmissions}`
      : `${submissionCount} submitted`;

  if (submissionCounterPill) {
    submissionCounterPill.textContent = text;
    submissionCounterPill.style.display = showBottom ? "inline-flex" : "none";
  }
  if (limitReachedCounterEl) {
    limitReachedCounterEl.textContent = text;
    limitReachedCounterEl.style.display =
      limitSubmissions && maxSubmissions > 0 ? "inline-flex" : "none";
  }
}

function UpdateRetryToolbarVisibility() {
  if (!retryBtn) return;
  retryBtn.style.display =
    loggedIn && submissionCount > 0 && !submissionLimitReached && !sessionEnded
      ? "inline-flex"
      : "none";
}

function SetCompletionStatusIcon(isSuccess) {
  if (!limitStatusIconEl) return;
  limitStatusIconEl.classList.toggle("status-success", isSuccess);
  limitStatusIconEl.classList.toggle("status-error", !isSuccess);
  if (window.CODELO_STATUS_SVGS) {
    limitStatusIconEl.innerHTML = isSuccess
      ? window.CODELO_STATUS_SVGS.success
      : window.CODELO_STATUS_SVGS.error;
  }
}

function OpenLimitReachedLockout(existingRetryId) {
  SetCompletionStatusIcon(true);
  if (limitTitleEl) {
    limitTitleEl.textContent = "Submission Successful!";
  }
  if (limitRetryBtn) {
    limitRetryBtn.disabled = false;
  }
  if (limitRetryStatusEl) {
    limitRetryStatusEl.style.display = "none";
    limitRetryStatusEl.className = "switch-status";
    limitRetryStatusEl.textContent = "";
  }
  UpdateSubmissionCounter();
  UpdateRetryToolbarVisibility();
  OpenOverlayDiv("limit-reached");

  if (existingRetryId) {
    BeginWaitingForRetry(existingRetryId, "lockout");
  }
}

async function RefreshSubmissionStatus() {
  const savedName = localStorage.getItem("username");
  if (!savedName || !sessionActive) {
    submissionCount = 0;
    submissionLimitReached = false;
    lastSubmissionInfo = null;
    UpdateSubmissionCounter();
    UpdateRetryToolbarVisibility();
    return;
  }

  try {
    const res = await fetch(
      `/submissions/status?name=${encodeURIComponent(savedName)}`,
      {
        headers: { "X-CodeLo-Device-Token": GetDeviceToken() },
      },
    );
    if (!res.ok) return;
    const data = await res.json();
    if (!data.ok) return;

    submissionCount = Number(data.count) || 0;
    limitSubmissions = Boolean(data.limitSubmissions);
    maxSubmissions = Number(data.maxSubmissions) || 0;
    submissionLimitReached = Boolean(data.limitReached);
    lastSubmissionInfo = data.lastSubmission || null;

    UpdateSubmissionCounter();
    UpdateRetryToolbarVisibility();

    if (submissionLimitReached && !sessionEnded) {
      if (currentOverlay !== "limit-reached") {
        OpenLimitReachedLockout(data.pendingRetryId);
      }
    } else if (
      !submissionLimitReached &&
      currentOverlay === "limit-reached" &&
      !sessionEnded
    ) {
      CloseOverlay("limit-reached");
    }
  } catch {
    // ignore transient poll errors
  }
}

async function Sync() {
  const data = await fetch("/session").then((r) => r.json());
  sessionActive = data.active;

  if (!sessionActive) {
    StopSwitchPolling();
    StopRetryPolling();
    OpenOverlayDiv("session-state");
    WipeProject();
    return;
  }

  msLeft = data.msLeft;
  anchor = Date.now();
  limitSubmissions = Boolean(data.limitSubmissions);
  maxSubmissions = Number(data.maxSubmissions) || 0;

  const storedSessionId = localStorage.getItem("sessionId");
  if (data.id && storedSessionId !== data.id) {
    WipeProject();
    localStorage.setItem("sessionId", data.id);
    localStorage.removeItem("username");
    sessionEnded = false;
    submissionCount = 0;
    submissionLimitReached = false;
    lastSubmissionInfo = null;
  }

  loggedIn = !!localStorage.getItem("username");

  if (!loggedIn && !sessionEnded) {
    if (currentOverlay !== "switch-request") {
      OpenOverlayDiv("set-name");
    }
  } else if (!sessionEnded && currentOverlay === "session-state") {
    CloseOverlay("session-state");
  }

  if (loggedIn && !sessionEnded) {
    await RefreshSubmissionStatus();
  } else {
    UpdateRetryToolbarVisibility();
  }

  const refUrls =
    Array.isArray(settings.referenceImages) && settings.referenceImages.length > 0
      ? settings.referenceImages
      : settings.hasRefrence
        ? ["/assets/refrenceImg.png"]
        : [];
  SetReferenceImages(refUrls);
  EnableRefrenceBtn(refUrls.length > 0);
}

function FormatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function UpdateTimer() {
  const remaining = Math.max(0, msLeft - (Date.now() - anchor));
  sessionTimeTxt.textContent = FormatTime(remaining);

  if (remaining <= 0 && !sessionEnded) {
    sessionEnded = true;
    StopRetryPolling();
    if (!submissionLimitReached) {
      UploadProject(false, "Auto-Submit");
    }
    OpenOverlayDiv("session-over");
  }
}

async function Init() {
  settings = await fetch("/settings").then((r) => r.json());
  if (typeof ApplyEditorAutocompleteSettings === "function") {
    ApplyEditorAutocompleteSettings(settings);
  }
  assets = await fetch("/templates").then((r) => r.json());
  console.log(assets.code);
  await Sync();
  UpdateTimer();
  setInterval(UpdateTimer, 1000);
  setInterval(Sync, 5000);
  sessionNameTxt.textContent = settings.sessionName;

  if (personNameInput) {
    personNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        SetName();
      }
    });
  }

  if (submitNameInput) {
    submitNameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        ConfirmSubmitProject();
      }
    });
  }
}

function OpenSwitchRequestModal(boundName, requestedName, existingRequestId) {
  lockedBoundName = boundName;
  pendingSwitchTarget = requestedName;
  StopSwitchPolling();

  if (switchMsgEl) {
    switchMsgEl.textContent = `This browser is locked to "${boundName}" for this exam session. Send a request to the host to switch to "${requestedName}"?`;
  }
  if (switchContinueBtn) {
    switchContinueBtn.textContent = `Continue as ${boundName}`;
  }
  if (switchSendBtn) {
    switchSendBtn.textContent = `Request Switch to ${requestedName}`;
    switchSendBtn.disabled = false;
  }
  if (switchStatusEl) {
    switchStatusEl.style.display = "none";
    switchStatusEl.className = "switch-status";
    switchStatusEl.textContent = "";
  }

  OpenOverlayDiv("switch-request");

  if (existingRequestId) {
    BeginWaitingForSwitch(existingRequestId);
  }
}

function ContinueAsBoundName() {
  StopSwitchPolling();
  if (lockedBoundName) {
    loggedIn = true;
    localStorage.setItem("username", lockedBoundName);
    CloseOverlay("switch-request");
    RefreshSubmissionStatus();
  } else {
    OpenOverlayDiv("set-name");
  }
}

function BeginWaitingForSwitch(requestId) {
  if (switchSendBtn) {
    switchSendBtn.disabled = true;
  }
  if (switchStatusEl) {
    switchStatusEl.textContent = "Waiting for host approval...";
    switchStatusEl.className = "switch-status";
    switchStatusEl.style.display = "block";
  }

  StopSwitchPolling();
  switchPollTimer = setInterval(async () => {
    try {
      const res = await fetch(
        `/auth/switch-status/${encodeURIComponent(requestId)}`,
      );
      if (!res.ok) return;
      const data = await res.json();

      if (data.status === "approved") {
        StopSwitchPolling();
        loggedIn = true;
        localStorage.setItem("username", data.toName || pendingSwitchTarget);
        CloseOverlay("switch-request");
        AlertMsg(`Name switched to ${data.toName || pendingSwitchTarget}`);
        RefreshSubmissionStatus();
      } else if (data.status === "denied") {
        StopSwitchPolling();
        if (switchStatusEl) {
          switchStatusEl.textContent =
            "Host denied your name-switch request. You can continue with your original name.";
          switchStatusEl.className = "switch-status denied";
          switchStatusEl.style.display = "block";
        }
        if (switchSendBtn) {
          switchSendBtn.disabled = false;
        }
      }
    } catch {
      // retry next tick
    }
  }, 1500);
}

async function SendSwitchRequest() {
  if (!pendingSwitchTarget) return;
  try {
    const response = await fetch("/auth/switch-request", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CodeLo-Device-Token": GetDeviceToken(),
      },
      body: JSON.stringify({
        fromName: lockedBoundName,
        toName: pendingSwitchTarget,
        deviceToken: GetDeviceToken(),
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      if (switchStatusEl) {
        switchStatusEl.textContent = data.error || "Could not send request.";
        switchStatusEl.className = "switch-status denied";
        switchStatusEl.style.display = "block";
      }
      return;
    }

    BeginWaitingForSwitch(data.request.id);
  } catch {
    if (switchStatusEl) {
      switchStatusEl.textContent = "Network error sending request to host.";
      switchStatusEl.className = "switch-status denied";
      switchStatusEl.style.display = "block";
    }
  }
}

async function SetName() {
  const entered = personNameInput.value.trim();
  if (entered === "") {
    personNameInput.value = "";
    ShowLoginError("Name cannot be empty.");
    return;
  }

  ShowLoginError("");

  try {
    const response = await fetch("/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CodeLo-Device-Token": GetDeviceToken(),
      },
      body: JSON.stringify({
        name: entered,
        deviceToken: GetDeviceToken(),
      }),
    });

    const data = await response.json();
    if (data.deviceToken) {
      SaveDeviceToken(data.deviceToken);
    }

    if (response.ok && data.ok) {
      loggedIn = true;
      localStorage.setItem("username", data.boundName || entered);
      CloseOverlay("set-name");
      await RefreshSubmissionStatus();
      return;
    }

    if (data.code === "NOT_IN_REGISTRY") {
      ShowLoginError(data.error || "Your name is not on the exam registry.");
      return;
    }

    if (data.code === "DEVICE_LOCKED") {
      OpenSwitchRequestModal(
        data.boundName,
        data.requestedName || entered,
        data.pendingRequestId,
      );
      return;
    }

    ShowLoginError(data.error || "Unable to log in right now.");
  } catch {
    ShowLoginError("Could not reach the exam server.");
  }
}

function OpenSubmitModal() {
  if (!loggedIn || sessionEnded) return;
  if (submissionLimitReached) {
    OpenLimitReachedLockout();
    return;
  }

  if (submitNameInput) {
    submitNameInput.value = "";
    submitNameInput.placeholder = `Submission ${submissionCount + 1}`;
  }

  OpenOverlayDiv("submit-modal");
  setTimeout(() => submitNameInput?.focus(), 50);
}

async function ConfirmSubmitProject() {
  const customLabel = submitNameInput ? submitNameInput.value.trim() : "";
  CloseOverlay("submit-modal");
  await UploadProject(true, customLabel);
}

function OpenRetryModal() {
  if (!loggedIn || sessionEnded || submissionCount <= 0) return;
  activeRetryContext = "modal";
  StopRetryPolling();

  const label = lastSubmissionInfo?.label || "your last submission";
  if (retryMsgEl) {
    retryMsgEl.textContent = `Request the host to delete "${label}" so you can retry? Your current code in the editor will stay intact.`;
  }
  if (retrySendBtn) {
    retrySendBtn.disabled = false;
  }
  if (retryModalStatusEl) {
    retryModalStatusEl.style.display = "none";
    retryModalStatusEl.className = "switch-status";
    retryModalStatusEl.textContent = "";
  }

  OpenOverlayDiv("retry-request");
}

function CancelRetryModal() {
  StopRetryPolling();
  CloseOverlay("retry-request");
}

function GetRetryUiRefs(context) {
  if (context === "modal") {
    return {
      statusEl: retryModalStatusEl,
      btnEl: retrySendBtn,
      overlayId: "retry-request",
    };
  }
  return {
    statusEl: limitRetryStatusEl,
    btnEl: limitRetryBtn,
    overlayId: "limit-reached",
  };
}

function BeginWaitingForRetry(requestId, context) {
  activeRetryContext = context;
  const { statusEl, btnEl, overlayId } = GetRetryUiRefs(context);

  if (btnEl) btnEl.disabled = true;
  if (statusEl) {
    statusEl.textContent = "Waiting for host approval...";
    statusEl.className = "switch-status";
    statusEl.style.display = "block";
  }

  StopRetryPolling();
  retryPollTimer = setInterval(async () => {
    try {
      const res = await fetch(
        `/auth/retry-status/${encodeURIComponent(requestId)}`,
      );
      if (!res.ok) return;
      const data = await res.json();

      if (data.status === "approved") {
        StopRetryPolling();
        submissionCount = Number(data.count) || 0;
        submissionLimitReached = Boolean(data.limitReached);
        UpdateSubmissionCounter();
        UpdateRetryToolbarVisibility();
        CloseOverlay(overlayId);
        await RefreshSubmissionStatus();
        AlertMsg(
          "Retry Approved",
          `Deleted "${data.deletedLabel || "last submission"}" — you can edit and resubmit.`,
          "success",
        );
      } else if (data.status === "denied") {
        StopRetryPolling();
        if (statusEl) {
          statusEl.textContent =
            context === "lockout"
              ? "Host denied your retry request. Please exit using the power button in Safe Exam Browser."
              : "Host denied your retry request.";
          statusEl.className = "switch-status denied";
          statusEl.style.display = "block";
        }
        if (btnEl) btnEl.disabled = false;
      }
    } catch {
      // retry next tick
    }
  }, 1500);
}

async function SendRetryRequest(context) {
  const savedName = localStorage.getItem("username");
  if (!savedName) return;

  const { statusEl } = GetRetryUiRefs(context);

  try {
    const response = await fetch("/auth/retry-request", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CodeLo-Device-Token": GetDeviceToken(),
      },
      body: JSON.stringify({
        personName: savedName,
        deviceToken: GetDeviceToken(),
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      if (statusEl) {
        statusEl.textContent = data.error || "Could not send retry request.";
        statusEl.className = "switch-status denied";
        statusEl.style.display = "block";
      }
      return;
    }

    BeginWaitingForRetry(data.request.id, context);
  } catch {
    if (statusEl) {
      statusEl.textContent = "Network error sending retry request to host.";
      statusEl.className = "switch-status denied";
      statusEl.style.display = "block";
    }
  }
}

Init();

async function UploadProject(showAlert, submissionName = "") {
  const savedName = localStorage.getItem("username");
  if (!savedName || !savedName.trim()) return;

  const subPayload =
    typeof GetSubmissionPayload === "function"
      ? GetSubmissionPayload()
      : { mode: "mixed", html: GetFullHtml(false), css: "", js: "" };
  const personName = localStorage.getItem("username");

  const response = await fetch("/submit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CodeLo-Device-Token": GetDeviceToken(),
    },
    body: JSON.stringify({
      mode: subPayload.mode,
      html: subPayload.html,
      css: subPayload.css,
      js: subPayload.js,
      personName: personName,
      submissionName: submissionName,
      deviceToken: GetDeviceToken(),
    }),
  });

  let payload = null;
  try {
    payload = await response.json();
    if (payload?.deviceToken) SaveDeviceToken(payload.deviceToken);
  } catch {
    // ignore parse errors
  }

  if (response.ok && payload?.ok) {
    submissionCount = Number(payload.count) || submissionCount + 1;
    limitSubmissions = Boolean(payload.limitSubmissions);
    maxSubmissions = Number(payload.maxSubmissions) || maxSubmissions;
    submissionLimitReached = Boolean(payload.limitReached);
    lastSubmissionInfo = payload.lastSubmission || lastSubmissionInfo;
    UpdateSubmissionCounter();
    UpdateRetryToolbarVisibility();

    if (submissionLimitReached && !sessionEnded) {
      OpenLimitReachedLockout();
      return;
    }

    if (showAlert) {
      const label = payload.lastSubmission?.label;
      AlertMsg(
        "Submission Successful!",
        label ? `"${label}" has been saved.` : "Your work has been saved.",
        "success",
      );
    }
    return;
  }

  if (payload?.code === "SUBMISSION_LIMIT_REACHED") {
    submissionCount = Number(payload.count) || submissionCount;
    maxSubmissions = Number(payload.maxSubmissions) || maxSubmissions;
    submissionLimitReached = true;
    UpdateSubmissionCounter();
    OpenLimitReachedLockout();
    return;
  }

  if (showAlert) {
    AlertMsg("Upload Failed", payload?.error || "Please try again.", "error");
  }
}

function Logout() {
  StopSwitchPolling();
  StopRetryPolling();
  loggedIn = false;
  submissionCount = 0;
  submissionLimitReached = false;
  lastSubmissionInfo = null;
  localStorage.removeItem("username");
  UpdateSubmissionCounter();
  UpdateRetryToolbarVisibility();
  WipeProject();
  Sync();
}

function GetAssets() {}
