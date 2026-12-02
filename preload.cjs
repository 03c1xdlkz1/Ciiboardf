const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("ciiboardf", {
  appVersion: () => ipcRenderer.invoke("ciiboardf:app-version"),
  writeClipboard: text => ipcRenderer.invoke("ciiboardf:clipboard-write", text),
  windowAction: action => ipcRenderer.invoke("ciiboardf:window-action", action),
  onWindowMode: callback => ipcRenderer.on("ciiboardf:window-mode", (_event, mode) => callback(mode)),
  lanStart: () => ipcRenderer.invoke("ciiboardf:lan-start"),
  chooseAudio: () => ipcRenderer.invoke("ciiboardf:choose-audio"),
  chooseLyrics: () => ipcRenderer.invoke("ciiboardf:choose-lyrics"),
  openBookmark: url => ipcRenderer.invoke("ciiboardf:open-bookmark", url),
  lanDevices: () => ipcRenderer.invoke("ciiboardf:lan-devices"),
  lanSendText: (deviceId, text) => ipcRenderer.invoke("ciiboardf:lan-send-text", deviceId, text),
  lanSendFile: deviceId => ipcRenderer.invoke("ciiboardf:lan-send-file", deviceId),
  lanSendDroppedFile: (deviceId, file) => {
    const filePath = webUtils.getPathForFile(file);
    if (!filePath) throw new Error("This item is not a local file.");
    return ipcRenderer.invoke("ciiboardf:lan-send-dropped-file", deviceId, filePath);
  },
  lanCreateCode: () => ipcRenderer.invoke("ciiboardf:lan-create-code"),
  lanDownloadCode: (deviceId, code) => ipcRenderer.invoke("ciiboardf:lan-download-code", deviceId, code),
  clipboardMonitorStart: () => ipcRenderer.invoke("ciiboardf:clipboard-monitor-start"),
  clipboardMonitorStop: () => ipcRenderer.invoke("ciiboardf:clipboard-monitor-stop"),
  clipboardClear: () => ipcRenderer.invoke("ciiboardf:clipboard-clear"),
  onClipboardItem: callback => ipcRenderer.on("ciiboardf:clipboard-item", (_event, item) => callback(item)),
  onLanMessage: callback => ipcRenderer.on("ciiboardf:lan-message", (_event, message) => callback(message)),
  onLanFile: callback => ipcRenderer.on("ciiboardf:lan-file", (_event, file) => callback(file)),
  captureScreen: () => ipcRenderer.invoke("ciiboardf:capture-screen"),
  saveCapture: dataUrl => ipcRenderer.invoke("ciiboardf:capture-save", dataUrl)
});
