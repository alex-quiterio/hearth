// Hearth page script, part "chat": the chat drawer, the log, the work line and the queue. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- chat drawer: collapse to a rail ---------- */

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
function setCollapsed(on) {
  document.body.classList.toggle("chat-collapsed", on);
  store.set("hearth.chatCollapsed", on ? "1" : "0");
}
setCollapsed(store.get("hearth.chatCollapsed") === "1");
$("#collapseChat").onclick = () => setCollapsed(true);
$("#rail").onclick = () => setCollapsed(false);
document.addEventListener("keydown", (e) => {
  if (e.key !== "\\" || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest("input,textarea,select,[contenteditable]") || $("#sheet").open) return;
  e.preventDefault();
  setCollapsed(!document.body.classList.contains("chat-collapsed"));
});
let waitingPermissions = 0;
function updateRailDot() {
  const dot = $("#railDot");
  dot.hidden = !(running || waitingPermissions);
  dot.classList.toggle("ask", waitingPermissions > 0);
  $("#rail").title = waitingPermissions ? "Your AI buddy is waiting for your approval" : running ? "Your AI buddy is working" : "Open the conversation (\\)";
}

/* ---------- chat ---------- */

let sessionId = null;
let running = false;
// This tab's turn in flight, so Stop ends it and not another tab's.
let runId = null;
let bubble = null;
let bubbleText = "";

function scrollLog() { const l = $("#log"); l.scrollTop = l.scrollHeight; }

/* Copy: a small button at the foot of each message that puts its text, as written, on the clipboard. */
const ICON_COPY = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>`;
const ICON_COPIED = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
function copyable(el, text) {
  el.dataset.copy = text;
  el.insertAdjacentHTML("beforeend", `<div class="msg-foot"><button type="button" class="copy" data-copy-msg title="Copy" aria-label="Copy this message">${ICON_COPY}</button></div>`);
  return el;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  // Without a secure context (plain http off this Mac) the clipboard API is missing: fall back to a hidden textarea.
  const t = Object.assign(document.createElement("textarea"), { value: text });
  t.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(t); t.select();
  const ok = document.execCommand("copy");
  t.remove();
  return ok;
}
$("#log").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copy-msg]");
  if (!b) return;
  const ok = await copyText(b.closest(".msg").dataset.copy ?? "");
  b.innerHTML = ok ? ICON_COPIED : ICON_COPY;
  b.title = ok ? "Copied" : "Could not copy";
  b.classList.toggle("done", ok);
  clearTimeout(b._t);
  b._t = setTimeout(() => { b.innerHTML = ICON_COPY; b.title = "Copy"; b.classList.remove("done"); }, 1500);
});

function append(cls, html) {
  $(".hint", $("#log"))?.remove();
  const el = document.createElement("div");
  el.className = cls;
  el.innerHTML = html;
  $("#log").appendChild(el);
  if (work) $("#log").appendChild(work);
  if (queueEl) $("#log").appendChild(queueEl);
  scrollLog();
  return el;
}

/* Tool calls fold into one collapsed "N steps" row per stretch between replies; click to see them. */
function addStep(name, detail = "") {
  const log = $("#log");
  let last = log.lastElementChild;
  while (last && (last === work || last === queueEl)) last = last.previousElementSibling;
  const box = last?.classList.contains("steps") ? last : append("steps", `<details><summary></summary><div class="steps-list"></div></details>`);
  const row = document.createElement("div");
  row.className = "tool";
  row.innerHTML = `↳ ${esc(name)}${detail ? ` · ${esc(detail)}` : ""}`;
  $(".steps-list", box).appendChild(row);
  const n = $(".steps-list", box).children.length;
  $("summary", box).innerHTML = `${n} step${n === 1 ? "" : "s"} <span class="muted">· ${esc(name)}</span>`;
  scrollLog();
}

/* A reply that ends in [[confirm]] is a yes or no question: the marker is hidden and Yes / No buttons follow the turn.
   While it streams, a half-written marker at the end is hidden too. */
const CONFIRM = /\s*\[\[confirm\]\]\s*$/;
const unmark = (t) => t.replace(CONFIRM, "").replace(/\s*\[\[[a-z]{0,7}\]?$/, "");

function light(text) {
  // Escape first, then a little markdown: bold, italics, bullets, paragraphs.
  const blocks = esc(unmark(text)).split(/\n{2,}/);
  return blocks.map((b) => {
    const lines = b.split("\n");
    if (lines.every((l) => /^\s*([-*]|\d+\.)\s/.test(l)))
      return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*([-*]|\d+\.)\s/, ""))}</li>`).join("")}</ul>`;
    return `<p>${lines.map(inline).join("<br>")}</p>`;
  }).join("");
}
const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>").replace(/`([^`]+)`/g, "<code>$1</code>");

/* The working row: always the last thing in the log while a turn runs, so it is never
   ambiguous whether Claude is still going. Ember, what it is doing, and for how long. */
let work = null, workText = "Thinking", workStart = 0, workTimer = null;
const BASE_TITLE = document.title;

function renderWork() {
  if (!work) return;
  const secs = Math.floor((Date.now() - workStart) / 1000);
  const t = secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, "0")}s`;
  const asking = waitingPermissions > 0;
  work.classList.toggle("asking", asking);
  $(".work-text", work).textContent = asking ? "Waiting for your approval" : `${workText}…`;
  $(".work-time", work).textContent = t;
  const status = asking ? "waiting for you" : `${workText.toLowerCase()} · ${t}`;
  $("#chatStatus").textContent = status;
  document.title = `${asking ? "◆ Approve" : "● " + workText} · ${BASE_TITLE}`;
  const fab = $("#openChat");
  if (fab) setFab(fab, asking ? "ask" : "chat", asking ? "Approve in Conversation" : `AI buddy is ${workText.toLowerCase()}…`);
}
function showWork() {
  if (!work) {
    work = document.createElement("div");
    work.className = "working";
    work.setAttribute("role", "status");
    work.setAttribute("aria-live", "polite");
    work.innerHTML = `<span class="ember" aria-hidden="true"><i></i><i></i><i></i></span><span class="work-text"></span><span class="work-time muted"></span>`;
  }
  $("#log").appendChild(work); // move to the bottom
  if (queueEl) $("#log").appendChild(queueEl);
  renderWork();
  scrollLog();
}
// The phone's conversation button is an icon; what it means goes in its label. It glows while Claude works.
function setFab(fab, name, label) { fab.innerHTML = icon(name); fab.title = label; fab.setAttribute("aria-label", label); }
function setActivity(text) { workText = text; renderWork(); }

function setRunning(on, status = "") {
  running = on;
  $("#stop").hidden = !on;
  $("#send").textContent = on ? "Queue" : "Send";
  document.body.classList.toggle("claude-working", on);
  clearInterval(workTimer);
  if (on) {
    workStart = Date.now(); workText = "Thinking";
    showWork();
    workTimer = setInterval(renderWork, 1000);
  } else {
    work?.remove(); work = null;
    document.title = BASE_TITLE;
    const fab = $("#openChat"); if (fab) setFab(fab, "chat", "Conversation");
    $("#chatStatus").textContent = status || (sessionId ? "listening" : "");
  }
  updateRailDot();
  syncProposal();
}

/* Messages written while Claude works wait here and go out together when the turn ends.
   After Stop they return to the input instead, so nothing is sent he did not mean to. */
let queue = [];
let queueEl = null;
let stopAsked = false;

function renderQueue() {
  if (!queue.length) { queueEl?.remove(); queueEl = null; return; }
  if (!queueEl) { queueEl = document.createElement("div"); queueEl.className = "queue"; }
  queueEl.innerHTML = queue.map((m, i) => `<div class="msg user queued"><span class="queued-text">${esc(m)}</span>
    <div class="queued-meta">Queued · <button type="button" class="linkish" data-unqueue="${i}">remove</button></div></div>`).join("");
  queueEl.querySelectorAll("[data-unqueue]").forEach((b) => (b.onclick = () => { queue.splice(+b.dataset.unqueue, 1); renderQueue(); }));
  $("#log").appendChild(queueEl);
  scrollLog();
}

function flushQueue() {
  if (!queue.length) return;
  const parts = queue;
  queue = []; renderQueue();
  if (stopAsked) {
    const text = parts.join("\n\n");
    const box = $("#input");
    box.value = box.value.trim() ? `${text}\n\n${box.value}` : text;
    box.focus();
    return;
  }
  if (parts.length === 1) { send(parts[0]); return; }
  // Several lines written while it worked are one thought in pieces: each shows as he wrote it, and
  // they go out as one message that asks for one reply, not an answer to each in turn.
  for (const m of parts) copyable(append("msg user", esc(m)), m);
  send(`[I wrote these ${parts.length} messages while you were working. Read them all first and answer them together, in one reply; don't take them one by one.]\n\n${parts.map((m) => `> ${m.replace(/\n/g, "\n> ")}`).join("\n\n")}`, true);
}

