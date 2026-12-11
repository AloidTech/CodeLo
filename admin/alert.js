const alertDiv = document.getElementById("alert");
const alertText = document.getElementById("alert-text");
const alertTime = 2;
let alertTimeout;

alertDiv.style.display = "none";

function AlertMsg(msg) {
  if (alertText) {
    alertText.textContent = msg;
  } else {
    alertDiv.textContent = msg;
  }
  alertDiv.style.display = "flex";

  clearTimeout(alertTimeout);
  alertTimeout = setTimeout(() => {
    alertDiv.style.display = "none";
  }, alertTime * 1000);
}
