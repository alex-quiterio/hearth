// Hearth page script, part "menu": the main menu of skills. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- main menu ---------- */

let MENU = [];
let menuError = "";
async function loadMenu() {
  try {
    const res = await fetch("/api/menu");
    menuError = res.ok ? "" : res.status === 404 ? "This server predates the menu: stop it and open Hearth again." : `The menu did not load (${res.status}).`;
    if (res.ok) { MENU = await res.json(); if (S) $("#innerScreen").innerHTML = innerScreen(); }
  } catch (e) {
    menuError = `The menu did not load: ${e.message}`;
  }
}

// Which plugins each screen is about, for the menu's order and the conversation's first words.
const SCREEN_PLUGINS = { inner: ["inner-work", "thinking", "readings", "writing"], kin: ["kin", "beeper"], land: ["homestead", "craft", "beeper"], talk: ["beeper", "kin"] };
const SCREEN_CHAT = {
  inner: ["Bring a dream, a feeling, something that landed hard, or open the menu for a practice.", "What's alive in you…"],
  kin: ["Pick a person from Today or the map to write, tend or repair, or ask who needs you this week.", "Ask about someone, or who to reach…"],
  land: ["Ask what the next step toward the land is, or about a project near the base.", "Ask about the way back to the land…"],
  talk: ["Ask what the shifts mean, or who to answer first.", "Ask about who you talk to…"],
};
// One command, and one plugin's group of them: the two pieces the menu sheet is built from.
function menuCell(it) {
  const modes = SKILL_MODES[it.command];
  return `<div class="menu-cell"><button class="menu-item" data-run="${esc(it.command)}" title="${esc(it.command)}"><span><span class="menu-name">${esc(it.name)}</span>${it.hint ? `<span class="menu-hint">${esc(it.hint)}</span>` : ""}</span></button>
    ${modes ? `<div class="chips menu-modes">${modes.map(([label, arg]) => `<button class="chip" data-run="${esc(`${it.command} ${arg}`)}">${esc(label)}</button>`).join("")}</div>` : ""}</div>`;
}
const menuGroup = (plugin, cells) => `<section class="menu-group"><h3>${icon(plugin)} ${esc(plugin)}</h3><div class="menu">${cells}</div></section>`;

function renderMenu() {
  const q = $("#menuSearch").value.trim().toLowerCase();
  const hit = (...xs) => !q || xs.some((x) => String(x ?? "").toLowerCase().includes(q));
  const hearth = (S?.config.actions ?? [])
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => hit(a.label, a.hint, a.prompt))
    .map(({ a, i }) => `<div class="menu-cell"><button class="menu-item" data-action="${i}"><span><span class="menu-name">${esc(a.label)}</span>${a.hint ? `<span class="menu-hint">${esc(a.hint)}</span>` : ""}</span></button></div>`)
    .join("");
  // The current screen's plugins come first; the rest keep their order.
  const first = SCREEN_PLUGINS[screen()] ?? [];
  const rank = (g) => (first.includes(g.plugin) ? first.indexOf(g.plugin) : first.length);
  const groups = [...MENU].sort((a, b) => rank(a) - rank(b)).map((g) => {
    const items = g.items.filter((it) => hit(it.name, it.hint, it.command, g.plugin, ...(SKILL_MODES[it.command] ?? []).map((m) => m[1])));
    if (!items.length) return "";
    return menuGroup(g.plugin, items.map(menuCell).join(""));
  }).join("");
  $("#menuBody").innerHTML =
    (hearth ? menuGroup("hearth", hearth) : "") +
    (groups || (MENU.length ? "" : `<p class="muted">${esc(menuError || "No buchecha checkout found, so only the hearth's own actions are here.")}</p>`)) ||
    `<p class="muted">Nothing matches “${esc(q)}”.</p>`;
}

async function openMenu() {
  if (!MENU.length) await loadMenu();
  $("#menuSearch").value = "";
  renderMenu();
  $("#menu").showModal();
  $("#menuSearch").focus();
}
$("#menuOpen").onclick = openMenu;
document.querySelector("[data-open-menu]").onclick = openMenu;
loadMenu();
$("#menuSearch").addEventListener("input", renderMenu);
$("#menuSearch").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  $("#menuBody .menu-item")?.click();
});
$("#menu").addEventListener("click", (e) => { if (e.target === $("#menu")) $("#menu").close(); });
document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey)) return;
  e.preventDefault();
  $("#menu").open ? $("#menu").close() : openMenu();
});

