const appApi = window.ciiboardf;
const views = [...document.querySelectorAll(".view")];
const navItems = [...document.querySelectorAll(".nav-item[data-view]")];
let activeInput = null;
let chosenDevice = "Office PC";
let trackIndex = 0;
let elapsed = 70;
let playing = true;
let waterAmount = 1.2;
let toastTimer;

const tracks = [
  { title: "On My Way", artist: "Alan Walker · Sabrina Carpenter", duration: 216 },
  { title: "Faded", artist: "Alan Walker", duration: 212 },
  { title: "Alone", artist: "Alan Walker", duration: 192 }
];
const viewTitles = {
  now: "Now playing",
  clipboard: "Clipboard",
  notes: "Notes & To-do",
  bookmarks: "Bookmarks",
  friends: "Friends & stories",
  garden: "Garden"
};
const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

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
  button.addEventListener("click", () => appApi.windowAction(button.dataset.window));
});
appApi.appVersion().then(version => {
  document.getElementById("appVersion").textContent = version;
}).catch(() => showToast("Couldn't read app version."));

document.getElementById("themeToggle").addEventListener("click", event => {
  document.body.classList.toggle("light-mode");
  event.currentTarget.textContent = document.body.classList.contains("light-mode") ? "☾" : "☼";
});

function renderTrack() {
  const track = tracks[trackIndex];
  document.getElementById("trackTitle").textContent = track.title;
  document.getElementById("trackArtist").textContent = track.artist;
  document.getElementById("miniTitle").textContent = track.title;
  document.getElementById("currentTime").textContent = formatTime(elapsed);
  document.getElementById("duration").textContent = formatTime(track.duration);
  document.querySelector("#trackProgress i").style.width = `${elapsed / track.duration * 100}%`;
}
document.querySelectorAll("[data-track-step]").forEach(button => {
  button.addEventListener("click", () => {
    trackIndex = (trackIndex + Number(button.dataset.trackStep) + tracks.length) % tracks.length;
    elapsed = 0;
    renderTrack();
  });
});
function togglePlayback() {
  playing = !playing;
  document.getElementById("playButton").textContent = playing ? "Ⅱ" : "▶";
  document.getElementById("miniPlay").textContent = playing ? "Ⅱ" : "▶";
  document.getElementById("puff").classList.toggle("awake", playing);
}
document.getElementById("playButton").addEventListener("click", togglePlayback);
document.getElementById("miniPlay").addEventListener("click", togglePlayback);
window.setInterval(() => {
  if (!playing) return;
  elapsed = (elapsed + 1) % tracks[trackIndex].duration;
  renderTrack();
}, 1000);
document.getElementById("lyricsToggle").addEventListener("click", event => {
  const control = event.currentTarget.querySelector(".switch");
  control.classList.toggle("on");
  showToast(control.classList.contains("on") ? "Lyrics are visible on the island." : "Lyrics are hidden from the island.");
});

document.querySelectorAll("[data-agent]").forEach(button => {
  button.addEventListener("click", () => {
    const accepted = button.dataset.agent === "approve";
    document.getElementById("agentRequest").innerHTML = `<div class="agent-icon">${accepted ? "✓" : "×"}</div><div class="agent-copy"><b>${accepted ? "Command approved" : "Command rejected"}</b><span>auth-service · ${accepted ? "npm test is running" : "Request dismissed"}</span><code>npm test -- --watch=false</code></div>`;
    document.getElementById("agentButtons").remove();
    showToast(accepted ? "Command approved for this demo." : "Command request rejected.");
  });
});

document.querySelectorAll(".filter-pill").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter-pill").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    const category = button.textContent.trim().split(" ")[0];
    document.querySelectorAll(".clip-row").forEach(row => {
      row.hidden = category !== "All" && row.dataset.category !== category;
    });
  });
});
document.getElementById("clipSearch").addEventListener("input", event => {
  const query = event.target.value.toLowerCase();
  document.querySelectorAll(".clip-row").forEach(row => {
    row.hidden = !row.textContent.toLowerCase().includes(query);
  });
});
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
  showToast("Clipboard history cleared for this session.");
});
document.getElementById("pasteText").addEventListener("click", () => {
  const text = window.prompt("Add text to your clipboard history");
  if (!text?.trim()) return;
  const row = document.createElement("div");
  row.className = "clip-row";
  row.dataset.category = "Personal";
  const type = document.createElement("span");
  type.className = "clip-type text-type";
  type.textContent = "Aa";
  const copy = document.createElement("div");
  copy.className = "clip-copy";
  const title = document.createElement("b");
  title.textContent = text.trim();
  const info = document.createElement("small");
  info.textContent = "Text · Personal · just now";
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
    try { await appApi.writeClipboard(text.trim()); showToast("Copied to the Windows clipboard."); }
    catch { showToast("Couldn't copy this item."); }
  });
  row.append(type, copy, pin, copyButton);
  document.getElementById("clipList").prepend(row);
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
document.getElementById("todoList").addEventListener("change", refreshTaskCount);
document.getElementById("addTaskForm").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.getElementById("newTask");
  const text = input.value.trim();
  if (!text) return;
  const label = document.createElement("label");
  label.className = "todo-row";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  const check = document.createElement("span");
  check.className = "custom-check";
  const task = document.createElement("span");
  task.textContent = text;
  label.append(checkbox, check, task);
  document.getElementById("todoList").append(label);
  input.value = "";
  refreshTaskCount();
});

function addBookmark() {
  const name = window.prompt("Bookmark name");
  if (!name?.trim()) return;
  const card = document.createElement("button");
  card.className = "bookmark-card";
  const icon = document.createElement("span");
  icon.className = "bookmark-symbol purple";
  icon.textContent = "☆";
  const title = document.createElement("b");
  title.textContent = name.trim();
  const description = document.createElement("small");
  description.textContent = "Added just now · Pinned";
  card.append(icon, title, description);
  document.getElementById("bookmarkGrid").prepend(card);
  showToast("Bookmark added.");
}
document.getElementById("addBookmark").addEventListener("click", addBookmark);
document.getElementById("addBookmarkTile").addEventListener("click", addBookmark);

document.querySelectorAll("[data-friend]").forEach(button => {
  button.addEventListener("click", () => showToast(`Puff sticker sent to ${button.dataset.friend}.`));
});
document.getElementById("postStatus").addEventListener("click", () => {
  const input = document.getElementById("friendStatus");
  if (!input.value.trim()) {
    input.focus();
    showToast("Write a status first.");
    return;
  }
  showToast("Your status was shared with friends for 24 hours.");
  input.value = "";
});
const storyReply = document.getElementById("storyReply");
storyReply.addEventListener("input", () => {
  document.getElementById("replyCount").textContent = `${storyReply.value.length}/200`;
});
document.getElementById("storyReplyForm").addEventListener("submit", event => {
  event.preventDefault();
  const text = storyReply.value.trim();
  if (!text) return;
  const comment = document.createElement("div");
  const author = document.createElement("b");
  author.textContent = "You";
  const message = document.createElement("span");
  message.textContent = text;
  comment.append(author, message);
  document.querySelector(".story-comments").append(comment);
  storyReply.value = "";
  document.getElementById("replyCount").textContent = "0/200";
});

function waterPlant() {
  waterAmount = Math.min(2, Math.round((waterAmount + 0.2) * 10) / 10);
  const percent = `${waterAmount / 2 * 100}%`;
  document.getElementById("waterMeter").style.width = percent;
  document.getElementById("gardenMeter").style.width = percent;
  document.getElementById("waterAmount").textContent = waterAmount.toFixed(1);
  document.getElementById("gardenWater").textContent = waterAmount.toFixed(1);
  if (waterAmount >= 2) document.querySelector(".garden-large-plant").textContent = "🌸";
  showToast(waterAmount >= 2 ? "Your plant bloomed!" : "A little water, a little growth.");
}
document.getElementById("quickWater").addEventListener("click", waterPlant);
document.getElementById("waterGarden").addEventListener("click", waterPlant);

const shareModal = document.getElementById("shareModal");
function openShare() {
  shareModal.classList.add("open");
  shareModal.setAttribute("aria-hidden", "false");
}
function closeModal(id) {
  const modal = document.getElementById(id);
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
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
  const code = `${Math.floor(100 + Math.random() * 900)} ${Math.floor(100 + Math.random() * 900)}`;
  document.getElementById("shareCode").textContent = `Uploaded · ${code}`;
});
document.querySelectorAll("[data-device]").forEach(button => {
  button.addEventListener("click", () => {
    chosenDevice = button.dataset.device;
    document.querySelectorAll("[data-device]").forEach(device => device.classList.toggle("selected", device === button));
  });
});
document.getElementById("sendLan").addEventListener("click", () => {
  const message = document.getElementById("lanText").value.trim();
  if (!message) {
    document.getElementById("lanText").focus();
    showToast("Type a message to send over your local network.");
    return;
  }
  document.getElementById("lanResult").textContent = `Sent to ${chosenDevice} · Delivered`;
  document.getElementById("lanText").value = "";
});
document.getElementById("lanText").addEventListener("keydown", event => {
  if (event.key === "Enter") document.getElementById("sendLan").click();
});
document.getElementById("sendFriend").addEventListener("click", () => {
  document.getElementById("friendSendResult").textContent = "Sent to Lan · Delivered";
});

const captureModal = document.getElementById("captureModal");
document.getElementById("openCapture").addEventListener("click", () => {
  captureModal.classList.add("open");
  captureModal.setAttribute("aria-hidden", "false");
});
document.getElementById("annotationTool").addEventListener("click", event => {
  event.currentTarget.classList.toggle("annotating");
  event.currentTarget.textContent = event.currentTarget.classList.contains("annotating") ? "✎ Annotation ready" : "✎ Annotate";
});
document.getElementById("saveCapture").addEventListener("click", () => {
  closeModal("captureModal");
  showToast("Capture saved in this prototype.");
});

document.querySelectorAll("input:not([type=checkbox]),textarea").forEach(input => {
  input.addEventListener("focus", () => { activeInput = input; });
  input.addEventListener("click", () => { activeInput = input; });
});
const virtualKeyboard = document.getElementById("virtualKeyboard");
function toggleKeyboard(force) {
  const shouldOpen = force ?? !virtualKeyboard.classList.contains("open");
  virtualKeyboard.classList.toggle("open", shouldOpen);
  virtualKeyboard.setAttribute("aria-hidden", String(!shouldOpen));
}
document.getElementById("toggleKeyboard").addEventListener("click", () => toggleKeyboard());
document.getElementById("toolbarKeyboard").addEventListener("click", () => toggleKeyboard());
document.getElementById("closeKeyboard").addEventListener("click", () => toggleKeyboard(false));
document.querySelectorAll(".key-row button").forEach(key => {
  key.addEventListener("mousedown", event => event.preventDefault());
  key.addEventListener("click", () => {
    if (!activeInput || activeInput.disabled || activeInput.readOnly) return;
    const start = activeInput.selectionStart ?? activeInput.value.length;
    const end = activeInput.selectionEnd ?? start;
    const label = key.textContent.trim();
    if (label === "⌫") {
      if (start === end && start > 0) activeInput.setRangeText("", start - 1, end, "end");
      else activeInput.setRangeText("", start, end, "end");
    } else if (label === "Space") activeInput.setRangeText(" ", start, end, "end");
    else if (!["⇧", "123", "🌐", "Enter"].includes(label)) activeInput.setRangeText(label, start, end, "end");
    activeInput.dispatchEvent(new Event("input", { bubbles: true }));
    activeInput.focus();
  });
});

document.addEventListener("dragover", event => {
  event.preventDefault();
});
document.addEventListener("drop", event => {
  event.preventDefault();
  const file = event.dataTransfer?.files?.[0];
  const text = event.dataTransfer?.getData("text/plain");
  if (!file && !text) return;
  openShare();
  document.getElementById("dropHeading").textContent = file ? `Ready to share: ${file.name}` : `Ready to share: “${text.slice(0, 60)}”`;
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
