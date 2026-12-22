// Hearth page script, part "core": helpers, icons, the fetch wrapper and the page's shared state. Served with the other parts as one /app.js (src/http/app-script.ts).
// Hearth frontend: a garden around a hearth fire. Renders /api/state, streams /api/chat. No build step.

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Bold, italics and code inside one line of markdown that is already escaped. */
const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>").replace(/`([^`]+)`/g, "<code>$1</code>");
const day = (d) => (d ? String(d).slice(0, 10) : "");
const PLACE = { here: "here", land: "near the land", lisbon: "Lisbon", far: "far" };
const RING_ORDER = ["core", "close", "warm", "new", "drifting"];
const RING_NAME = { core: "Core", close: "Close", warm: "Warm", new: "New", drifting: "Drifting" };
const FROM = { thread: "a thread you wrote", tending: "the tending log", water: "marked tended here", map: "the kin map", beeper: "a message on Beeper" };

// Logged out (password changed, or the year is up): every call answers 401, so go back to the login page.
const rawFetch = window.fetch.bind(window);
window.fetch = async (...args) => {
  const res = await rawFetch(...args);
  if (res.status === 401) location.href = "/login";
  return res;
};

// The menus' icons: thin line drawings in the text's own colour, one per screen and per plugin.
const ICONS = {
  inner: `<path d="M12 2.5c1.5 1.9 2.3 3.1 2.3 4.4a2.3 2.3 0 0 1-4.6 0c0-1.3.8-2.5 2.3-4.4z"/><rect x="8.5" y="11" width="7" height="10" rx="1.5"/>`,
  kin: `<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>`,
  talk: `<path d="M3 20h18M7 16v-5M12 16V5M17 16v-8"/>`,
  land: `<path d="M3 20h18"/><path d="M12 20v-8"/><path d="M12 12C12 8 9 6 5 6c0 4 3 6 7 6zM12 10c0-3.5 2.5-6 7-6 0 4-3 6-7 6z"/>`,
  refresh: `<path d="M20 11a8 8 0 0 0-14.3-4.6L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.6l1.7-2.1"/><path d="M20 20v-4.5h-4.5"/>`,
  menu: `<path d="M4 7h16M4 12h16M4 17h10"/>`,
  chat: `<path d="M20 11.5a8 8 0 0 1-11.7 7.1L4 20l1.3-4A8 8 0 1 1 20 11.5z"/>`,
  ask: `<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>`,
  hearth: `<path d="M12 3c.6 3 5 5.2 5 10a5 5 0 0 1-10 0c0-2.6 1.4-4.2 2.5-5.6.3 1.7 1 2.6 2 2.6-.4-2.6 0-4.8.5-7z"/>`,
  "inner-work": `<path d="M12 2.5c1.5 1.9 2.3 3.1 2.3 4.4a2.3 2.3 0 0 1-4.6 0c0-1.3.8-2.5 2.3-4.4z"/><rect x="8.5" y="11" width="7" height="10" rx="1.5"/>`,
  thinking: `<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.8 10.6c.6.6.8 1.4.8 2.4h6c0-1 .2-1.8.8-2.4A6 6 0 0 0 12 3z"/>`,
  homestead: `<path d="M12 21v-9"/><path d="M12 12C12 8 9 6 5 6c0 4 3 6 7 6zM12 10c0-3.5 2.5-6 7-6 0 4-3 6-7 6z"/>`,
  craft: `<path d="m13 10-8.5 8.5a1.5 1.5 0 0 0 2 2.1L15 12"/><path d="m11 6 4-3.5 6.5 6.5L18 13z"/>`,
  writing: `<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>`,
  beeper: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/>`,
  readings: `<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>`,
  ink: `<path d="M12 3 6.5 12.5 12 21l5.5-8.5z"/><path d="M12 21v-6.6"/><circle cx="12" cy="12.6" r="1.6"/>`,
  garden: `<path d="M5 20c0-9 5-15 15-15 0 10-6 15-14 15"/><path d="m5 20 9-9"/>`,
  lock: `<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`,
  timer: `<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M10 3h4"/>`,
  power: `<path d="M12 3v8"/><path d="M7 6.3a8 8 0 1 0 10 0"/>`,
  other: `<path d="M12 4l1.8 6.2L20 12l-6.2 1.8L12 20l-1.8-6.2L4 12l6.2-1.8z"/>`,
};
const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ICONS.other}</svg>`;
for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = icon(el.dataset.icon);

let S = null;
let G = null; // garden, from the server or derived
let placeFilter = "all";
// Inner work and the woes each keep their own veil: opening one leaves the other shut.
const unveiled = { inner: false, woes: false };
const watered = new Set(); // optimistic waterings until the vault catches up

