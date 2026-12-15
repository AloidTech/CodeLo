const sebLinkField = document.getElementById("seb-download-field");
const sebLink = document.getElementById("seb-download-link");
const sebQuitPassword = document.getElementById("seb-quit-password");
const sebSettingsPassword = document.getElementById("seb-settings-password");
let lastSebFilePath = null;

async function GenerateSebConfig() {
  const quitPassword = sebQuitPassword.value.trim();
  const settingsPassword = sebSettingsPassword.value.trim();
  const sessionName = settings.sessionName.value.trim();

  if (!submissionsFolder) {
    Confirm("Please choose a submissions folder first!");
    return;
  }

  if (!sessionName) {
    Confirm("Please enter a session name first!");
    return;
  }

  if (!quitPassword) {
    Confirm("You haven't set a quit password!");
    return;
  }

  if (!settingsPassword) {
    Confirm("You haven't set a settings password!");
    return;
  }

  try {
    const net = await window.api.getNetworkStatus();
    if (net && net.ip && net.port) {
      serverPort = net.port;
      serverUrl = `http://${net.ip}:${net.port}`;
      const sidebarUrl = document.getElementById("sidebar-server-url");
      if (sidebarUrl) sidebarUrl.textContent = `${net.ip}:${net.port}`;
    }
  } catch {}

  const link = `${serverUrl}/editor.html`;

  try {
    const { filePath } = await window.api.generateSeb({
      quitPassword,
      settingsPassword,
      link,
      sessionName,
      submissionsFolder,
    });
    lastSebFilePath = filePath;
    AlertMsg(`Saved to ${filePath}`);
    sebLinkField.style.display = "flex";
    sebLink.textContent = `${serverUrl}/seb`;
    const liveSebLink = document.getElementById("live-seb-link");
    if (liveSebLink) liveSebLink.textContent = `${serverUrl}/seb`;
  } catch (err) {
    console.error(err);
    Confirm("Failed to generate config file");
  }
}

async function SaveSebAs() {
  if (!lastSebFilePath) {
    Confirm("Generate a .seb file first!");
    return;
  }
  try {
    const res = await window.api.saveSebAs(lastSebFilePath);
    if (!res.canceled && res.filePath) {
      AlertMsg(`Saved copy to ${res.filePath}`);
    }
  } catch (err) {
    console.error(err);
    Confirm("Failed to save .seb file");
  }
}

async function ShowSebInFolder() {
  if (!lastSebFilePath) {
    Confirm("Generate a .seb file first!");
    return;
  }
  await window.api.showFileInFolder(lastSebFilePath);
}
