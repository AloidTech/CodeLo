const alertDiv = document.getElementById("alert");
const alertTitleEl = document.getElementById("alert-title");
const alertSubEl = document.getElementById("alert-sub");
const alertIconWrap = document.getElementById("alert-icon-wrap");
const alertTimeMs = 3500;
let alertTimeout;

const SUCCESS_TICK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const FAIL_X_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;

window.CODELO_STATUS_SVGS = {
  success: SUCCESS_TICK_SVG,
  error: FAIL_X_SVG,
};

if (alertDiv) {
  alertDiv.style.display = "none";
}

function AlertMsg(title, subtitle = "", type = "success") {
  if (!alertDiv) return;

  const isError = type === "error";
  alertDiv.classList.remove("alert-success", "alert-error");
  alertDiv.classList.add(isError ? "alert-error" : "alert-success");

  if (alertIconWrap) {
    alertIconWrap.innerHTML = isError ? FAIL_X_SVG : SUCCESS_TICK_SVG;
  }

  if (alertTitleEl) {
    alertTitleEl.textContent = title || "";
  }
  if (alertSubEl) {
    if (subtitle) {
      alertSubEl.textContent = subtitle;
      alertSubEl.style.display = "block";
    } else {
      alertSubEl.textContent = "";
      alertSubEl.style.display = "none";
    }
  }

  alertDiv.style.display = "flex";

  clearTimeout(alertTimeout);
  alertTimeout = setTimeout(() => {
    alertDiv.style.display = "none";
  }, alertTimeMs);
}
