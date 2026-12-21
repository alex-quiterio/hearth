// Hearth page script, part "send": proposals, sending a turn and handling its events. Served with the other parts as one /app.js (src/http/app-script.ts).
/* Buttons never send on their own: they propose a prompt, and Alex confirms where it goes.
   One wrong click must not replace the conversation he is in. */
let proposal = null;
const hasThread = () => !!sessionId || !!$(".msg", $("#log"));

/** A fresh conversation's model: the one an action names (`model:` in Hearth.md), else the picker's saved choice. */
function useModel(model) {
  const pick = $("#model"), want = model || store.get("hearth.model") || "opus";
  if ([...pick.options].some((o) => o.value === want)) pick.value = want;
}

function startNew(prompt, model) {
  openChat();
  if (!$("#history").hidden) showHistory(false);
  proposal?.remove();
  const thread = hasThread();
  proposal = append("proposal", `
    <div class="proposal-head"><strong>Send this to your AI buddy?</strong>
      <span class="muted">${thread ? "You are in a conversation." : "Edit it first if you like."}${model ? ` A new conversation runs on ${esc(model)}.` : ""}</span></div>
    <textarea rows="2" aria-label="Prompt to send"></textarea>
    <div class="chat-buttons">
      <button type="button" class="ghost" data-cancel>Cancel</button>
      ${thread ? `<button type="button" class="ghost" data-here>Send in this conversation</button>` : ""}
      <button type="button" class="primary" data-new>${thread ? "Start new conversation" : "Send"}</button>
    </div>
    <p class="muted proposal-note" hidden>Your AI buddy is still working. You can send when the turn ends.</p>`);
  const card = proposal;
  const box = $("textarea", card);
  box.value = prompt;
  box.style.height = Math.min(160, box.scrollHeight + 4) + "px";
  const go = (fresh) => {
    const text = box.value.trim();
    if (!text || running) return;
    card.remove(); proposal = null;
    if (fresh) { sessionId = null; $("#log").innerHTML = ""; useModel(model); }
    send(text);
  };
  const cancel = () => { card.remove(); proposal = null; };
  $("[data-new]", card).onclick = () => go(true);
  $("[data-here]", card)?.addEventListener("click", () => go(false));
  $("[data-cancel]", card).onclick = cancel;
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); cancel(); }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(true); }
  });
  syncProposal();
  box.focus();
}

/** While a turn runs, a waiting proposal can be read and edited but not sent. */
function syncProposal() {
  if (!proposal) return;
  proposal.querySelectorAll("[data-new],[data-here]").forEach((b) => (b.disabled = running));
  $(".proposal-note", proposal).hidden = !running;
}

/* A turn that failed or ended without a word gets a Retry under it, which sends the same message again.
   After Stop it does not: stopping was the point. */
let retryEl = null;
let replied = false;
let failed = false;

function offerRetry(message) {
  retryEl = append("retry", `<span class="muted">${failed ? "That did not go through." : "No reply came back."}</span>
    <button type="button" class="ghost">Retry</button>`);
  $("button", retryEl).onclick = () => send(message, true);
}

/* Yes / No under a reply that asked one. A press answers with that word; typing an answer instead takes the buttons away.
   They only answer Claude: a Beeper change it then makes still meets the Allow card unless Auto-allow covers it. */
let confirmEl = null;
let asked = false;

function offerConfirm() {
  confirmEl = append("confirm", `<div class="chat-buttons"><button type="button" class="ghost" data-no>No</button><button type="button" class="primary" data-yes>Yes</button></div>`);
  // send() takes the buttons away and shows the word as his message.
  $("[data-yes]", confirmEl).onclick = () => running || send("Yes");
  $("[data-no]", confirmEl).onclick = () => running || send("No");
}

/* Each tab remembers its turn in flight (its run id, never its words beyond the message it sent), so a reload
   follows the same turn again instead of losing the reply. Cleared when the turn's end arrives. */
const RUN_KEY = "hearth.run";
const rememberRun = (run) => { try { run ? sessionStorage.setItem(RUN_KEY, JSON.stringify(run)) : sessionStorage.removeItem(RUN_KEY); } catch {} };
function rememberedRun() { try { return JSON.parse(sessionStorage.getItem(RUN_KEY) || "null"); } catch { return null; } }
// True while a reloaded page replays what already came, until the server says "live": cards then are not auto-answered.
let replaying = false;
let interrupted = false;

async function send(message, again = false) {
  if (!message.trim()) return;
  if (running) { queue.push(message.trim()); renderQueue(); return; }
  if (!again) copyable(append("msg user", esc(message)), message);
  // randomUUID only exists on https or localhost; a phone on plain http gets the fallback.
  runId = crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  rememberRun({ runId, sessionId, message });
  await streamTurn(message, () => fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, runId, ...(sessionId && { sessionId }), ...($("#model").value && { model: $("#model").value }), ...(autoAllow !== "off" && { autoAllow }) }),
  }));
}

/** After a reload: the conversation as it was, then the turn that was in flight, from its first event. */
async function resumeRun(run) {
  const res = await fetch(`/api/chat/${encodeURIComponent(run.runId)}`).catch(() => null);
  if (!res?.ok) { rememberRun(null); if (run.sessionId) await openSession(run.sessionId).catch(() => {}); return; }
  if (run.sessionId) await openSession(run.sessionId, run.message).catch(() => {});
  sessionId = run.sessionId || sessionId;
  runId = run.runId;
  replaying = true;
  await streamTurn(run.message, async () => res);
}

async function streamTurn(message, open) {
  stopAsked = false;
  retryEl?.remove(); retryEl = null;
  confirmEl?.remove(); confirmEl = null;
  replied = failed = asked = interrupted = false;
  bubble = null; bubbleText = "";
  setRunning(true);
  try {
    const res = await open();
    if (!res.ok || !res.body) throw new Error(`${res.status} ${await res.text()}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
        if (data) { try { handle(JSON.parse(data)); } catch (e) { console.warn(e, data); } }
      }
    }
  } catch (e) {
    failed = true;
    append("msg error", esc(e.message));
  } finally {
    replaying = false;
    waitingPermissions = 0;
    setRunning(false);
    if (interrupted) offerContinue();
    else if ((failed || !replied) && !stopAsked) offerRetry(message);
    else if (asked && !stopAsked && !queue.length) offerConfirm();
    flushQueue();
  }
}

/* The server restarted mid-reply: what had arrived stays, and Continue asks the same conversation to carry on. */
function offerContinue() {
  retryEl = append("retry", `<span class="muted">Hearth restarted in the middle of this reply. What had arrived is above.</span>
    <button type="button" class="ghost">Continue</button>`);
  $("button", retryEl).onclick = () => send("Hearth restarted while you were replying, so your last answer was cut off. Carry on from where you stopped.");
}

function handle(ev) {
  switch (ev.type) {
    // The turn's own message, which a page that just sent it already shows.
    case "turn": if (replaying) copyable(append("msg user", esc(ev.message)), ev.message); break;
    case "live": replaying = false; break;
    case "end": rememberRun(null); break;
    case "interrupted": interrupted = true; break;
    case "answered": {
      const el = $(`.perm[data-perm="${CSS.escape(ev.id)}"]`);
      if (el && $(".chat-buttons", el)) {
        $(".why", el)?.remove();
        $(".chat-buttons", el).outerHTML = `<div class="done">${ev.allow ? "Allowed" : "Denied"}</div>`;
        waitingPermissions = Math.max(0, waitingPermissions - 1);
        updateRailDot(); renderWork();
      }
      break;
    }
    case "session": sessionId = ev.sessionId; rememberRun({ ...(rememberedRun() || { runId, message: "" }), sessionId }); break;
    case "status": if (ev.text === "stopped") setActivity("Stopping"); break;
    case "activity": setActivity(ev.text); break;
    case "text":
      replied = true;
      if (!bubble) bubble = append("msg assistant", "");
      bubbleText += ev.delta;
      bubble.innerHTML = light(bubbleText);
      copyable(bubble, unmark(bubbleText));
      if (work) $("#log").appendChild(work);
      scrollLog();
      break;
    case "tool":
      bubble = null; bubbleText = "";
      addStep(ev.name, ev.summary);
      break;
    case "permission": {
      bubble = null; bubbleText = "";
      waitingPermissions++;
      updateRailDot();
      const el = append("perm", `<strong>Your AI buddy wants to use ${esc(ev.tool)}</strong><pre>${esc(ev.summary)}</pre>
        <input class="why" type="text" maxlength="500" placeholder="Why not? (optional, sent with Deny)">
        <div class="chat-buttons"><button class="ghost" data-deny>Deny</button><button class="primary" data-allow>Allow</button></div>`);
      const decide = async (allow) => {
        if (!el.isConnected || !$(".chat-buttons", el)) return;
        delete el.dataset.opensAt;
        const why = allow ? "" : $(".why", el).value.trim();
        $(".why", el).remove();
        $(".chat-buttons", el).outerHTML = `<div class="done">${allow ? "Allowed" : "Denied"}${why ? `: ${esc(why)}` : ""}</div>`;
        waitingPermissions = Math.max(0, waitingPermissions - 1);
        updateRailDot();
        renderWork();
        await fetch("/api/permission", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: ev.id, allow, why }) });
      };
      $("[data-allow]", el).onclick = () => decide(true);
      $("[data-deny]", el).onclick = () => decide(false);
      // Enter in the why box denies; it never allows by accident.
      $(".why", el).onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); decide(false); } };
      // The server says which Auto-allow may answer this card for you: "most" (off Beeper), "all" (a Beeper send or a shell command that runs code), or
      // none, for other Beeper changes, which always wait.
      el.dataset.perm = ev.id;
      if (ev.opensAt) el.dataset.opensAt = ev.opensAt;
      if (covers(ev.opensAt) && !replaying) decide(true);
      renderWork();
      break;
    }
    case "done":
      if (ev.isError) { failed = true; append("msg error", esc(ev.result || "The turn ended with an error.")); }
      asked = !!bubble && CONFIRM.test(bubbleText);
      append("stamp", new Date(ev.at || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      break;
    case "error": failed = true; append("msg error", esc(ev.message)); break;
  }
}

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = $("#input").value;
  if (!v.trim() && !attachments.length) return;
  $("#input").value = "";
  send(await withAttachments(v));
});
