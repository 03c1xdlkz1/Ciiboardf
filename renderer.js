const appApi = window.ciiboardf;
const views = [...document.querySelectorAll(".view")];
const navItems = [...document.querySelectorAll(".nav-item[data-view]")];
let activeInput = null;
let currentWindowMode = "dashboard";
let chosenDeviceId = "";
let trackIndex = -1;
let waterAmount = 1.2;
let toastTimer;
let devicePollTimer;
let clipboardMonitoring = false;
let droppedFile = null;
let captureDataUrl = "";
let captureRect = null;
let captureOrigin = null;
let selectingCapture = false;
let annotating = false;
let drawingAnnotation = false;
let shuffleEnabled = false;
let repeatEnabled = false;
let lyricLines = [];
let currentFilter = "All";
let bookmarkData = [];
const tracks = [];
const audioPlayer = new Audio();
audioPlayer.preload = "metadata";
let audioContext;
let audioAnalyser;
let audioFrequencies;

const viewTitles = {
  now: "Now playing",
  clipboard: "Clipboard",
  notes: "Notes & To-do",
  bookmarks: "Bookmarks",
  friends: "Friends & stories",
  garden: "Garden"
};
const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const localDay = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
document.getElementById("dateStamp").textContent = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2300);
}

function openView(name) {
  if (!viewTitles[name]) return;
  views.forEach(view => view.classList.toggle("active", view.id === `view-${name}`));
  navItems.forEach(item => item.classList.toggle("active", item.dataset.view === name));
  document.getElementById("currentSection").textContent = viewTitles[name];
}

document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => openView(button.dataset.view));
});
document.querySelectorAll("[data-open-view]").forEach(button => {
  button.addEventListener("click", () => openView(button.dataset.openView));
});

document.querySelectorAll("[data-window]").forEach(button => {
  button.addEventListener("click", async () => {
    try {
      const mode = await appApi.windowAction(button.dataset.window);
      if (mode) setWindowMode(mode);
    } catch (error) {
      showToast(`Window action failed: ${error.message}`);
    }
  });
});
function setWindowMode(mode) {
  currentWindowMode = mode;
  const inIsland = mode === "island" || mode === "island-expanded" || mode === "island-keyboard";
  const expanded = mode === "island-expanded" || mode === "island-keyboard";
  document.documentElement.classList.toggle("island-mode", inIsland);
  document.body.classList.toggle("island-mode", inIsland);
  document.body.classList.toggle("island-expanded", expanded);
  document.body.classList.toggle("keyboard-mode", mode === "island-keyboard");
  const expandButton = document.getElementById("toggleIslandExpanded");
  expandButton.textContent = expanded ? "⌃" : "⌄";
  expandButton.setAttribute("aria-expanded", String(expanded));
  expandButton.setAttribute("aria-label", expanded ? "Collapse island" : "Expand island");
}
const floatingIsland = document.getElementById("floatingIsland");
document.getElementById("toggleIsland").addEventListener("click", async () => {
  try { setWindowMode(await appApi.windowAction("island")); }
  catch (error) { showToast(`Couldn't open floating island: ${error.message}`); }
});
document.getElementById("toggleIslandExpanded").addEventListener("click", async () => {
  try {
    setWindowMode(await appApi.windowAction(currentWindowMode === "island" ? "island-expand" : "island-collapse"));
  } catch (error) {
    showToast(`Couldn't resize floating island: ${error.message}`);
  }
});
let islandCollapseTimer;
let islandPointerInside = false;
function scheduleIslandCollapse() {
  clearTimeout(islandCollapseTimer);
  islandCollapseTimer = setTimeout(() => {
    if (floatingIsland.matches(":hover") || currentWindowMode !== "island-expanded") return;
    appApi.windowAction("island-collapse").then(setWindowMode).catch(error => showToast(`Couldn't collapse floating island: ${error.message}`));
  }, 900);
}
floatingIsland.addEventListener("pointerenter", () => {
  islandPointerInside = true;
  clearTimeout(islandCollapseTimer);
  if (currentWindowMode !== "island") return;
  appApi.windowAction("island-expand").then(mode => {
    setWindowMode(mode);
    if (!islandPointerInside) scheduleIslandCollapse();
  }).catch(error => showToast(`Couldn't expand floating island: ${error.message}`));
});
floatingIsland.addEventListener("pointerleave", () => {
  islandPointerInside = false;
  if (currentWindowMode === "island" || currentWindowMode === "island-expanded") scheduleIslandCollapse();
});
document.getElementById("expandIsland").addEventListener("click", async () => {
  virtualKeyboard.classList.remove("open");
  virtualKeyboard.setAttribute("aria-hidden", "true");
  try { setWindowMode(await appApi.windowAction("dashboard")); }
  catch (error) { showToast(`Couldn't restore Ciiboardf: ${error.message}`); }
});
appApi.onWindowMode(setWindowMode);
appApi.appVersion().then(version => {
  document.getElementById("appVersion").textContent = version;
}).catch(() => showToast("Couldn't read app version."));

document.getElementById("themeToggle").addEventListener("click", event => {
  document.body.classList.toggle("light-mode");
  event.currentTarget.textContent = document.body.classList.contains("light-mode") ? "☾" : "☼";
  localStorage.setItem("ciiboardf-theme", document.body.classList.contains("light-mode") ? "light" : "dark");
});
if (localStorage.getItem("ciiboardf-theme") === "light") {
  document.body.classList.add("light-mode");
  document.getElementById("themeToggle").textContent = "☾";
}
const audioTheme = document.getElementById("visualizerTheme");
const islandSkin = document.getElementById("islandSkin");
audioTheme.value = localStorage.getItem("ciiboardf-audio-theme") || "neon";
islandSkin.value = localStorage.getItem("ciiboardf-island-skin") || "crystal";
floatingIsland.dataset.theme = audioTheme.value;
floatingIsland.dataset.skin = islandSkin.value;
audioTheme.addEventListener("change", () => {
  floatingIsland.dataset.theme = audioTheme.value;
  localStorage.setItem("ciiboardf-audio-theme", audioTheme.value);
});
islandSkin.addEventListener("change", () => {
  floatingIsland.dataset.skin = islandSkin.value;
  localStorage.setItem("ciiboardf-island-skin", islandSkin.value);
});
document.getElementById("systemStatus").addEventListener("click", () => {
  showToast("Ciiboardf is running locally. LAN sharing starts only when you open Share.");
});
document.getElementById("profileButton").addEventListener("click", () => {
  showToast("Local profile preview. Account sync is not configured in this build.");
});

function renderTrack() {
  const track = tracks[trackIndex];
  if (!track) return;
  document.getElementById("trackTitle").textContent = track.name;
  document.getElementById("trackArtist").textContent = "Local audio · This device";
  document.getElementById("miniTitle").textContent = track.name;
  document.getElementById("floatingTitle").textContent = track.name;
  document.getElementById("currentTime").textContent = formatTime(Math.floor(audioPlayer.currentTime || 0));
  document.getElementById("duration").textContent = formatTime(Number.isFinite(audioPlayer.duration) ? Math.floor(audioPlayer.duration) : 0);
  document.querySelector("#trackProgress i").style.width = Number.isFinite(audioPlayer.duration) && audioPlayer.duration
    ? `${audioPlayer.currentTime / audioPlayer.duration * 100}%`
    : "0%";
  document.getElementById("audioStatus").textContent = audioPlayer.paused ? "♪ Ready to play · Local file" : "♪ Playing from this device";
  document.getElementById("playButton").textContent = audioPlayer.paused ? "▶" : "Ⅱ";
  document.getElementById("miniPlay").textContent = audioPlayer.paused ? "▶" : "Ⅱ";
  document.getElementById("floatingPlay").textContent = audioPlayer.paused ? "▶" : "Ⅱ";
  document.getElementById("puff").classList.toggle("awake", !audioPlayer.paused);
  renderLyrics();
}
async function loadLocalTracks() {
  try {
    if (!audioContext && window.AudioContext) {
      audioContext = new AudioContext();
      audioAnalyser = audioContext.createAnalyser();
      audioAnalyser.fftSize = 128;
      audioFrequencies = new Uint8Array(audioAnalyser.frequencyBinCount);
      audioContext.createMediaElementSource(audioPlayer).connect(audioAnalyser);
      audioAnalyser.connect(audioContext.destination);
    }
    if (audioContext?.state === "suspended") await audioContext.resume();
    const chosen = await appApi.chooseAudio();
    if (!chosen.length) return;
    tracks.splice(0, tracks.length, ...chosen);
    trackIndex = 0;
    lyricLines = [];
    document.getElementById("lyricStatus").textContent = "ON-DEVICE AUDIO";
    document.getElementById("lyricsLines").textContent = "Load a matching .lrc file to sync lyrics.";
    audioPlayer.src = tracks[0].url;
    audioPlayer.load();
    renderTrack();
    try {
      await audioPlayer.play();
    } catch (error) {
      showToast(`Couldn't play this audio file: ${error.message}`);
    }
  } catch (error) {
    showToast(`Couldn't open audio: ${error.message}`);
  }
}
async function togglePlayback() {
  if (trackIndex < 0) return loadLocalTracks();
  if (audioPlayer.paused) {
    try { await audioPlayer.play(); }
    catch (error) { showToast(`Playback failed: ${error.message}`); }
  } else audioPlayer.pause();
  renderTrack();
}
function stepTrack(direction) {
  if (!tracks.length) return showToast("Open a local audio file first.");
  trackIndex = shuffleEnabled && tracks.length > 1
    ? (trackIndex + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length
    : (trackIndex + direction + tracks.length) % tracks.length;
  lyricLines = [];
  document.getElementById("lyricStatus").textContent = "ON-DEVICE AUDIO";
  document.getElementById("lyricsLines").textContent = "Load a matching .lrc file to sync lyrics.";
  audioPlayer.src = tracks[trackIndex].url;
  audioPlayer.load();
  audioPlayer.play().catch(error => showToast(`Playback failed: ${error.message}`));
  renderTrack();
}
document.getElementById("openTrack").addEventListener("click", loadLocalTracks);
document.querySelectorAll("[data-track-step]").forEach(button => {
  button.addEventListener("click", () => stepTrack(Number(button.dataset.trackStep)));
});
document.getElementById("playButton").addEventListener("click", togglePlayback);
document.getElementById("miniPlay").addEventListener("click", togglePlayback);
document.getElementById("floatingPlay").addEventListener("click", togglePlayback);
audioPlayer.addEventListener("timeupdate", renderTrack);
audioPlayer.addEventListener("loadedmetadata", renderTrack);
audioPlayer.addEventListener("play", renderTrack);
audioPlayer.addEventListener("pause", renderTrack);
audioPlayer.addEventListener("ended", () => tracks.length > 1 ? stepTrack(1) : renderTrack());
window.setInterval(() => {
  if (!audioAnalyser) return;
  audioAnalyser.getByteFrequencyData(audioFrequencies);
  document.querySelectorAll(".equalizer").forEach(equalizer => {
    [...equalizer.children].forEach((bar, index) => {
      const level = audioPlayer.paused ? 2 : 2 + audioFrequencies[[2, 5, 10, 18][index]] / 25;
      bar.style.setProperty("--eq-level", `${level}px`);
    });
  });
}, 60);
document.getElementById("shuffleButton").addEventListener("click", event => {
  shuffleEnabled = !shuffleEnabled;
  event.currentTarget.classList.toggle("control-active", shuffleEnabled);
  showToast(shuffleEnabled ? "Shuffle enabled." : "Shuffle disabled.");
});
document.getElementById("repeatButton").addEventListener("click", event => {
  repeatEnabled = !repeatEnabled;
  audioPlayer.loop = repeatEnabled;
  event.currentTarget.classList.toggle("control-active", repeatEnabled);
  showToast(repeatEnabled ? "Repeat enabled." : "Repeat disabled.");
});
document.getElementById("trackProgress").addEventListener("click", event => {
  if (!Number.isFinite(audioPlayer.duration) || !audioPlayer.duration) return;
  const bounds = event.currentTarget.getBoundingClientRect();
  audioPlayer.currentTime = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)) * audioPlayer.duration;
});
document.getElementById("loadLyrics").addEventListener("click", async () => {
  try {
    const result = await appApi.chooseLyrics();
    if (!result) return;
    lyricLines = result.text.split(/\r?\n/).flatMap(line => {
      const matches = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
      const text = line.replace(/\[[^\]]+\]/g, "").trim();
      if (!text || !matches.length) return [];
      return matches.map(match => ({
        time: Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] || 0}`),
        text
      }));
    }).sort((a, b) => a.time - b.time);
    if (!lyricLines.length) {
      showToast("No timestamped LRC lyric lines found.");
      return;
    }
    document.getElementById("lyricStatus").textContent = result.name;
    renderLyrics();
  } catch (error) {
    showToast(`Couldn't load lyrics: ${error.message}`);
  }
});
function renderLyrics() {
  if (!lyricLines.length) {
    document.getElementById("floatingLyrics").textContent = "Load a local .lrc file for synced lyrics";
    return;
  }
  const activeIndex = lyricLines.findLastIndex(line => line.time <= (audioPlayer.currentTime || 0));
  document.getElementById("floatingLyrics").textContent = activeIndex >= 0 ? lyricLines[activeIndex].text : lyricLines[0].text;
  const start = Math.max(0, activeIndex - 1);
  const lines = lyricLines.slice(start, start + 4);
  const container = document.getElementById("lyricsLines");
  container.replaceChildren();
  lines.forEach((line, index) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = line.text;
    if (start + index === activeIndex) paragraph.classList.add("lyric-current");
    container.append(paragraph);
  });
}
document.getElementById("lyricsToggle").addEventListener("click", event => {
  const control = event.currentTarget.querySelector(".switch");
  control.classList.toggle("on");
  document.querySelector(".floating-island").classList.toggle("show-lyrics", control.classList.contains("on"));
  showToast(control.classList.contains("on") ? "Lyrics are visible on the island." : "Lyrics are hidden from the island.");
});
document.querySelectorAll(".more-button").forEach(button => {
  button.addEventListener("click", () => showToast("There are no additional options for this panel yet."));
});

document.querySelectorAll("[data-agent]").forEach(button => {
  button.addEventListener("click", () => {
    const accepted = button.dataset.agent === "approve";
    document.getElementById("agentRequest").innerHTML = `<div class="agent-icon">${accepted ? "✓" : "×"}</div><div class="agent-copy"><b>${accepted ? "Approval recorded" : "Command rejected"}</b><span>auth-service · ${accepted ? "This preview does not execute commands" : "Request dismissed"}</span><code>npm test -- --watch=false</code></div>`;
    document.getElementById("agentButtons").remove();
    showToast(accepted ? "Approval recorded. No command was executed." : "Command request rejected.");
  });
});

document.querySelectorAll(".filter-pill").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter-pill").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    currentFilter = button.textContent.trim().split(" ")[0];
    filterClipboard();
  });
});
document.getElementById("clipSearch").addEventListener("input", event => {
  filterClipboard(event.target.value);
});
function filterClipboard(query = document.getElementById("clipSearch").value) {
  const search = query.toLowerCase();
  document.querySelectorAll(".clip-row").forEach(row => {
    row.hidden = (currentFilter !== "All" && row.dataset.category !== currentFilter)
      || !row.textContent.toLowerCase().includes(search);
  });
}
function updateClipboardCount() {
  document.querySelector(".nav-count").textContent = document.querySelectorAll(".clip-row").length;
  document.querySelector(".filter-pill.active span")?.replaceChildren(document.createTextNode(String(document.querySelectorAll(".clip-row:not([hidden])").length)));
}
document.querySelectorAll(".copy-button").forEach(button => {
  button.addEventListener("click", async () => {
    try {
      await appApi.writeClipboard(button.dataset.copy);
      showToast("Copied to the Windows clipboard.");
    } catch {
      showToast("Couldn't copy this item.");
    }
  });
});
document.querySelectorAll(".pin-button").forEach(button => {
  button.addEventListener("click", () => {
    button.classList.toggle("pinned");
    button.textContent = button.classList.contains("pinned") ? "★" : "☆";
    showToast(button.classList.contains("pinned") ? "Pinned clipboard item." : "Unpinned clipboard item.");
  });
});
document.getElementById("clearClipboard").addEventListener("click", () => {
  document.getElementById("clipList").replaceChildren();
  appApi.clipboardClear().catch(() => showToast("Couldn't clear clipboard history."));
  updateClipboardCount();
  showToast("Clipboard history cleared for this session.");
});

function addClipboardText(item, prepend = true) {
  const row = document.createElement("div");
  row.className = "clip-row";
  row.dataset.category = "Personal";
  const type = document.createElement("span");
  type.className = "clip-type text-type";
  type.textContent = "Aa";
  const copy = document.createElement("div");
  copy.className = "clip-copy";
  const title = document.createElement("b");
  title.textContent = item.text;
  const info = document.createElement("small");
  info.textContent = `Text · Clipboard history · ${new Date(item.createdAt).toLocaleTimeString()}`;
  copy.append(title, info);
  const pin = document.createElement("button");
  pin.className = "pin-button";
  pin.textContent = "☆";
  pin.addEventListener("click", () => {
    pin.classList.toggle("pinned");
    pin.textContent = pin.classList.contains("pinned") ? "★" : "☆";
  });
  const copyButton = document.createElement("button");
  copyButton.className = "copy-button";
  copyButton.textContent = "Copy";
  copyButton.addEventListener("click", async () => {
    try { await appApi.writeClipboard(item.text); showToast("Copied to the Windows clipboard."); }
    catch { showToast("Couldn't copy this item."); }
  });
  row.append(type, copy, pin, copyButton);
  const list = document.getElementById("clipList");
  if (prepend) list.prepend(row);
  else list.append(row);
  filterClipboard();
  updateClipboardCount();
}

document.getElementById("clipboardMonitor").addEventListener("click", async event => {
  try {
    if (clipboardMonitoring) {
      await appApi.clipboardMonitorStop();
      clipboardMonitoring = false;
      event.currentTarget.textContent = "Enable history";
      showToast("Clipboard history paused.");
    } else {
      const history = await appApi.clipboardMonitorStart();
      clipboardMonitoring = true;
      event.currentTarget.textContent = "Pause history";
      document.querySelector(".clipboard-footer>span").textContent = "Clipboard text is kept in memory until the app closes";
      document.getElementById("clipList").replaceChildren();
      [...history].reverse().forEach(item => addClipboardText(item, false));
      showToast("Clipboard history enabled. Text only; kept in memory.");
    }
  } catch (error) {
    showToast(`Couldn't change clipboard history: ${error.message}`);
  }
});
appApi.onClipboardItem(item => {
  if (clipboardMonitoring) addClipboardText(item);
});
document.getElementById("pasteText").addEventListener("click", () => {
  const text = window.prompt("Add text to your clipboard history");
  if (!text?.trim()) return;
  addClipboardText({ text: text.trim(), createdAt: Date.now() });
  showToast("Text added to clipboard.");
});

const noteText = document.getElementById("noteText");
try {
  noteText.value = localStorage.getItem("ciiboardf-note") || "";
} catch {
  document.getElementById("noteSaveState").textContent = "Session only";
}
function updateNote() {
  document.getElementById("noteCharacters").textContent = `${noteText.value.length} characters`;
  try {
    localStorage.setItem("ciiboardf-note", noteText.value);
    document.getElementById("noteSaveState").textContent = "● Saved locally";
  } catch {
    document.getElementById("noteSaveState").textContent = "● Couldn't save";
  }
}
noteText.addEventListener("input", updateNote);
updateNote();

function refreshTaskCount() {
  const checkboxes = [...document.querySelectorAll("#todoList input[type=checkbox]")];
  const completed = checkboxes.filter(input => input.checked).length;
  document.getElementById("taskCount").textContent = `${completed} / ${checkboxes.length} done`;
  checkboxes.forEach(input => input.closest(".todo-row").classList.toggle("complete", input.checked));
}
function saveTasks() {
  const tasks = [...document.querySelectorAll("#todoList .todo-row")].map(row => ({
    text: row.lastElementChild.textContent,
    done: row.querySelector("input").checked
  }));
  try { localStorage.setItem("ciiboardf-tasks", JSON.stringify(tasks)); }
  catch { showToast("Couldn't save your to-do list on this device."); }
}
function createTaskRow(text, done = false) {
  const label = document.createElement("label");
  label.className = "todo-row";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = done;
  const check = document.createElement("span");
  check.className = "custom-check";
  const task = document.createElement("span");
  task.textContent = text;
  label.append(checkbox, check, task);
  return label;
}
try {
  const storedTasks = JSON.parse(localStorage.getItem("ciiboardf-tasks") || "null");
  if (Array.isArray(storedTasks)) {
    const list = document.getElementById("todoList");
    list.replaceChildren(...storedTasks.filter(task => typeof task.text === "string").map(task => createTaskRow(task.text, Boolean(task.done))));
  }
} catch {
  showToast("Couldn't read the saved to-do list.");
}
document.getElementById("todoList").addEventListener("change", () => {
  refreshTaskCount();
  saveTasks();
});
refreshTaskCount();
document.getElementById("addTaskForm").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.getElementById("newTask");
  const text = input.value.trim();
  if (!text) return;
  document.getElementById("todoList").append(createTaskRow(text));
  input.value = "";
  refreshTaskCount();
  saveTasks();
});

function renderBookmark(bookmark, prepend = true) {
  const card = document.createElement("button");
  card.className = "bookmark-card";
  card.dataset.url = bookmark.url;
  const icon = document.createElement("span");
  icon.className = "bookmark-symbol purple";
  icon.textContent = "☆";
  const title = document.createElement("b");
  title.textContent = bookmark.name;
  const description = document.createElement("small");
  description.textContent = bookmark.url;
  card.append(icon, title, description);
  if (prepend) document.getElementById("bookmarkGrid").prepend(card);
  else document.getElementById("bookmarkGrid").insertBefore(card, document.getElementById("addBookmarkTile"));
}
function loadBookmarks() {
  try {
    const stored = JSON.parse(localStorage.getItem("ciiboardf-bookmarks") || "[]");
    if (!Array.isArray(stored)) return;
    bookmarkData = stored.filter(item => typeof item.name === "string" && typeof item.url === "string");
    bookmarkData.forEach(bookmark => renderBookmark(bookmark, false));
  } catch {
    showToast("Couldn't read saved bookmarks.");
  }
}
function addBookmark() {
  const urlInput = window.prompt("Website URL to bookmark (http or https)");
  if (!urlInput?.trim()) return;
  let url;
  try {
    url = new URL(urlInput.trim());
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only web links can be bookmarked.");
  } catch (error) {
    showToast(error.message === "Only web links can be bookmarked." ? error.message : "Enter a valid http or https URL.");
    return;
  }
  const name = window.prompt("Bookmark name", url.hostname);
  if (!name?.trim()) return;
  const bookmark = { name: name.trim(), url: url.href };
  bookmarkData.push(bookmark);
  renderBookmark(bookmark);
  try { localStorage.setItem("ciiboardf-bookmarks", JSON.stringify(bookmarkData)); }
  catch { showToast("Couldn't save this bookmark on the device."); }
  showToast("Bookmark saved. Click it to open in your browser.");
}
loadBookmarks();
document.getElementById("bookmarkGrid").addEventListener("click", event => {
  const card = event.target.closest(".bookmark-card");
  if (!card || card.classList.contains("add-bookmark-card")) return;
  if (!card.dataset.url) {
    showToast("This is an example bookmark. Add your own web link to open it.");
    return;
  }
  appApi.openBookmark(card.dataset.url).catch(error => showToast(`Couldn't open bookmark: ${error.message}`));
});
document.getElementById("addBookmark").addEventListener("click", addBookmark);
document.getElementById("addBookmarkTile").addEventListener("click", addBookmark);

document.getElementById("friendRows").addEventListener("click", event => {
  const button = event.target.closest("[data-friend]");
  if (button) showToast(`Puff preview for ${button.dataset.friend}. Friend delivery needs an account service.`);
});
const friendStatus = document.getElementById("friendStatus");
try { friendStatus.value = localStorage.getItem("ciiboardf-status") || ""; }
catch { showToast("Couldn't load the saved local status."); }
document.getElementById("postStatus").addEventListener("click", () => {
  try {
    localStorage.setItem("ciiboardf-status", friendStatus.value.trim());
    showToast(friendStatus.value.trim() ? "Status saved on this device." : "Local status cleared.");
  } catch {
    showToast("Couldn't save the status on this device.");
  }
});
document.getElementById("friendsStatusButton").addEventListener("click", () => {
  showToast("Sample friends are shown. No account or social service is connected.");
});
document.getElementById("addFriend").addEventListener("click", () => {
  const name = window.prompt("Add a local contact name");
  if (!name?.trim()) return;
  const contact = name.trim().slice(0, 40);
  const row = document.createElement("div");
  row.className = "friend-row";
  const avatar = document.createElement("span");
  avatar.className = "friend-avatar avatar-khoa";
  avatar.textContent = contact.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
  const details = document.createElement("div");
  const label = document.createElement("b");
  label.textContent = contact;
  const status = document.createElement("small");
  status.textContent = "Local contact · offline";
  details.append(label, status);
  const sticker = document.createElement("button");
  sticker.className = "friend-action";
  sticker.dataset.friend = contact;
  sticker.textContent = "Preview Puff";
  row.append(avatar, details, sticker);
  document.getElementById("friendRows").append(row);
  const contacts = JSON.parse(localStorage.getItem("ciiboardf-contacts") || "[]");
  contacts.push(contact);
  localStorage.setItem("ciiboardf-contacts", JSON.stringify(contacts));
  document.getElementById("friendCount").textContent = `${4 + contacts.length} local`;
});
try {
  const contacts = JSON.parse(localStorage.getItem("ciiboardf-contacts") || "[]");
  contacts.filter(name => typeof name === "string").forEach(contact => {
    const row = document.createElement("div");
    row.className = "friend-row";
    const avatar = document.createElement("span");
    avatar.className = "friend-avatar avatar-khoa";
    avatar.textContent = contact.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase();
    const details = document.createElement("div");
    const label = document.createElement("b");
    label.textContent = contact;
    const status = document.createElement("small");
    status.textContent = "Local contact · offline";
    details.append(label, status);
    const sticker = document.createElement("button");
    sticker.className = "friend-action";
    sticker.dataset.friend = contact;
    sticker.textContent = "Preview Puff";
    row.append(avatar, details, sticker);
    document.getElementById("friendRows").append(row);
  });
  if (contacts.length) document.getElementById("friendCount").textContent = `${4 + contacts.length} local`;
} catch {
  showToast("Couldn't load local contacts.");
}
document.getElementById("viewStory").addEventListener("click", event => {
  const story = event.currentTarget.closest(".story-panel");
  const expanded = story.classList.toggle("story-expanded");
  event.currentTarget.textContent = expanded ? "Close" : "View";
  showToast(expanded ? "Opened Lan's sample story." : "Closed story.");
});
const storyReply = document.getElementById("storyReply");
function appendStoryComment(authorText, messageText) {
  const comment = document.createElement("div");
  const author = document.createElement("b");
  author.textContent = authorText;
  const message = document.createElement("span");
  message.textContent = messageText;
  comment.append(author, message);
  document.querySelector(".story-comments").append(comment);
}
try {
  const storedComments = JSON.parse(localStorage.getItem("ciiboardf-story-comments") || "[]");
  if (Array.isArray(storedComments)) storedComments
    .filter(item => typeof item === "string")
    .forEach(text => appendStoryComment("You", text));
} catch {
  showToast("Couldn't load local story comments.");
}
storyReply.addEventListener("input", () => {
  document.getElementById("replyCount").textContent = `${storyReply.value.length}/200`;
});
document.getElementById("storyReplyForm").addEventListener("submit", event => {
  event.preventDefault();
  const text = storyReply.value.trim();
  if (!text) return;
  appendStoryComment("You", text);
  try {
    const stored = JSON.parse(localStorage.getItem("ciiboardf-story-comments") || "[]");
    const comments = Array.isArray(stored) ? stored : [];
    comments.push(text);
    localStorage.setItem("ciiboardf-story-comments", JSON.stringify(comments.slice(-50)));
  } catch {
    showToast("Comment added for this session, but couldn't save it.");
  }
  storyReply.value = "";
  document.getElementById("replyCount").textContent = "0/200";
});

function waterPlant() {
  waterAmount = Math.min(2, Math.round((waterAmount + 0.2) * 10) / 10);
  try { localStorage.setItem("ciiboardf-garden", JSON.stringify({ day: localDay(), amount: waterAmount })); }
  catch { showToast("Couldn't save garden progress on this device."); }
  renderWaterAmount();
  showToast(waterAmount >= 2 ? "Your plant bloomed!" : "A little water, a little growth.");
}
function renderWaterAmount() {
  const percent = `${waterAmount / 2 * 100}%`;
  document.getElementById("waterMeter").style.width = percent;
  document.getElementById("gardenMeter").style.width = percent;
  document.getElementById("waterAmount").textContent = waterAmount.toFixed(1);
  document.getElementById("gardenWater").textContent = waterAmount.toFixed(1);
  if (waterAmount >= 2) document.querySelector(".garden-large-plant").textContent = "🌸";
  document.querySelector(".garden-date").textContent = `TODAY · ${waterAmount.toFixed(1)} L WATER`;
}
try {
  const garden = JSON.parse(localStorage.getItem("ciiboardf-garden") || "null");
  if (garden?.day === localDay() && Number.isFinite(garden.amount)) {
    waterAmount = Math.max(0, Math.min(2, garden.amount));
  }
} catch { showToast("Couldn't load garden progress."); }
renderWaterAmount();
document.getElementById("quickWater").addEventListener("click", waterPlant);
document.getElementById("waterGarden").addEventListener("click", waterPlant);

const shareModal = document.getElementById("shareModal");
function renderLanDevices(devices) {
  const list = document.getElementById("deviceList");
  const codeSelect = document.getElementById("codeDevice");
  const friendSelect = document.getElementById("friendDevice");
  const priorSelection = chosenDeviceId;
  list.replaceChildren();
  codeSelect.replaceChildren(new Option("Nearby device…", ""));
  friendSelect.replaceChildren(new Option("Nearby device…", ""));
  if (!devices.length) {
    const empty = document.createElement("span");
    empty.className = "device-empty";
    empty.textContent = "No other Ciiboardf devices found. Open Ciiboardf on another device on this network.";
    list.append(empty);
    chosenDeviceId = "";
    return;
  }
  devices.forEach(device => {
    const button = document.createElement("button");
    button.dataset.deviceId = device.id;
    const status = document.createElement("span");
    status.textContent = "Available";
    button.append(document.createTextNode(device.name), status);
    button.classList.toggle("selected", device.id === priorSelection);
    button.addEventListener("click", () => selectLanDevice(device.id));
    list.append(button);
    codeSelect.add(new Option(device.name, device.id));
    friendSelect.add(new Option(device.name, device.id));
  });
  if (!devices.some(device => device.id === priorSelection)) selectLanDevice(devices[0].id);
  else codeSelect.value = priorSelection;
}

function selectLanDevice(deviceId) {
  chosenDeviceId = deviceId;
  document.querySelectorAll("#deviceList [data-device-id]").forEach(button => {
    button.classList.toggle("selected", button.dataset.deviceId === deviceId);
  });
  document.getElementById("codeDevice").value = deviceId;
  document.getElementById("friendDevice").value = deviceId;
}

async function refreshLanDevices() {
  try { renderLanDevices(await appApi.lanDevices()); }
  catch (error) { showToast(`Local network discovery failed: ${error.message}`); }
}

async function openShare() {
  shareModal.classList.add("open");
  shareModal.setAttribute("aria-hidden", "false");
  document.getElementById("dropHeading").textContent = "Drop files or text to share";
  try {
    const result = await appApi.lanStart();
    renderLanDevices(result.devices);
    await refreshLanDevices();
    window.clearInterval(devicePollTimer);
    devicePollTimer = window.setInterval(refreshLanDevices, 3000);
  } catch (error) {
    document.getElementById("deviceList").textContent = `Couldn't start local sharing: ${error.message}`;
    showToast(`Local sharing couldn't start: ${error.message}`);
  }
}
function closeModal(id) {
  const modal = document.getElementById(id);
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  if (id === "shareModal") {
    window.clearInterval(devicePollTimer);
    devicePollTimer = undefined;
  }
}
document.getElementById("openDrop").addEventListener("click", openShare);
document.getElementById("toolbarShare").addEventListener("click", openShare);
document.getElementById("quickShare").addEventListener("click", openShare);
document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => closeModal(button.dataset.close));
});
document.querySelectorAll(".modal-backdrop").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) closeModal(modal.id);
  });
});
document.getElementById("createCode").addEventListener("click", () => {
  appApi.lanCreateCode().then(result => {
    if (result.canceled) return;
    document.getElementById("shareCode").textContent = `${result.code} · ${result.name} · 10 min`;
    showToast("Share code active on this LAN for 10 minutes.");
  }).catch(error => showToast(`Couldn't create a share code: ${error.message}`));
});
document.getElementById("downloadCode").addEventListener("click", () => {
  const deviceId = document.getElementById("codeDevice").value;
  const code = document.getElementById("receiveCode").value.trim();
  if (!deviceId || !/^\d{6}$/.test(code)) {
    showToast("Choose a nearby device and enter a six-digit code.");
    return;
  }
  appApi.lanDownloadCode(deviceId, code).then(result => {
    if (!result.canceled) showToast(`File saved to ${result.savedTo}`);
  }).catch(error => showToast(`Couldn't receive the file: ${error.message}`));
});
document.getElementById("sendLan").addEventListener("click", async () => {
  const message = document.getElementById("lanText").value.trim();
  if (!chosenDeviceId) {
    showToast("No Ciiboardf device is available on this network.");
    return;
  }
  if (!message) {
    document.getElementById("lanText").focus();
    showToast("Type a message to send over your local network.");
    return;
  }
  try {
    const result = await appApi.lanSendText(chosenDeviceId, message);
    document.getElementById("lanResult").textContent = `Delivered to ${result.device}`;
    document.getElementById("lanText").value = "";
  } catch (error) {
    document.getElementById("lanResult").textContent = error.message;
    showToast(`LAN message failed: ${error.message}`);
  }
});
document.getElementById("lanText").addEventListener("keydown", event => {
  if (event.key === "Enter") document.getElementById("sendLan").click();
});
document.getElementById("sendLanFile").addEventListener("click", async () => {
  if (!chosenDeviceId) {
    showToast("No Ciiboardf device is available on this network.");
    return;
  }
  try {
    const result = droppedFile
      ? await appApi.lanSendDroppedFile(chosenDeviceId, droppedFile)
      : await appApi.lanSendFile(chosenDeviceId);
    if (!result.canceled) {
      document.getElementById("lanResult").textContent = `Delivered ${formatBytes(result.size)} to ${result.device}`;
      showToast(`File delivered to ${result.device}.`);
      droppedFile = null;
      document.getElementById("sendLanFile").textContent = "Choose & send file";
    }
  } catch (error) {
    document.getElementById("lanResult").textContent = error.message;
    showToast(`LAN file transfer failed: ${error.message}`);
  }
});
document.getElementById("sendFriend").addEventListener("click", () => {
  const deviceId = document.getElementById("friendDevice").value;
  const message = document.getElementById("friendMessage").value.trim();
  if (!deviceId || !message) {
    showToast("Choose a nearby Ciiboardf device and enter a message.");
    return;
  }
  appApi.lanSendText(deviceId, message).then(result => {
    document.getElementById("friendSendResult").textContent = `Delivered to ${result.device}`;
    document.getElementById("friendMessage").value = "";
  }).catch(error => {
    document.getElementById("friendSendResult").textContent = error.message;
    showToast(`Message delivery failed: ${error.message}`);
  });
});

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
appApi.onLanMessage(({ text, from }) => showToast(`LAN message from ${from}: ${text.slice(0, 60)}`));
appApi.onLanFile(({ fileName, size, savedTo }) => showToast(`Received ${fileName} (${formatBytes(size)}) · ${savedTo}`));

const captureModal = document.getElementById("captureModal");
async function openCapture() {
  captureDataUrl = "";
  captureRect = null;
  captureOrigin = null;
  annotating = false;
  drawingAnnotation = false;
  document.getElementById("annotationTool").classList.remove("annotating");
  document.getElementById("annotationTool").textContent = "✎ Draw annotation";
  document.getElementById("annotationCanvas").classList.remove("annotating");
  document.getElementById("annotationCanvas").getContext("2d").clearRect(
    0,
    0,
    document.getElementById("annotationCanvas").width,
    document.getElementById("annotationCanvas").height
  );
  document.getElementById("captureRect").hidden = true;
  document.getElementById("captureLoading").hidden = false;
  document.getElementById("desktopPreview").classList.remove("ready");
  captureModal.classList.add("open");
  captureModal.setAttribute("aria-hidden", "false");
  try {
    const capture = await appApi.captureScreen();
    captureDataUrl = capture.dataUrl;
    const preview = document.getElementById("desktopPreview");
    preview.onload = () => {
      preview.classList.add("ready");
      document.getElementById("captureLoading").hidden = true;
      const canvas = document.getElementById("annotationCanvas");
      const imageBounds = preview.getBoundingClientRect();
      const parentBounds = document.getElementById("captureCanvas").getBoundingClientRect();
      canvas.width = Math.round(imageBounds.width);
      canvas.height = Math.round(imageBounds.height);
      canvas.style.left = `${imageBounds.left - parentBounds.left}px`;
      canvas.style.top = `${imageBounds.top - parentBounds.top}px`;
      canvas.style.width = `${imageBounds.width}px`;
      canvas.style.height = `${imageBounds.height}px`;
    };
    preview.src = capture.dataUrl;
  } catch (error) {
    document.getElementById("captureLoading").textContent = `Screen capture failed: ${error.message}`;
    showToast(`Screen capture failed: ${error.message}`);
  }
}
document.getElementById("openCapture").addEventListener("click", openCapture);

function imagePosition(event) {
  const bounds = document.getElementById("desktopPreview").getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(bounds.width, event.clientX - bounds.left)),
    y: Math.max(0, Math.min(bounds.height, event.clientY - bounds.top))
  };
}
const preview = document.getElementById("desktopPreview");
preview.addEventListener("pointerdown", event => {
  if (annotating) return;
  selectingCapture = true;
  captureOrigin = imagePosition(event);
  captureRect = { x: captureOrigin.x, y: captureOrigin.y, width: 0, height: 0 };
  document.getElementById("captureRect").hidden = false;
  preview.setPointerCapture(event.pointerId);
});
preview.addEventListener("pointermove", event => {
  if (!selectingCapture || !captureRect) return;
  const point = imagePosition(event);
  captureRect.x = Math.min(captureOrigin.x, point.x);
  captureRect.y = Math.min(captureOrigin.y, point.y);
  captureRect.width = Math.abs(point.x - captureOrigin.x);
  captureRect.height = Math.abs(point.y - captureOrigin.y);
  const imageBounds = preview.getBoundingClientRect();
  const parentBounds = document.getElementById("captureCanvas").getBoundingClientRect();
  const selection = document.getElementById("captureRect");
  selection.style.left = `${imageBounds.left - parentBounds.left + captureRect.x}px`;
  selection.style.top = `${imageBounds.top - parentBounds.top + captureRect.y}px`;
  selection.style.width = `${captureRect.width}px`;
  selection.style.height = `${captureRect.height}px`;
  const scaleX = preview.naturalWidth / imageBounds.width;
  const scaleY = preview.naturalHeight / imageBounds.height;
  document.getElementById("captureSize").textContent = `${Math.round(captureRect.width * scaleX)} × ${Math.round(captureRect.height * scaleY)}`;
});
preview.addEventListener("pointerup", () => {
  selectingCapture = false;
  if (captureRect && (captureRect.width < 5 || captureRect.height < 5)) {
    captureRect = null;
    document.getElementById("captureRect").hidden = true;
  }
});

const annotationCanvas = document.getElementById("annotationCanvas");
annotationCanvas.addEventListener("pointerdown", event => {
  if (!annotating) return;
  drawingAnnotation = true;
  annotationCanvas.setPointerCapture(event.pointerId);
  const bounds = annotationCanvas.getBoundingClientRect();
  const context = annotationCanvas.getContext("2d");
  context.beginPath();
  context.moveTo(event.clientX - bounds.left, event.clientY - bounds.top);
});
annotationCanvas.addEventListener("pointermove", event => {
  if (!drawingAnnotation) return;
  const bounds = annotationCanvas.getBoundingClientRect();
  const context = annotationCanvas.getContext("2d");
  context.lineTo(event.clientX - bounds.left, event.clientY - bounds.top);
  context.strokeStyle = "#ffdc72";
  context.lineWidth = 3;
  context.lineCap = "round";
  context.stroke();
});
annotationCanvas.addEventListener("pointerup", () => { drawingAnnotation = false; });
document.getElementById("annotationTool").addEventListener("click", event => {
  annotating = !annotating;
  event.currentTarget.classList.toggle("annotating", annotating);
  event.currentTarget.textContent = annotating ? "✎ Draw on preview" : "✎ Draw annotation";
  annotationCanvas.classList.toggle("annotating", annotating);
});
document.getElementById("saveCapture").addEventListener("click", async () => {
  if (!captureDataUrl || !captureRect || captureRect.width < 5 || captureRect.height < 5) {
    showToast("Drag on the screen preview to select an area first.");
    return;
  }
  const source = document.getElementById("desktopPreview");
  const scaleX = source.naturalWidth / source.clientWidth;
  const scaleY = source.naturalHeight / source.clientHeight;
  const crop = {
    x: Math.round(captureRect.x * scaleX),
    y: Math.round(captureRect.y * scaleY),
    width: Math.max(1, Math.round(captureRect.width * scaleX)),
    height: Math.max(1, Math.round(captureRect.height * scaleY))
  };
  const canvas = document.createElement("canvas");
  canvas.width = crop.width;
  canvas.height = crop.height;
  const context = canvas.getContext("2d");
  context.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  context.drawImage(annotationCanvas, captureRect.x, captureRect.y, captureRect.width, captureRect.height, 0, 0, crop.width, crop.height);
  try {
    const result = await appApi.saveCapture(canvas.toDataURL("image/png"));
    if (result.canceled) return;
    closeModal("captureModal");
    showToast(`Screenshot saved to ${result.savedTo}`);
  } catch (error) {
    showToast(`Couldn't save screenshot: ${error.message}`);
  }
});

document.querySelectorAll("input:not([type=checkbox]),textarea").forEach(input => {
  input.addEventListener("focus", () => { activeInput = input; });
  input.addEventListener("click", () => { activeInput = input; });
});
const virtualKeyboard = document.getElementById("virtualKeyboard");
let keyboardShift = false;
let keyboardNumbers = false;
let keyboardLanguage = "EN";
function toggleKeyboard(force) {
  const shouldOpen = force ?? !virtualKeyboard.classList.contains("open");
  virtualKeyboard.classList.toggle("open", shouldOpen);
  virtualKeyboard.setAttribute("aria-hidden", String(!shouldOpen));
  if (currentWindowMode.startsWith("island")) {
    appApi.windowAction(shouldOpen ? "keyboard-open" : "keyboard-close").then(setWindowMode).catch(error => showToast(`Keyboard window failed: ${error.message}`));
  }
}
document.getElementById("toggleKeyboard").addEventListener("click", () => toggleKeyboard());
document.getElementById("toolbarKeyboard").addEventListener("click", () => toggleKeyboard());
document.getElementById("closeKeyboard").addEventListener("click", () => toggleKeyboard(false));
const floatingInput = document.getElementById("floatingInput");
floatingInput.addEventListener("focus", () => { activeInput = floatingInput; });
floatingInput.addEventListener("input", () => { activeInput = floatingInput; });
floatingInput.addEventListener("keydown", event => {
  if (event.key !== "Enter" || !floatingInput.value.trim()) return;
  const existing = localStorage.getItem("ciiboardf-note") || "";
  const note = `${existing}${existing ? "\n" : ""}${floatingInput.value.trim()}`;
  try {
    localStorage.setItem("ciiboardf-note", note);
    noteText.value = note;
    updateNote();
    floatingInput.value = "";
    showToast("Added to your local note.");
  } catch {
    showToast("Couldn't save this note on the device.");
  }
});
document.getElementById("floatingKeyboard").addEventListener("click", () => toggleKeyboard());
document.querySelectorAll(".key-row button").forEach(key => {
  key.addEventListener("mousedown", event => event.preventDefault());
  key.addEventListener("click", () => {
    const special = key.dataset.key;
    if (special === "shift") {
      keyboardShift = !keyboardShift;
      key.classList.toggle("control-active", keyboardShift);
      updateKeyboardLabels();
      return;
    }
    if (special === "numbers") {
      keyboardNumbers = !keyboardNumbers;
      updateKeyboardLabels();
      return;
    }
    if (special === "language") {
      keyboardLanguage = keyboardLanguage === "EN" ? "VI" : "EN";
      document.getElementById("keyboardLanguage").textContent = keyboardLanguage;
      document.getElementById("vietnameseKeys").classList.toggle("open", keyboardLanguage === "VI");
      showToast(`Virtual keyboard layout: ${keyboardLanguage}`);
      return;
    }
    if (!activeInput || activeInput.disabled || activeInput.readOnly) {
      showToast("Select a text field first.");
      return;
    }
    const start = activeInput.selectionStart ?? activeInput.value.length;
    const end = activeInput.selectionEnd ?? start;
    if (special === "backspace") {
      if (start === end && start > 0) activeInput.setRangeText("", start - 1, end, "end");
      else activeInput.setRangeText("", start, end, "end");
    } else if (special === "space") activeInput.setRangeText(" ", start, end, "end");
    else if (special === "enter") {
      if (activeInput instanceof HTMLTextAreaElement) activeInput.setRangeText("\n", start, end, "end");
      else activeInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    } else if (key.dataset.letter) {
      const character = key.dataset.letter;
      const value = keyboardNumbers ? key.textContent.trim() : character;
      activeInput.setRangeText(keyboardShift ? value.toLocaleUpperCase() : value, start, end, "end");
      keyboardShift = false;
      updateKeyboardLabels();
    }
    activeInput.dispatchEvent(new Event("input", { bubbles: true }));
    activeInput.focus();
  });
});
const accentCharacters = "ă ắ ằ ẳ ẵ ặ â ấ ầ ẩ ẫ ậ đ ê é è ẻ ẽ ẹ ế ề ể ễ ệ ô ố ồ ổ ỗ ộ ơ ớ ờ ở ỡ ợ ư ứ ừ ử ữ ự á à ả ã ạ í ì ỉ ĩ ị ó ò ỏ õ ọ ú ù ủ ũ ụ ý ỳ ỷ ỹ ỵ";
accentCharacters.split(" ").forEach(character => {
  const key = document.createElement("button");
  key.type = "button";
  key.textContent = character;
  key.addEventListener("mousedown", event => event.preventDefault());
  key.addEventListener("click", () => insertVirtualText(character));
  document.getElementById("vietnameseKeys").append(key);
});
function insertVirtualText(text) {
  if (!activeInput || activeInput.disabled || activeInput.readOnly) return;
  const start = activeInput.selectionStart ?? activeInput.value.length;
  const end = activeInput.selectionEnd ?? start;
  activeInput.setRangeText(keyboardShift ? text.toLocaleUpperCase() : text, start, end, "end");
  keyboardShift = false;
  activeInput.dispatchEvent(new Event("input", { bubbles: true }));
  activeInput.focus();
  updateKeyboardLabels();
}
function updateKeyboardLabels() {
  const numbers = ["1","2","3","4","5","6","7","8","9","0"];
  document.querySelectorAll("[data-letter]").forEach((key, index) => {
    const character = key.dataset.letter;
    const number = index < 10 ? numbers[index] : index < 19 ? ["@","#","$","%","&","-","+","(",")"][index - 10] : ["=","/","?",".",",",";"][index - 19];
    key.textContent = keyboardNumbers ? (number || character) : keyboardShift ? character.toUpperCase() : character;
  });
}

document.addEventListener("dragover", event => {
  event.preventDefault();
});
document.addEventListener("drop", event => {
  event.preventDefault();
  const file = event.dataTransfer?.files?.[0];
  const text = event.dataTransfer?.getData("text/plain");
  if (!file && !text) return;
  openShare().then(() => {
    if (file) {
      droppedFile = file;
      document.getElementById("dropHeading").textContent = `Ready to send ${file.name} over your local network`;
      document.getElementById("sendLanFile").textContent = `Send ${file.name}`;
    } else {
      document.getElementById("dropHeading").textContent = `Ready to send: “${text.slice(0, 60)}”`;
      document.getElementById("lanText").value = text;
    }
  });
});
document.addEventListener("keydown", event => {
  if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "k") {
    event.preventDefault();
    toggleKeyboard();
  }
  if (event.key === "Escape") {
    closeModal("shareModal");
    closeModal("captureModal");
    toggleKeyboard(false);
  }
});
