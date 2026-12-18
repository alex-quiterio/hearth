// Hearth page script, part "input": the slash list, the input box, and the boot: load() and listen(). Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- slash: a "/" at the start of the box lists the skills ---------- */

let slashAt = 0;
// The skills whose command holds what is typed after the slash: a plugin or skill that starts with it first.
function slashMatches() {
  const m = $("#input").value.match(/^\/(\S*)$/);
  if (!m) return [];
  const q = m[1].toLowerCase();
  const rank = (i) => {
    const c = i.command.slice(1).toLowerCase(), skill = c.split(":")[1] ?? "";
    return c.startsWith(q) || skill.startsWith(q) ? 0 : c.includes(q) || i.name.toLowerCase().includes(q) ? 1 : 2;
  };
  return MENU.flatMap((g) => g.items.map((i) => ({ ...i, icon: g.icon, rank: rank(i) }))).filter((i) => i.rank < 2).sort((a, b) => a.rank - b.rank);
}
function slashRender() {
  const list = slashMatches(), box = $("#slash");
  box.hidden = !list.length;
  if (!list.length) return;
  slashAt = Math.min(slashAt, list.length - 1);
  box.innerHTML = list.map((i, n) => `<button type="button" role="option" class="slash-item${n === slashAt ? " on" : ""}" aria-selected="${n === slashAt}" data-slash="${esc(i.command)}">
    <span class="slash-cmd">${i.icon} ${esc(i.command)}</span><span class="slash-hint">${esc(i.hint)}</span></button>`).join("");
  $(".slash-item.on", box)?.scrollIntoView({ block: "nearest" });
}
function slashPick(command) {
  const box = $("#input");
  box.value = `${command} `;
  $("#slash").hidden = true;
  box.focus();
  box.setSelectionRange(box.value.length, box.value.length);
}
$("#input").addEventListener("input", () => { slashAt = 0; slashRender(); });
$("#input").addEventListener("blur", () => ($("#slash").hidden = true));
// Keep the focus in the box while a skill is being tapped, so the list is still there for the click.
$("#slash").addEventListener("mousedown", (e) => e.preventDefault());
$("#slash").addEventListener("click", (e) => { const b = e.target.closest("[data-slash]"); if (b) slashPick(b.dataset.slash); });
$("#input").addEventListener("keydown", (e) => {
  if ($("#slash").hidden || e.isComposing) return;
  const list = slashMatches();
  const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (step) slashAt = (slashAt + step + list.length) % list.length, slashRender();
  else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") slashPick(list[slashAt].command);
  else if (e.key === "Escape") $("#slash").hidden = true;
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
});

$("#input").addEventListener("keydown", (e) => {
  // On a touch screen Enter is a new line, as in any messaging app; Send sends.
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !TOUCH.matches) { e.preventDefault(); $("#form").requestSubmit(); }
});
const TOUCH = matchMedia("(hover: none) and (pointer: coarse)");
// The empty conversation speaks to the screen you are on.
const placeholder = () => {
  const [hint, ask] = SCREEN_CHAT[screen()] ?? SCREEN_CHAT.inner;
  $("#input").placeholder = TOUCH.matches ? ask : `${ask} (Enter to send, Shift+Enter for a new line)`;
  const h = $("#log > .hint:only-child");
  if (h) h.textContent = hint;
};
placeholder();
TOUCH.addEventListener?.("change", placeholder);
// The model picker: Claude Code's own list, remembered per browser, applied from the next turn on.
(async () => {
  const pick = $("#model");
  pick.onchange = () => store.set("hearth.model", pick.value);
  try {
    const res = await fetch("/api/models");
    if (!res.ok) throw new Error(await res.text());
    const list = await res.json();
    // Aliases (opus, sonnet…) track the newest models; pinned ids like claude-opus-4-7 go under "Older".
    const opt = (m) => `<option value="${esc(m.value)}" title="${esc(m.description ?? "")}">${esc(m.displayName.replace(/\s*\(recommended\)/i, ""))}</option>`;
    const older = list.filter((m) => m.value.startsWith("claude-"));
    pick.innerHTML = list.filter((m) => !older.includes(m)).map(opt).join("") +
      (older.length ? `<optgroup label="Older">${older.map(opt).join("")}</optgroup>` : "");
  } catch (e) {
    console.warn("models", e);
  }
  // Opus until a choice is saved.
  const saved = store.get("hearth.model") ?? "opus";
  if ([...pick.options].some((o) => o.value === saved)) pick.value = saved;
})();

$("#stop").onclick = () => (stopAsked = true, fetch("/api/stop", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ runId }) }));
$("#newChat").onclick = () => {
  if (running) return;
  if ($(".msg", $("#log")) && !confirm("Start a new conversation? This one stays in your AI buddy's history but leaves this panel.")) return;
  proposal = null;
  sessionId = null;
  useModel();
  $("#log").innerHTML = `<p class="muted hint">New conversation.</p>`;
  setRunning(false);
};
function openChat() { $("#chat").classList.add("open"); setCollapsed(false); }
$("#openChat").onclick = openChat;
$("#closeChat").onclick = () => $("#chat").classList.remove("open");

load();
listen();

