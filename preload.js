const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  saveSettings: (config) => ipcRenderer.invoke("save-settings", config),
  getServerInfo: () => ipcRenderer.invoke("get-server-info"),
  getNetworkStatus: () => ipcRenderer.invoke("get-network-status"),
  chooseFolder: () => ipcRenderer.invoke("choose-folder"),
  openFolder: (folderPath) => ipcRenderer.invoke("open-folder", folderPath),
  showFileInFolder: (filePath) =>
    ipcRenderer.invoke("show-file-in-folder", filePath),
  saveSebAs: (sourcePath) => ipcRenderer.invoke("save-seb-as", sourcePath),
  startSession: () => ipcRenderer.invoke("start-session"),
  endSession: () => ipcRenderer.invoke("end-session"),
  listSubmissions: () => ipcRenderer.invoke("list-submissions"),
  generateSeb: (data) => ipcRenderer.invoke("generate-seb", data),
  setEnforceSebKey: (enabled) =>
    ipcRenderer.invoke("set-enforce-seb-key", enabled),
  chooseRegistryFile: () => ipcRenderer.invoke("choose-registry-file"),
  listSwitchRequests: () => ipcRenderer.invoke("list-switch-requests"),
  resolveSwitchRequest: (payload) =>
    ipcRenderer.invoke("resolve-switch-request", payload),
  listRetryRequests: () => ipcRenderer.invoke("list-retry-requests"),
  resolveRetryRequest: (payload) =>
    ipcRenderer.invoke("resolve-retry-request", payload),
  listSebLogs: () => ipcRenderer.invoke("list-seb-logs"),
  dismissSebLog: (payload) => ipcRenderer.invoke("dismiss-seb-log", payload),
  getUpdateState: () => ipcRenderer.invoke("get-update-state"),
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  downloadUpdate: () => ipcRenderer.invoke("download-update"),
  installUpdate: () => ipcRenderer.invoke("install-update"),
  openUpdaterLog: () => ipcRenderer.invoke("open-updater-log"),
  onUpdaterStatus: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on("updater-status", handler);
    return () => ipcRenderer.removeListener("updater-status", handler);
  },
});

contextBridge.exposeInMainWorld("win", {
  close: () => ipcRenderer.send("close-window"),
  minimize: () => ipcRenderer.send("minimize-window"),
  maximize: () => ipcRenderer.send("maximize-window"),
});
