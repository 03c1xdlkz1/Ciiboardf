const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("ciiboardf", {
  appVersion: () => ipcRenderer.invoke("ciiboardf:app-version"),
  writeClipboard: text => ipcRenderer.invoke("ciiboardf:clipboard-write", text),
  windowAction: action => ipcRenderer.send("ciiboardf:window-action", action)
});
