const { app, BrowserWindow, clipboard, desktopCapturer, dialog, ipcMain, nativeImage, screen, shell } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { pathToFileURL } = require("node:url");
const { createLanService } = require("./lan.cjs");

let mainWindow;
let normalBounds;
let islandMode = false;
let islandExpanded = false;
let lanService;
const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) app.quit();

function resizeIsland(height, width = 500) {
  const display = screen.getDisplayMatching(normalBounds || mainWindow.getBounds());
  const x = Math.round(display.workArea.x + (display.workArea.width - width) / 2);
  const y = display.workArea.y + 8;
  mainWindow.setSize(width, Math.min(height, display.workArea.height - 16));
  mainWindow.setPosition(x, y);
}

function setIslandExpanded(expanded) {
  if (!islandMode || !mainWindow || mainWindow.isDestroyed()) return "dashboard";
  islandExpanded = expanded;
  resizeIsland(expanded ? 90 : 64, expanded ? 500 : 320);
  const mode = expanded ? "island-expanded" : "island";
  emit("ciiboardf:window-mode", mode);
  return mode;
}

function emit(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 780,
    minWidth: 860,
    minHeight: 640,
    show: false,
    frame: false,
    autoHideMenuBar: true,
    backgroundColor: "#0b0e17",
    transparent: true,
    title: "Ciiboardf",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}

async function saveIncomingFile({ temporaryPath, fileName, size, from }) {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save file from Ciiboardf",
    defaultPath: path.join(app.getPath("downloads"), fileName),
    buttonLabel: "Save file"
  });
  if (!result.canceled && result.filePath) {
    await fs.copyFile(temporaryPath, result.filePath);
    emit("ciiboardf:lan-file", { fileName, size, from, savedTo: result.filePath });
    await fs.rm(temporaryPath, { force: true });
    return { saved: true };
  }
  await fs.rm(temporaryPath, { force: true });
  return { saved: false };
}

function getLan() {
  if (!lanService) {
    lanService = createLanService({
      onMessage: message => emit("ciiboardf:lan-message", message),
      onFile: saveIncomingFile
    });
  }
  return lanService;
}

async function toggleIslandMode() {
  if (!mainWindow || mainWindow.isDestroyed()) return "dashboard";
  if (!islandMode) {
    normalBounds = mainWindow.getBounds();
    mainWindow.setMinimumSize(320, 64);
    mainWindow.setResizable(false);
    resizeIsland(64, 320);
    mainWindow.setAlwaysOnTop(true, "screen-saver");
    mainWindow.setVisibleOnAllWorkspaces(true);
    mainWindow.setSkipTaskbar(true);
    islandMode = true;
    islandExpanded = false;
  } else {
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setVisibleOnAllWorkspaces(false);
    mainWindow.setSkipTaskbar(false);
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(860, 640);
    mainWindow.setBounds(normalBounds || { x: 80, y: 80, width: 1120, height: 780 });
    islandMode = false;
    islandExpanded = false;
  }
  emit("ciiboardf:window-mode", islandMode ? "island" : "dashboard");
  return islandMode ? "island" : "dashboard";
}

ipcMain.handle("ciiboardf:clipboard-write", (_event, text) => {
  if (typeof text !== "string") {
    throw new TypeError("Clipboard content must be text.");
  }
  clipboard.writeText(text);
});

let clipboardTimer;
let lastClipboardText = "";
const clipboardItems = [];
ipcMain.handle("ciiboardf:clipboard-monitor-start", () => {
  if (!clipboardTimer) {
    lastClipboardText = clipboard.readText();
    clipboardTimer = setInterval(() => {
      const text = clipboard.readText();
      if (!text || text === lastClipboardText) return;
      lastClipboardText = text;
      const item = { id: crypto.randomUUID(), text: text.slice(0, 10_000), createdAt: Date.now() };
      clipboardItems.unshift(item);
      clipboardItems.length = Math.min(clipboardItems.length, 50);
      emit("ciiboardf:clipboard-item", item);
    }, 700);
  }
  return clipboardItems;
});
ipcMain.handle("ciiboardf:clipboard-monitor-stop", () => {
  clearInterval(clipboardTimer);
  clipboardTimer = undefined;
  return clipboardItems.length;
});
ipcMain.handle("ciiboardf:clipboard-clear", () => {
  clipboardItems.length = 0;
  return true;
});

ipcMain.handle("ciiboardf:app-version", () => app.getVersion());

ipcMain.handle("ciiboardf:window-action", async (event, action) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) return "dashboard";
  if (action === "keyboard-open" && islandMode) {
    islandExpanded = true;
    resizeIsland(420);
    emit("ciiboardf:window-mode", "island-keyboard");
    return "island-keyboard";
  }
  if (action === "keyboard-close" && islandMode) {
    resizeIsland(90);
    emit("ciiboardf:window-mode", "island-expanded");
    return "island-expanded";
  }
  if (action === "minimize") window.minimize();
  if (action === "maximize") window.isMaximized() ? window.unmaximize() : window.maximize();
  if (action === "close") window.close();
  if (action === "island") return toggleIslandMode();
  if (action === "island-expand") return setIslandExpanded(true);
  if (action === "island-collapse") return setIslandExpanded(false);
  if (action === "dashboard" && islandMode) return toggleIslandMode();
  return islandMode ? (islandExpanded ? "island-expanded" : "island") : "dashboard";
});

ipcMain.handle("ciiboardf:lan-start", () => getLan().start());
ipcMain.handle("ciiboardf:choose-audio", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Open local music",
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "Audio", extensions: ["mp3", "wav", "ogg", "m4a", "aac", "flac", "opus"] }]
  });
  if (result.canceled) return [];
  return result.filePaths.map(filePath => ({ name: path.basename(filePath), url: pathToFileURL(filePath).href }));
});
ipcMain.handle("ciiboardf:choose-lyrics", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Open synchronized lyrics",
    properties: ["openFile"],
    filters: [{ name: "LRC lyrics", extensions: ["lrc"] }]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  const stat = await fs.stat(result.filePaths[0]);
  if (stat.size > 1024 * 1024) throw new Error("Lyrics files must be smaller than 1 MB.");
  return { name: path.basename(result.filePaths[0]), text: await fs.readFile(result.filePaths[0], "utf8") };
});
ipcMain.handle("ciiboardf:open-bookmark", async (_event, target) => {
  if (typeof target !== "string") throw new TypeError("Invalid bookmark URL.");
  const url = new URL(target);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only web links can be opened from bookmarks.");
  await shell.openExternal(url.href);
  return true;
});
ipcMain.handle("ciiboardf:lan-devices", () => getLan().getDevices());
ipcMain.handle("ciiboardf:lan-send-text", (_event, deviceId, text) => getLan().sendText(deviceId, text));
ipcMain.handle("ciiboardf:lan-send-file", async (_event, deviceId) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose a file to send",
    properties: ["openFile"]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return getLan().sendFile(deviceId, result.filePaths[0]);
});
ipcMain.handle("ciiboardf:lan-send-dropped-file", (_event, deviceId, filePath) => {
  if (typeof filePath !== "string" || !path.isAbsolute(filePath)) throw new TypeError("Invalid dropped file.");
  return getLan().sendFile(deviceId, filePath);
});
ipcMain.handle("ciiboardf:lan-create-code", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose a file to share on your local network",
    properties: ["openFile"]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return getLan().createShareCode(result.filePaths[0]);
});
ipcMain.handle("ciiboardf:lan-download-code", async (_event, deviceId, code) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save shared file",
    defaultPath: path.join(app.getPath("downloads"), `ciiboardf-${code}`)
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  return getLan().downloadShareCode(deviceId, code, result.filePath);
});

ipcMain.handle("ciiboardf:capture-screen", async () => {
  const wasVisible = mainWindow?.isVisible();
  mainWindow?.hide();
  await delay(250);
  try {
    const display = screen.getPrimaryDisplay();
    const size = {
      width: Math.round(display.bounds.width * display.scaleFactor),
      height: Math.round(display.bounds.height * display.scaleFactor)
    };
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: size,
      fetchWindowIcons: false
    });
    const source = sources.find(item => item.display_id === String(display.id)) || sources[0];
    if (!source || source.thumbnail.isEmpty()) throw new Error("No display is available to capture.");
    return { dataUrl: source.thumbnail.toDataURL(), width: source.thumbnail.getSize().width, height: source.thumbnail.getSize().height };
  } finally {
    if (wasVisible && mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  }
});

ipcMain.handle("ciiboardf:capture-save", async (_event, dataUrl) => {
  if (typeof dataUrl !== "string" || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 30 * 1024 * 1024) {
    throw new TypeError("Invalid screenshot image.");
  }
  const image = nativeImage.createFromDataURL(dataUrl);
  if (image.isEmpty()) throw new Error("Could not encode the selected screen region.");
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save screenshot",
    defaultPath: path.join(app.getPath("pictures"), `Ciiboardf-${new Date().toISOString().replaceAll(":", "-")}.png`),
    filters: [{ name: "PNG image", extensions: ["png"] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  await fs.writeFile(result.filePath, image.toPNG());
  return { savedTo: result.filePath };
});

app.whenReady().then(() => {
  if (!hasSingleInstanceLock) return;
  app.setAppUserModelId("com.ciiboardf.desktop");
  createWindow();
  app.on("second-instance", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return createWindow();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("before-quit", () => {
  clearInterval(clipboardTimer);
  lanService?.stop().catch(error => console.error("Could not close the local sharing service:", error));
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
