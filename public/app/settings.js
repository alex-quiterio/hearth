// Hearth page script, part "settings": auto-allow, the look, auto-lock, shutdown, chat history. Served with the other parts as one /app.js (src/http/app-script.ts).
/* Auto-allow, three steps the button cycles through. Off: the card for anything outside the vault. Most: every tool runs
   without the card except Beeper changes, sends included. All: Beeper sends go through too; other Beeper changes
   (archive, edit, delete…) always ask. Off by default; each browser remembers its own choice ("1" was the old on).
   Stepping up mid-turn also allows the cards already waiting that the new step covers. */
const AUTO = {
  off: { label: "Auto-allow off", pressed: "false", title: "Your AI buddy asks before tools outside the vault. Click to let it run them without asking, Beeper changes still ask" },
  most: { label: "Auto-allow, Beeper asks", pressed: "mixed", title: "Your AI buddy runs every tool without asking, but asks before anything that changes Beeper, sends included, and before a shell command that runs code. Click to let those through too" },
  all: { label: "Auto-allow on", pressed: "true", title: "Your AI buddy runs every tool and sends Beeper messages without asking (other Beeper changes still ask). Click to turn it off" },
};
const savedAuto = store.get("hearth.autoAllow");
let autoAllow = savedAuto === "1" ? "all" : Object.hasOwn(AUTO, savedAuto ?? "") ? savedAuto : "off";
const RANK = { off: 0, most: 1, all: 2 };
const covers = (opensAt) => !!opensAt && autoAllow !== "off" && RANK[autoAllow] >= RANK[opensAt];
function showAutoAllow() {
  const b = $("#autoAllow"), a = AUTO[autoAllow];
  b.querySelector(".label").textContent = a.label;
  b.setAttribute("aria-label", a.label);
  b.title = a.title;
  b.setAttribute("aria-pressed", a.pressed);
}
showAutoAllow();
$("#autoAllow").onclick = () => {
  autoAllow = { off: "most", most: "all", all: "off" }[autoAllow];
  store.set("hearth.autoAllow", autoAllow);
  showAutoAllow();
  document.querySelectorAll("#log .perm[data-opens-at]").forEach((el) => { if (covers(el.dataset.opensAt)) $("[data-allow]", el)?.click(); });
};

/* Stop the server from the page. The launcher (Hearth.app) starts it again. */
$("#logout").onclick = () => $("#logoutForm").submit();

/* The look: Ink (the default) or Garden, picked at the foot of the menu and kept per browser.
   The head of the page sets it before the first paint; this keeps the buttons and the browser's bar in step. */
function setLook(name) {
  const root = document.documentElement;
  const ink = name !== "garden";
  if (ink) root.dataset.style = "ink"; else delete root.dataset.style;
  for (const b of document.querySelectorAll("#stylePick [data-look]")) {
    const on = b.dataset.look === (ink ? "ink" : "garden");
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  }
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = ink ? getComputedStyle(root).getPropertyValue("--bg").trim() : "#c4572e";
}
setLook(store.get("hearth.style"));
$("#stylePick").onclick = (e) => {
  const look = e.target.closest("[data-look]")?.dataset.look;
  if (!look) return;
  store.set("hearth.style", look);
  setLook(look);
};

/* Lock on its own after HEARTH_LOCK_AFTER seconds (30 by default) with no input, when a password is set. Never while Claude is
   working: locking would cut the reply off. A hidden tab's timers sleep, so check on return too.
   Off by default; each browser can turn it on, and the choice is remembered. */
const lockAfter = () => S?.lockAfter ?? 30;
let lastInput = Date.now();
let autoLock = store.get("hearth.autoLock") === "1";
function showAutoLock() {
  const b = $("#autoLock");
  b.innerHTML = `${icon("timer")}<span class="power-text"> Auto-lock ${autoLock ? "on" : "off"}</span>`;
  b.setAttribute("aria-label", autoLock ? "Auto-lock is on" : "Auto-lock is off");
  b.title = autoLock
    ? `Locks this browser after ${lockAfter()} seconds with no input. Click to turn it off`
    : "Auto-lock is off on this browser. Click to turn it on";
  b.setAttribute("aria-pressed", String(autoLock));
}
showAutoLock();
$("#autoLock").onclick = () => {
  autoLock = !autoLock;
  store.set("hearth.autoLock", autoLock ? "1" : "0");
  lastInput = Date.now();
  showAutoLock();
};
for (const ev of ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart"])
  addEventListener(ev, () => (lastInput = Date.now()), { passive: true, capture: true });
function lockIfIdle() {
  if (!S?.auth || !autoLock || stopped) return;
  if (running) return void (lastInput = Date.now());
  if (Date.now() - lastInput >= lockAfter() * 1000) $("#logoutForm").submit();
}
setInterval(lockIfIdle, 1000);
document.addEventListener("visibilitychange", lockIfIdle);

$("#shutdown").onclick = async () => {
  if (!confirm("Stop the Hearth server? Open Hearth.app to start it again.")) return;
  try { await fetch("/api/shutdown", { method: "POST" }); } catch {}
  stopped = true;
  clearTimeout(retry);
  events?.close();
  document.body.innerHTML = `<main class="stopped"><h1>Hearth is resting</h1>
    <p class="muted">The server is stopped. Open <strong>Hearth.app</strong> in Applications to light it again.</p>
    <p class="muted">Meanwhile, one small ember is still going:</p><div class="ember-slot"></div></main>`;
  window.emberGame?.($(".stopped .ember-slot"));
  document.title = "Hearth (stopped)";
};

/* ---------- history: previous conversations, read back from Claude Code's sessions ---------- */

const when = (ms) => {
  const d = new Date(ms), now = new Date();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Yesterday ${time}`;
  return d.toLocaleDateString([], { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) }) + ` ${time}`;
};

// A clock turning back for the list of past conversations; an arrow back to this one while it is open.
const ICON_HISTORY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4"/><path d="M12 7.5V12l3 2"/></svg>`;
const ICON_BACK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`;
function showHistoryIcon(open) {
  const b = $("#historyBtn");
  b.innerHTML = open ? ICON_BACK : ICON_HISTORY;
  b.title = open ? "Back to this conversation" : "Previous conversations";
  b.setAttribute("aria-label", b.title);
}

function showHistory(on) {
  $("#history").hidden = !on;
  $("#log").hidden = on;
  $("#historyBtn").setAttribute("aria-expanded", String(on));
  showHistoryIcon(on);
  if (on) loadHistory();
}

async function loadHistory() {
  const box = $("#history");
  box.innerHTML = `<p class="muted hist-empty">Reading past conversations…</p>`;
  let list = [];
  try { list = await (await fetch("/api/sessions")).json(); } catch {}
  if (!list.length) { box.innerHTML = `<p class="muted hist-empty">No previous conversations yet.</p>`; return; }
  box.innerHTML = list.map((x) => `
    <div class="hist-row${x.id === sessionId ? " current" : ""}" data-id="${esc(x.id)}">
      <button class="hist-open" data-id="${esc(x.id)}">
        <span class="hist-title">${esc(x.title)}</span>
        <span class="hist-meta muted">${esc(when(x.lastModified))}${x.firstPrompt && x.firstPrompt !== x.title ? ` · ${esc(x.firstPrompt.slice(0, 80))}` : ""}${x.id === sessionId ? " · open now" : ""}</span>
      </button>
      <button class="hist-del ghost" data-del="${esc(x.id)}" title="Delete this conversation" aria-label="Delete ${esc(x.title)}">✕</button>
    </div>`).join("");
}

/** cut: the message of a turn a reloaded page is about to replay; the transcript stops before it, so it shows once. */
async function openSession(id, cut) {
  if (running) { toast("Your AI buddy is still working. Stop the turn first."); return; }
  if (id === sessionId) { showHistory(false); return; }
  if ($(".msg", $("#log")) && !confirm("Open this conversation? The one in the panel stays in History.")) return;
  const res = await fetch(`/api/sessions/${encodeURIComponent(id)}`);
  const lines = res.ok ? await res.json() : null;
  if (!Array.isArray(lines) || !lines.length) { if (!cut) toast("That conversation could not be read back."); return; }
  if (cut) {
    const at = lines.findLastIndex((l) => l.kind === "user");
    if (at >= 0 && lines[at].text.trim() === cut.trim()) lines.splice(at);
  }
  showHistory(false);
  sessionId = id;
  proposal = null;
  bubble = null; bubbleText = "";
  $("#log").innerHTML = `<p class="muted hint">An earlier conversation. Write below to continue it.</p>`;
  for (const l of lines) {
    if (l.kind === "user") copyable(append("msg user", esc(l.text)), l.text);
    else if (l.kind === "assistant") copyable(append("msg assistant", light(l.text)), unmark(l.text));
    else { const [name, ...rest] = l.text.split(" · "); addStep(name, rest.join(" · ")); }
  }
  $("#chatStatus").textContent = "continuing";
}

/* Locking leaves the page through the login form. This tab remembers which conversation was open (its id, never its text)
   and opens it again after the password. A new tab starts fresh. */
const OPEN_KEY = "hearth.openSession";
addEventListener("pagehide", () => {
  try { sessionId ? sessionStorage.setItem(OPEN_KEY, sessionId) : sessionStorage.removeItem(OPEN_KEY); } catch {}
});
(() => {
  let id = null;
  try { id = sessionStorage.getItem(OPEN_KEY); } catch {}
  const run = rememberedRun();
  if (run) resumeRun(run).catch(() => {});
  else if (id) openSession(id).catch(() => {});
})();

$("#historyBtn").onclick = () => showHistory($("#history").hidden);
showHistoryIcon(false);
$("#history").addEventListener("click", async (e) => {
  const del = e.target.closest("[data-del]");
  if (del) {
    if (!confirm("Delete this conversation for good? It is removed from your AI buddy's history too.")) return;
    const id = del.dataset.del;
    await fetch(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (id === sessionId) { sessionId = null; $("#log").innerHTML = `<p class="muted hint">New conversation.</p>`; }
    loadHistory();
    return;
  }
  const open = e.target.closest(".hist-open");
  if (open) openSession(open.dataset.id);
});

