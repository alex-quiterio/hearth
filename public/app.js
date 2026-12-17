// Hearth frontend: a garden around a hearth fire. Renders /api/state, streams /api/chat. No build step.

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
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

/* ---------- data ---------- */

let retry = null;
let stopped = false; // stopped on purpose from the page: no relighting
let events = null;
let downSince = null; // when /api/state first failed in a row
async function load() {
  clearTimeout(retry);
  if (stopped) return;
  try {
    const res = await fetch(document.hidden ? "/api/state" : "/api/state?seen=1");
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    S = await res.json();
    G = S.garden ?? deriveGarden(S);
    $("#logout").hidden = $("#autoLock").hidden = !S.auth;
    $("#shutdown").hidden = !S.local;
    showAutoLock();
    for (const n of watered) applyWater(n);
    render();
    if (S.refresh) refreshAfterAway(S.away);
    downSince = null;
    navigator.serviceWorker?.controller?.postMessage({ servers: S.config.servers ?? [] });
  } catch (e) {
    // Never stay stuck: say so and keep trying (the server may be restarting).
    console.warn("state failed", e);
    // Down for longer than a restart and there is another server: reload, and the service worker moves there.
    downSince ??= Date.now();
    if (Date.now() - downSince > 6000 && (S?.config?.servers ?? []).some((o) => o !== location.origin)) { location.reload(); return; }
    if (!S) {
      if (!$("#garden .ember-game")) {
        $("#garden").innerHTML = `<p class="muted relight">The fire went out, relighting… Keep this ember going while you wait.</p><div class="ember-slot"></div>`;
        window.emberGame?.($("#garden .ember-slot"));
      }
    } else toast("The fire went out, relighting…");
    retry = setTimeout(load, 2000);
  }
}

// Older servers have no garden: build plants from the kin rings, thirst unknown.
function deriveGarden(s) {
  const today = new Date().toISOString().slice(0, 10);
  const plants = (s.kin.exists ? s.kin.rings : []).flatMap((r) =>
    r.people.map((p) => ({ ...p, ring: r.key, lastTended: p.lastThread ?? null, lastTendedFrom: p.lastThread ? "thread" : null,
      daysSince: p.lastThread ? Math.round((Date.parse(today) - Date.parse(p.lastThread)) / 864e5) : null,
      interval: 14, thirst: "unknown", thisWeek: false, pinned: null, watch: null })),
  );
  return { today, week: null, thisWeek: [], plants, rhythm: [] };
}

const plantOf = (name) => G.plants.find((p) => p.name === name) ?? G.plants.find((p) => p.name.toLowerCase().includes(String(name).toLowerCase()));
const firstName = (n) => String(n).replace(/^the\s+/i, "").split(/\s+/)[0];
// A note from "Lately thought and made" (or an emergent experiment) opens read only in a window of its own.
const noteLink = (name) => `/note?name=${encodeURIComponent(name)}`;
const obsidianLink = (name) => `obsidian://open?vault=${encodeURIComponent(S.vaultName)}&file=${encodeURIComponent(name)}`;
const daysUntil = (d) => (d ? Math.round((Date.parse(day(d)) - Date.parse(G.today)) / 864e5) : null);
const spanText = (days) => (days < 1 ? `${Math.max(1, Math.round(days * 24))} hours` : days === 1 ? "1 day" : days % 7 === 0 ? (days === 7 ? "1 week" : `${days / 7} weeks`) : `${Math.round(days)} days`);
function sinceText(p) {
  if (p.waitingSince) {
    const h = Math.floor((Date.now() - p.waitingSince) / 36e5);
    const ago = h < 1 ? "in the last hour" : h < 24 ? `${h} hours ago` : h < 48 ? "yesterday" : `${Math.floor(h / 24)} days ago`;
    return `wrote to you ${ago}, waiting on your reply (within ${spanText(p.replyWithin)})`;
  }
  const d = p.daysSince;
  if (d == null) return "no record of contact yet";
  if (p.lastHeard && d < 7) return d === 0 ? "they wrote today" : d === 1 ? "they wrote yesterday" : `they wrote ${d} days ago`;
  if (d === 0) return "in touch today";
  if (d === 1) return "in touch yesterday";
  if (d < 7) return `in touch ${d} days ago`;
  return `${d} days since you were in touch`;
}

function applyWater(name) {
  const p = plantOf(name);
  if (p) Object.assign(p, { thirst: "fresh", daysSince: 0, lastTended: G.today, lastTendedFrom: "water", waitingSince: null });
  const w = G.thisWeek.find((t) => t.name === name);
  if (w && !w.done) Object.assign(w, { done: true, outcome: w.outcome || "tended today" });
}

async function water(name, el) {
  watered.add(name);
  applyWater(name);
  el?.classList.add("rippling");
  setTimeout(render, el ? 650 : 0);
  try {
    const r = await (await fetch("/api/water", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) })).json();
    if (!r.ok) throw new Error(r.error || "the vault did not take it");
  } catch (e) {
    watered.delete(name);
    toast(`Could not mark ${name} as tended: ${e.message}`);
    load();
  }
}

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

/* ---------- render ---------- */

function render() {
  const y = window.scrollY;
  const { config, kin } = S;
  const d = new Date(G.today + "T12:00");
  $("#today").textContent = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });


  $("#actions").innerHTML = config.actions
    .map((a, i) => (/hearth/i.test(a.prompt) ? `<button class="power" data-action="${i}" title="${esc(a.hint ?? a.prompt)}" aria-label="${esc(a.label)}">${icon("refresh")}</button>` : ""))
    .join("");
  if ($("#menu").open) renderMenu();

  const notices = [];
  if (!config.exists) notices.push(`No <code>${esc(config.path)}</code> yet, so the hearth runs on defaults.`);
  if (config.error) notices.push(`Hearth.md: ${esc(config.error)}`);
  if (config.notOnMap?.length) notices.push(`Hearth.md: not on the Kin map: ${config.notOnMap.map(esc).join(", ")}`);
  if (!kin.exists) notices.push(`No Kin map yet. Run <code>/kin:map</code> to draw the first one.`);
  $("#notices").innerHTML = notices.map((n) => `<div class="notice">${n}</div>`).join("");

  $("#garden").innerHTML = gardenSvg();
  $("#legend").innerHTML = legend();

  // Inner work and practice live on the Inner screen; the kin screen keeps the rest, in config order.
  const byPanel = { focus: frostSection, "weak-points": weatherSection, rings: bedsSection };
  // An empty jar hides everything that asks something of you (this week's tending, Focus, Drafts waiting, Weak points):
  // nothing on the screen should ask for what isn't there.
  const empty = capacity() === "none";
  const rest = config.panels.filter((p) => byPanel[p] && !(empty && (p === "focus" || p === "weak-points"))).map((p) => byPanel[p]());
  $("#sections").innerHTML = [todaySection(), cameSection(), kinEmberSection(), empty ? "" : wateringSection(), forecastSection("kin"), empty ? "" : draftsSection(), birthdaysSection(), ...rest, journalSection()].join("");
  $("#innerScreen").innerHTML = innerScreen();
  settleTome();
  showScreen();
  loadRhythms(); // once: Today and the sheets read who is around from it
  window.scrollTo(0, y);
}

/* ---------- the garden svg ---------- */

const BEDS = { core: [70, 140], close: [140, 220], warm: [220, 290], new: [290, 350], drifting: [350, 398] };
const SIZE = { core: 1.35, close: 1.05, warm: 0.9, new: 0.75, drifting: 0.8 };

function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return (h >>> 0) / 4294967295;
}

let gardenShown = false;
function gardenSvg() {
  const C = 400;
  let beds = "";
  RING_ORDER.forEach((k, i) => {
    const [a, b] = BEDS[k];
    beds += `<circle class="bed bed-${k}" cx="${C}" cy="${C}" r="${(a + b) / 2}" stroke-width="${b - a - 4}"/>`;
    beds += `<text class="bed-label" x="${C}" y="${C - (a + b) / 2 + 4}" text-anchor="middle">${RING_NAME[k]}</text>`;
  });
  // fallen leaves drift in the outer bed
  let fallen = "";
  for (let i = 0; i < 18; i++) {
    const t = (i / 18) * Math.PI * 2 + 0.3, r = 360 + hash("leaf" + i) * 30;
    // the outer group places the leaf; the inner path rocks in the wind on its own clock
    fallen += `<g transform="translate(${C + r * Math.cos(t)} ${C + r * Math.sin(t)}) rotate(${hash("r" + i) * 360})"><path class="fallen" d="M0 0 C 4 -3, 8 -3, 11 0 C 8 3, 4 3, 0 0Z"
      style="animation-duration:${(7 + hash("fd" + i) * 6).toFixed(1)}s;animation-delay:-${(hash("fl" + i) * 8).toFixed(1)}s"/></g>`;
  }
  let plants = "";
  const at = {};
  const anchors = groupAnchors();
  for (const k of RING_ORDER) {
    const list = G.plants.filter((p) => p.ring === k);
    const [a, b] = BEDS[k];
    const gap = 0.42; // keep the top of each bed free for its label
    const span = Math.PI * 2 - gap;
    const { seats, step } = seatsFor(list, (a + b) / 2 + 8, anchors, k === "core" ? 96 : 66); // trees need more room than stems
    list.forEach((p) => {
      const t = seats.get(p.name) + (hash(p.name) - 0.5) * step * 0.35;
      const r = (a + b) / 2 + 8 + (hash(p.name + "r") - 0.5) * (b - a) * 0.25;
      at[p.name] = { t, r };
      plants += plantSvg(p, C + r * Math.cos(t), C + r * Math.sin(t));
    });
  }
  // The rings fill in from the fire outward the first time the map appears, not on every refresh.
  const arriving = !gardenShown;
  gardenShown = true;
  return `<svg viewBox="0 0 800 800" class="${capacity() === "none" ? "resting" : ""}${arriving ? " arriving" : ""}" role="group" aria-label="Kin map: the rings around the hearth">
    <defs><radialGradient id="glow"><stop offset="0" stop-color="var(--amber)" stop-opacity=".45"/><stop offset="1" stop-color="var(--amber)" stop-opacity="0"/></radialGradient></defs>
    ${beds}${fallen}
    <circle cx="400" cy="400" r="78" fill="url(#glow)" class="glow"/>
    ${fire()}
    ${threadsSvg(at)}
    ${plants}
  </svg>`;
}

/* People who have each other sit together: each circle or pair gets a direction from the fire,
   and its members take the seats nearest to it in their own ring. Everyone else keeps the map's order. */
function groupAnchors() {
  const mesh = G.mesh ?? { circles: [], pairs: [] };
  const groups = [...mesh.circles.map((c) => c.members), ...mesh.pairs];
  // Groups that share someone face the same way, so a person in two of them keeps all their people near.
  const sets = [];
  for (const members of groups) {
    const joined = new Set(members);
    for (let i = sets.length - 1; i >= 0; i--)
      if ([...sets[i]].some((n) => joined.has(n))) sets.splice(i, 1)[0].forEach((n) => joined.add(n));
    sets.push(joined);
  }
  const of = new Map();
  sets.forEach((members, i) => {
    const angle = -Math.PI / 2 + 0.21 + ((Math.PI * 2 - 0.42) * (i + 0.5)) / sets.length;
    for (const n of members) of.set(n, angle);
  });
  return of;
}
function seatsFor(list, r, anchors, width) {
  const gap = 0.42, start = -Math.PI / 2 + gap / 2, span = Math.PI * 2 - gap; // the top of each bed stays free for its label
  const step = span / Math.max(list.length, 1), tight = Math.min(step, width / r);
  const seats = new Map();
  // Each group present in this bed is a block of close seats centred on its direction.
  const blocks = new Map();
  for (const p of list) if (anchors.has(p.name)) blocks.set(anchors.get(p.name), [...(blocks.get(anchors.get(p.name)) ?? []), p]);
  const taken = [];
  for (const [angle, members] of blocks) {
    const half = ((members.length - 1) * tight) / 2;
    const mid = Math.min(Math.max(angle - start, half + tight / 2), span - half - tight / 2);
    members.forEach((p, i) => seats.set(p.name, start + mid - half + i * tight));
    taken.push([mid - half - tight, mid + half + tight]);
  }
  // Everyone else spreads evenly over what is left of the bed, in the map's order.
  const free = [];
  let from = 0;
  for (const [a, b] of taken.sort((x, y) => x[0] - y[0])) {
    if (a > from) free.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < span) free.push([from, span]);
  const rest = list.filter((p) => !seats.has(p.name));
  const room = free.reduce((n, [a, b]) => n + b - a, 0);
  rest.forEach((p, i) => {
    let u = ((i + 0.5) * room) / rest.length;
    const seg = free.find(([a, b]) => (u <= b - a ? true : ((u -= b - a), false))) ?? [0, 0];
    seats.set(p.name, start + (room > 0 ? seg[0] + u : step * (i + 0.5)));
  });
  return { seats, step: Math.min(tight, room > 0 && rest.length ? room / rest.length : tight) };
}

/* The threads between people: who has whom besides you. They run along the ground like roots,
   bending round the fire with the beds, never across it. */
const TAU = Math.PI * 2;
// One strand from a to b ({t, r} around the fire), the short way round unless told to go forward.
function strand(a, b, lift, forward) {
  let d = (((b.t - a.t) % TAU) + TAU) % TAU;
  if (!forward && d > Math.PI) d -= TAU;
  const n = Math.max(2, Math.ceil(Math.abs(d) / 0.1));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, t = a.t + d * u, r = a.r + (b.r - a.r) * u + lift * Math.sin(Math.PI * u);
    pts.push(`${(400 + r * Math.cos(t)).toFixed(1)} ${(400 + r * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join("L")}`;
}
let THREADS = [];
// Each circle or pair is a clearing: one soft pool of light on the ground that holds its people,
// a small circle of their own inside the rings.
function threadsSvg(at) {
  const mesh = G.mesh ?? { circles: [], pairs: [] };
  THREADS = [];
  const groups = [...mesh.circles.map((c) => ({ members: c.members, title: c.name })), ...mesh.pairs.map((m) => ({ members: m, title: "" }))];
  const out = groups.map((g) => {
    const m = g.members.filter((n) => at[n]);
    if (m.length < 2) return "";
    // Along each bed through the people in it, starting after the widest gap, then one short bridge from bed to bed.
    const xy = (n) => [at[n].r * Math.cos(at[n].t), at[n].r * Math.sin(at[n].t)];
    const far = (a, b) => Math.hypot(xy(a)[0] - xy(b)[0], xy(a)[1] - xy(b)[1]);
    let d = "", bridges = "";
    const done = [];
    for (const ring of RING_ORDER) {
      const here = m.filter((n) => plantOf(n)?.ring === ring).sort((x, y) => at[x].t - at[y].t);
      if (!here.length) continue;
      const gap = (i) => (((at[here[(i + 1) % here.length]].t - at[here[i]].t) % TAU) + TAU) % TAU;
      let widest = 0;
      here.forEach((_, i) => { if (gap(i) > gap(widest)) widest = i; });
      const order = here.map((_, i) => here[(widest + 1 + i) % here.length]);
      for (let i = 0; i + 1 < order.length; i++) d += strand(at[order[i]], at[order[i + 1]], 0, true);
      if (done.length) {
        const [a, b] = here.flatMap((x) => done.map((y) => [x, y])).reduce((best, pair) => (far(...pair) < far(...best) ? pair : best));
        bridges += strand(at[a], at[b], 0);
      }
      if (order.length === 1) d += strand(at[order[0]], at[order[0]], 0); // someone alone in their bed still gets a pool of their own
      done.push(...here);
    }
    const wide = m.some((n) => plantOf(n)?.ring === "core") ? 118 : 80;
    THREADS.push(m);
    // A bridge between beds is a narrow path, so it does not swallow whoever sits in between.
    const bridge = bridges ? `<path class="thread" data-thread="${THREADS.length - 1}" stroke-width="22" d="${bridges}"/>` : "";
    return `${bridge}<path class="thread" data-thread="${THREADS.length - 1}" stroke-width="${wide}" d="${d}"><title>${esc(`${g.title ? `${g.title}: ` : ""}${listNames(m)}`)}</title></path>`;
  });
  return `<g class="threads" aria-hidden="true" transform="translate(0 -14)">${out.join("")}</g>`;
}
const listNames = (names) => {
  const f = names.map(firstName);
  return f.length < 3 ? f.join(" and ") : `${f.slice(0, -1).join(", ")} and ${f.at(-1)}`;
};
// "Rui and Inês · climbing; Tom": who else holds someone, circle by circle, then the pairs.
function heldText(p) {
  const groups = new Map();
  for (const h of p.heldBy ?? []) groups.set(h.circle ?? "", [...(groups.get(h.circle ?? "") ?? []), h.name]);
  return [...groups].map(([c, names]) => `${listNames(names)}${c ? ` · ${c}` : ""}`).join("; ");
}
// Light the threads of the plant under the pointer, and the people at their other ends.
function lightThreads(name) {
  const svg = $("#garden svg");
  if (!svg) return;
  const lit = new Set();
  svg.querySelectorAll(".thread").forEach((el) => {
    const m = THREADS[+el.dataset.thread] ?? [];
    const on = !!name && m.includes(name);
    el.classList.toggle("lit", on);
    if (on) m.forEach((n) => lit.add(n));
  });
  svg.classList.toggle("threading", lit.size > 0);
  svg.querySelectorAll(".plant").forEach((el) => el.classList.toggle("held", lit.has(el.dataset.plant) && el.dataset.plant !== name));
}

function fire() {
  return `<g class="fire" transform="translate(400 414)" aria-hidden="true">
    <rect x="-26" y="2" width="52" height="9" rx="4.5" class="log" transform="rotate(12)"/>
    <rect x="-26" y="2" width="52" height="9" rx="4.5" class="log" transform="rotate(-12)"/>
    <path class="flame f1" d="M0 4 C -18 -4, -16 -26, -2 -44 C -2 -30, 10 -28, 8 -14 C 14 -20, 16 -10, 16 -4 C 14 2, 8 4, 0 4Z"/>
    <path class="flame f2" d="M0 4 C -10 0, -10 -16, 0 -28 C 2 -18, 9 -14, 8 -4 C 6 2, 3 4, 0 4Z"/>
    <path class="flame f3" d="M0 4 C -5 2, -5 -6, 0 -14 C 2 -8, 5 -5, 4 0 C 3 3, 1 4, 0 4Z"/>
    ${sparks()}
  </g>`;
}
// A few sparks lift off the fire and fade, each on its own clock so they never rise together.
function sparks() {
  let out = "";
  for (let i = 0; i < 7; i++) {
    const x = (hash("spark" + i) - 0.5) * 22, dx = (hash("sdx" + i) - 0.5) * 30;
    out += `<circle class="spark" cx="${x.toFixed(1)}" cy="-18" r="${(1 + hash("sr" + i) * 1.2).toFixed(2)}"
      style="--dx:${dx.toFixed(1)}px;animation-duration:${(3.2 + hash("sd" + i) * 2.6).toFixed(2)}s;animation-delay:-${(hash("sl" + i) * 5).toFixed(2)}s"/>`;
  }
  return out;
}

const LEAF = "M0 0 C 5 -4, 11 -4, 15 0 C 11 4, 5 4, 0 0Z";

function plantSvg(p, x, y) {
  const s = SIZE[p.ring] ?? 1;
  // With an empty jar the garden rests: no plant droops or yellows to point at someone owed.
  const th = capacity() === "none" && ["thirsty", "wilting"].includes(p.thirst) ? "ok" : p.thirst || "unknown";
  const droop = th === "wilting" ? 1 : th === "thirsty" ? 0.45 : 0;
  let body = "";
  if (th === "unknown") {
    body = `<ellipse class="seed" cx="0" cy="-3" rx="5" ry="3.6"/><path class="stem" d="M0 -5 C 0 -9, 1 -11, 0 -13"/><path class="leaf" d="${LEAF}" transform="translate(0 -12) rotate(-60) scale(.5)"/>`;
  } else if (p.ring === "new") {
    body = `<path class="stem" d="M0 0 C 0 -6, 0 -10, 0 -15"/>
      <path class="leaf" d="${LEAF}" transform="translate(0 -14) rotate(${-150 + droop * 60}) scale(.8)"/>
      <path class="leaf" d="${LEAF}" transform="translate(0 -14) rotate(${-30 - droop * 60}) scale(.8)"/>`;
  } else if (p.ring === "core") {
    // a small tree: trunk and a round crown that thins with thirst
    const n = th === "wilting" ? 2 : th === "thirsty" ? 3 : 4;
    const blobs = [[0, -34, 13], [-11, -27, 10], [11, -27, 10], [0, -22, 9]].slice(0, n);
    body = `<path class="trunk" d="M-2 0 L-1.5 -22 L1.5 -22 L2 0Z"/>${blobs.map(([cx, cy, r]) => `<circle class="leaf" cx="${cx}" cy="${cy + droop * 4}" r="${r}"/>`).join("")}`;
  } else {
    const bend = droop * 10;
    const top = `${bend} -28`;
    body = `<path class="stem" d="M0 0 C 0 -10, ${bend * 0.3} -20, ${top}"/>`;
    const leaves = th === "wilting" ? [[-9, 1], [-17, -1]] : [[-9, 1], [-15, -1], [-21, 1], [-25, -1]].slice(0, th === "thirsty" ? 3 : 4);
    for (const [ly, side] of leaves) {
      const ang = side > 0 ? -25 + droop * 70 : -155 - droop * 70;
      body += `<path class="leaf" d="${LEAF}" transform="translate(${(bend * -ly) / 28} ${ly}) rotate(${ang})"/>`;
    }
    if (p.ring === "warm" && th !== "wilting") body += `<circle class="bloom" cx="${bend}" cy="-30" r="4.5"/><circle class="bloom-heart" cx="${bend}" cy="-30" r="1.8"/>`;
    if (th === "wilting") body += `<path class="leaf fallen-own" d="${LEAF}" transform="translate(6 2) rotate(10) scale(.8)"/>`;
  }

  const until = p.watch ? daysUntil(p.watch.until) : null;
  const marks = [
    p.place ? `<rect class="place place-${p.place}" x="-10" y="3" width="20" height="3" rx="1.5"/>` : "",
    p.pinned != null ? `<ellipse class="stone" cx="-13" cy="1" rx="5" ry="3.5"/>` : "",
    p.watch ? `<g class="flag ${until != null && until <= 7 ? "near" : ""}" transform="translate(12 0)"><path d="M0 0 V-16"/><path class="ribbon" d="M0 -16 L8 -13 L0 -10Z"/></g>` : "",
    p.thisWeek ? drop(p) : "",
    p.nextBirthday && p.nextBirthday.in <= SOON ? candle() : "",
  ].join("");

  const bday = p.nextBirthday && p.nextBirthday.in <= SOON ? `, birthday ${birthdayWhen(p.nextBirthday.in)}` : "";
  const label = `${p.name}, ${RING_NAME[p.ring]}, ${sinceText(p)}${p.thisWeek ? ", in this week's tending" : ""}${bday}`;
  return `<g class="plant t-${th} ring-${p.ring}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" tabindex="0" role="button" data-plant="${esc(p.name)}" aria-label="${esc(label)}">
    <circle class="hit" r="${24 * s}" cy="${-12 * s}"/>
    <ellipse class="soil" cx="0" cy="2" rx="${11 * s}" ry="${3 * s}"/>
    <g class="sway" style="animation-delay:${(-hash(p.name) * 6).toFixed(2)}s"><g transform="scale(${s})">${body}</g></g>
    ${marks}
    <circle class="ripple" r="6" cy="-6"/>
    <text class="plabel" y="${18}" text-anchor="middle">${esc(firstName(p.name))}</text>
  </g>`;
}

function drop(p) {
  const done = G.thisWeek.find((t) => t.name === p.name)?.done;
  return `<path class="drop ${done ? "done" : ""}" d="M0 -6 C 3 -2, 4 1, 0 4 C -4 1, -3 -2, 0 -6Z" transform="translate(-14 -24) scale(1.2)"/>`;
}

const CANDLE = `<rect class="candle" x="-1.5" y="-6" width="3" height="7" rx="1"/><path class="candle-flame" d="M0 -11 C 2 -8.5, 2 -7, 0 -6.5 C -2 -7, -2 -8.5, 0 -11Z"/>`;
const candle = () => `<g class="bday" transform="translate(14 -20)">${CANDLE}</g>`;

function legend() {
  const sw = (cls, label) => `<span class="lg"><svg viewBox="-12 -24 24 30" width="18" height="22" aria-hidden="true"><g class="plant t-${cls} ring-close"><g transform="scale(.75)">${
    cls === "unknown" ? `<ellipse class="seed" cx="0" cy="-3" rx="5" ry="3.6"/>` :
    `<path class="stem" d="M0 0 C 0 -10, 0 -20, ${cls === "wilting" ? 10 : cls === "thirsty" ? 4 : 0} -28"/><path class="leaf" d="${LEAF}" transform="translate(0 -15) rotate(${cls === "wilting" ? 40 : cls === "thirsty" ? 10 : -25})"/><path class="leaf" d="${LEAF}" transform="translate(0 -9) rotate(${cls === "wilting" ? 140 : cls === "thirsty" ? 170 : -155})"/>`
  }</g></g></svg>${label}</span>`;
  const places = Object.entries(PLACE).map(([k, v]) => `<span class="lg"><i class="pm place-${k}"></i>${v}</span>`).join("");
  return `<div class="lg-row"><span class="lg-title">Since contact</span>${sw("fresh", "in touch recently")}${sw("ok", "due")}${sw("thirsty", "overdue")}${sw("wilting", "long overdue")}${sw("unknown", "no record")}</div>
    <div class="lg-row"><span class="lg-title">Marks</span>
      <span class="lg"><svg viewBox="-6 -7 12 12" width="12" height="12" aria-hidden="true"><path class="drop" d="M0 -6 C 3 -2, 4 1, 0 4 C -4 1, -3 -2, 0 -6Z"/></svg>this week's tending</span>
      <span class="lg"><svg viewBox="-6 -5 12 10" width="12" height="10" aria-hidden="true"><ellipse class="stone" rx="5" ry="3.5"/></svg>pinned</span>
      <span class="lg"><svg viewBox="-2 -18 12 20" width="10" height="16" aria-hidden="true"><g class="flag"><path d="M0 0 V-16"/><path class="ribbon" d="M0 -16 L8 -13 L0 -10Z"/></g></svg>watching</span>
      <span class="lg"><svg viewBox="-4 -12 8 14" width="8" height="14" aria-hidden="true"><g class="bday">${CANDLE}</g></svg>birthday within ${SOON} days</span>
      ${G.mesh?.held ? `<span class="lg"><svg viewBox="0 0 20 8" width="20" height="8" aria-hidden="true"><path class="thread lg-thread" stroke-width="7" d="M4 4 H16"/></svg>they have each other</span>` : ""}
    </div>
    <div class="lg-row"><span class="lg-title">Place</span>${places}</div>`;
}

/* ---------- sections ---------- */

const kindChip = (k) => `<span class="kind kind-${esc(String(k).toLowerCase())}">${esc(k)}</span>`;

function wateringSection() {
  const items = G.thisWeek;
  if (!items.length)
    return `<section class="panel watering"><h2>This week's tending</h2>
      <p class="muted">No tending planned this week.</p><button class="tool" data-run="/kin:tend">Tend this week</button></section>`;
  const card = (t) => `<article class="wcard ${t.done ? "done" : ""}" data-wcard="${esc(t.name)}">
      <div class="whead">${kindChip(t.kind)}<button class="linkish name" data-sheet="${esc(t.name)}">${esc(t.name)}</button>${t.done ? `<span class="settled">✓ tended</span>` : ""}</div>
      ${t.gesture ? `<p class="gesture">${esc(t.gesture)}</p>` : ""}
      ${t.done && t.outcome ? `<p class="outcome">${esc(t.outcome)}</p>` : ""}
      <div class="ops">
        ${t.done ? "" : `<button class="water" data-water="${esc(t.name)}">Tended</button>`}
        <button class="tiny" data-run="/beeper:thread-reply ${esc(t.name)} — gesture: ${esc(t.gesture)}">Write</button>
      </div>
      <span class="wave" aria-hidden="true"></span>
    </article>`;
  return `<section class="panel watering"><h2>This week's tending ${G.week ? `<span class="sub">${esc(G.week.heading)}</span>` : ""}</h2>
    ${G.week?.intro ? `<div class="html intro">${G.week.intro}</div>` : ""}
    ${wgroup("Still to tend", items.filter((t) => !t.done), card, "Everyone is tended this week.")}
    ${wgroup("Tended", items.filter((t) => t.done), card)}</section>`;
}

/** One group of this week's cards, with its count. Empty groups disappear unless they have something to say. */
function wgroup(title, list, card, empty = "") {
  if (!list.length) return empty ? `<h3 class="wgroup">${title}</h3><p class="muted">${empty}</p>` : "";
  return `<h3 class="wgroup">${title} <span class="count">${list.length}</span></h3>
    <div class="wgrid">${list.map(card).join("")}</div>`;
}

/* ---------- today: the few people to reach today, from every signal at once ---------- */

// Each signal scores a person; the strongest reason leads and picks the action, the rest ride along.
// "Not today" hides someone until tomorrow. Hearth keeps it (/api/set-aside), so every device and the chat
// honour it, along with anyone the chat set aside for longer; this browser's own list covers the moment before.
const TODAY_SHOWN = 5;
let todayMoreOpen = false; // the rest of the queue stays open across re-renders once opened
const notToday = () => {
  let mine = [];
  try { mine = JSON.parse(store.get(`hearth.notToday.${G.today}`) ?? "[]"); } catch {}
  return [...mine, ...(S.setAside ?? []).map((a) => a.name)];
};
function todayQueue() {
  const now = Date.now(), hidden = new Set(notToday());
  const recent = new Map((S.drafts ?? []).filter((d) => daysUntil(d.date) >= -7).map((d) => [d.name, d]));
  const out = [];
  for (const p of G.plants) {
    if (hidden.has(p.name) || (p.lastTended === G.today && !p.waitingSince)) continue;
    const why = [];
    const add = (score, text, act) => why.push({ score, text, act });
    if (p.waitingSince) {
      const over = (now - p.waitingSince) / DAY_MS / p.replyWithin;
      add(80 + Math.min(40, over * 20), `wrote ${agoMs(p.waitingSince)}, waiting on you`, "reply");
    }
    const b = p.nextBirthday;
    if (b && b.in <= 2) add(b.in === 0 ? 130 : 90 - b.in * 10, `birthday ${birthdayWhen(b.in)}`, "birthday");
    const w = G.thisWeek.find((t) => t.name === p.name && !t.done);
    if (w) add(70, `this week's tending${w.gesture ? `: ${w.gesture}` : ""}`, "tend");
    const d = recent.get(p.name);
    if (d) add(60, `a draft to finish${d.title ? `: ${d.title}` : ""}`, "finish");
    const until = p.watch ? daysUntil(p.watch.until) : null;
    if (until != null && until >= 0 && until <= 2) add(55, `watching, ${until === 0 ? "ends today" : `ends in ${until} day${until > 1 ? "s" : ""}`}${p.watch.why ? `: ${p.watch.why}` : ""}`, "write");
    if (["core", "close", "new"].includes(p.ring) && ["thirsty", "wilting"].includes(p.thirst) && !p.waitingSince)
      add((p.thirst === "wilting" ? 50 : 35) + Math.min(15, (p.daysSince ?? 0) / p.interval), sinceText(p), "write");
    if (!why.length) continue;
    why.sort((a, b) => b.score - a.score);
    const r = rhythmOf(p.name);
    const around = r && (now - r.lastReceived < 15 * 60_000 || (r.lift >= 1.5 && r.n >= 20));
    const score = why[0].score + why.slice(1).reduce((a, x) => a + x.score / 10, 0) + (p.pinned != null ? 10 : 0) + (around ? 15 : 0);
    out.push({ p, why, score, around, rhythm: r, draft: d, gesture: w?.gesture });
  }
  return out.sort((a, b) => b.score - a.score);
}
function todayAction(x) {
  const { p, why } = x, n = esc(p.name), lead = why[0].act;
  const best = x.rhythm ? ` (${rhythmLine(x.rhythm)})` : "";
  const run = (label, prompt) => `<button class="tiny" data-run="${esc(prompt)}">${label}</button>`;
  if (lead === "reply") return run("Reply", `/beeper:thread-reply ${p.name}${best}`);
  if (lead === "birthday") return run("Write", `/beeper:thread-reply ${p.name} — their birthday is ${p.nextBirthday.date}${best}`);
  if (lead === "finish") return run("Finish", `/beeper:thread-reply ${p.name} — finish the draft of ${x.draft.date}${x.draft.title ? `: ${x.draft.title}` : ""}`);
  if (lead === "tend") return run("Write", `/beeper:thread-reply ${p.name} — gesture: ${x.gesture ?? ""}${best}`);
  return run("Write", `/beeper:thread-reply ${p.name}${best}`);
}
// Before Today asks anything of you, it asks how much you have. The answer is kept in this browser for the day
// only, and tomorrow it asks again. "Nothing" needs no reason and gets no "are you sure".
const CAPACITY = { full: "Full", some: "Half full", none: "Empty" };
const capacityKey = () => `hearth.capacity.${G.today}`;
const capacity = () => { const c = store.get(capacityKey()); return c in CAPACITY ? c : null; };
// A jar with a lid, filled to the day's level. The fill is clipped to the glass so its wavy top stays inside.
const JAR_TOP = { full: 22, some: 38, none: 56 };
let jarN = 0;
function jar(c) {
  const id = `jar${++jarN}`, top = JAR_TOP[c];
  const glass = "M14 16h20a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V22a6 6 0 0 1 6-6z";
  const fill = c === "none" ? "" : `<path clip-path="url(#${id})" class="jar-fill" d="M4 ${top}q5-3 10 0t10 0t10 0t10 0V60H4z"/>`;
  return `<svg class="jar jar-${c}" viewBox="0 0 48 60" aria-hidden="true"><defs><clipPath id="${id}"><path d="${glass}"/></clipPath></defs>
    ${fill}<path class="jar-glass" d="${glass}"/><path class="jar-neck" d="M16 16v-4h16v4"/><rect class="jar-lid" x="14" y="6" width="20" height="6" rx="1.5"/></svg>`;
}
const capacityChange = (c) => `<button class="linkish capacity-change" data-capacity="" title="Change today's answer">${jar(c)}${esc(CAPACITY[c].toLowerCase())} today · change</button>`;
// The one person for a day with a little: someone reaching toward you or a glad date, not a draft to finish or a silence to break.
const EASY = ["reply", "birthday", "tend"];
function capacityAsk() {
  const opt = (c, hint) => `<button class="capacity-opt" data-capacity="${c}">${jar(c)}<strong>${CAPACITY[c]}</strong><span class="muted">${hint}</span></button>`;
  return `<section class="panel today-panel capacity-ask"><h2>Today <span class="sub">before anyone else: how full is your jar?</span></h2>
    <div class="capacity-opts">${opt("full", "show me who to reach")}${opt("some", "one person, an easy one")}${opt("none", "nobody today")}</div></section>`;
}
function capacityEmpty() {
  const run = (label, prompt) => `<button class="tiny" data-run="${esc(prompt)}">${label}</button>`;
  return `<section class="panel today-panel capacity-none"><h2>Today ${capacityChange("none")}</h2>
    <p>Then nobody today. The people on the map will still be here tomorrow.</p>
    <p class="muted">You can't tend from empty. For today, someone else can do the giving.</p>
    ${G.mesh?.held > 1 ? `<p class="held-line">${G.mesh.held} of your people also have each other. The circle holds when you can't.</p>` : ""}
    <div class="ops">${run("Ask someone for one small thing", "/kin:mutual-aid I'm depleted today and have nothing to give. Help me pick one person and make one small, concrete ask of them. Keep it light; don't ask me to tend anyone.")}
      ${run("Sit with it", "/inner-work:jung-therapist I'm depleted today, with no capacity to tend anyone. I want to sit with that, not fix it.")}</div></section>`;
}
function todaySection() {
  const cap = capacity();
  if (!cap) return capacityAsk();
  if (cap === "none") return capacityEmpty();
  const queue = todayQueue();
  const all = cap === "some" ? [queue.find((x) => EASY.includes(x.why[0].act)) ?? queue[0]].filter(Boolean) : queue;
  const list = all.slice(0, TODAY_SHOWN);
  const done = G.plants.filter((p) => p.lastTended === G.today).length;
  const doneLine = `${done ? `<span class="today-done">✓ ${done} tended today</span>` : ""}${capacityChange(cap)}`;
  if (!list.length)
    return `<section class="panel today-panel"><h2>Today ${doneLine}</h2><p class="muted">No one is asking for you today. The garden is watered.</p></section>`;
  const row = (x) => {
    const { p, why } = x;
    const when = x.rhythm ? (x.around ? `<span class="badge around-badge">around now</span>` : `<span class="muted today-when">${esc(rhythmWhen(x.rhythm))}</span>`) : "";
    return `<li data-wcard="${esc(p.name)}"><div class="today-head"><button class="linkish name" data-sheet="${esc(p.name)}">${esc(p.name)}</button>
        <span class="ring-tag">${esc(RING_NAME[p.ring])}</span>${when}</div>
      <div class="why">${esc(why[0].text)}</div>
      ${why.length > 1 ? `<div class="muted today-also">also ${why.slice(1).map((w) => esc(w.text)).join(" · ")}</div>` : ""}
      <div class="ops">${todayAction(x)}<button class="water tiny" data-water="${esc(p.name)}">Tended</button><button class="tiny ghost" data-not-today="${esc(p.name)}" title="Hide until tomorrow">Not today</button></div>
      <span class="wave" aria-hidden="true"></span></li>`;
  };
  const more = all.length - list.length;
  const sub = cap === "some" ? "one person, and that is plenty" : `${list.length === 1 ? "one person" : `${list.length} people`} to reach, most pressing first`;
  return `<section class="panel today-panel"><h2>Today <span class="sub">${sub}</span>${doneLine}</h2>
    <ul class="today-list">${list.map(row).join("")}</ul>
    ${more > 0 ? `<details class="today-more"${todayMoreOpen ? " open" : ""}><summary>${more} more, quieter</summary><ul class="today-list">${all.slice(TODAY_SHOWN).map(row).join("")}</ul></details>` : ""}</section>`;
}
document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-capacity]");
  if (!c) return;
  if (c.dataset.capacity) store.set(capacityKey(), c.dataset.capacity);
  else { try { localStorage.removeItem(capacityKey()); } catch {} }
  render();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-not-today]");
  if (!b) return;
  store.set(`hearth.notToday.${G.today}`, JSON.stringify([...notToday(), b.dataset.notToday]));
  fetch("/api/set-aside", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: b.dataset.notToday, days: 1 }) }).catch(() => {});
  render();
});

const BIRTHDAY_AHEAD = 45; // days of birthdays the Kin screen looks ahead
const SOON = 14; // a birthday this close puts a candle on the plant
const birthdayWhen = (n) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const birthdayDay = (date) => new Date(date + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

function birthdaysSection() {
  const ahead = G.plants
    .filter((p) => p.nextBirthday && p.nextBirthday.in <= BIRTHDAY_AHEAD)
    .sort((a, b) => a.nextBirthday.in - b.nextBirthday.in);
  if (!ahead.length) return "";
  return `<section class="panel"><h2>Birthdays ahead <span class="sub">the next ${BIRTHDAY_AHEAD} days</span></h2><ul class="frost">${ahead
    .map((p) => {
      const b = p.nextBirthday;
      return `<li class="${b.in <= 7 ? "near" : ""}"><button class="linkish name" data-sheet="${esc(p.name)}">🎂 ${esc(p.name)}</button>
        <span class="when">${esc(birthdayDay(b.date))} · ${birthdayWhen(b.in)}</span>
        <span class="ops"><button class="tiny" data-run="/beeper:thread-reply ${esc(p.name)} — their birthday is ${esc(b.date)}${b.in ? ` (${birthdayWhen(b.in)})` : " (today)"}">Write</button></span>
        <div class="why muted">${esc(RING_NAME[p.ring])} · ${esc(sinceText(p))}</div></li>`;
    })
    .join("")}</ul></section>`;
}

/** Threads whose last state is still unsent, from the conversation files: Finish picks the draft up where it was left. */
function draftsSection() {
  const drafts = S.drafts ?? [];
  if (!drafts.length) return "";
  const ago = (date) => {
    const n = Math.round((Date.parse(G.today) - Date.parse(date)) / 86_400_000);
    return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
  };
  const onMap = new Set(G.plants.map((p) => p.name));
  return `<section class="panel"><h2>Drafts waiting <span class="sub">written, not yet sent</span></h2><ul class="frost">${drafts
    .map((d) => `<li class="${Date.parse(G.today) - Date.parse(d.date) <= 2 * 86_400_000 ? "near" : ""}">
        ${onMap.has(d.name) ? `<button class="linkish name" data-sheet="${esc(d.name)}">✎ ${esc(d.name)}</button>` : `<span class="name">✎ ${esc(d.name)}</span>`}
        <span class="when">${esc(birthdayDay(d.date))} · ${ago(d.date)}</span>
        <span class="ops"><button class="tiny" data-run="/beeper:thread-reply ${esc(d.name)} — finish the draft of ${esc(d.date)}${d.title ? `: ${esc(d.title)}` : ""}">Finish</button></span>
        ${d.title ? `<div class="why muted">${esc(d.title)}</div>` : ""}</li>`)
    .join("")}</ul></section>`;
}

/* ---------- the forecast: the dated things ahead, day by day ---------- */

const WEATHER = { clear: ["☀️", "clear"], fair: ["🌤️", "one thing"], cloudy: ["⛅", "two things"], stormy: ["🌧️", "a full day"] };
const EVENT_GLYPH = { birthday: "🎂", watch: "⚑", now: "✦", listen: "👂" };
const MOON_GLYPH = { "new moon": "🌑", "full moon": "🌕" };
let forecastPick = null; // the day opened in the forecast; null for the first day with something on it

function forecastPrompt(f, scope) {
  const line = (date, e) => `- ${date} · ${e.what}${e.why ? ` (${e.why})` : ""}`;
  const ahead = f.days.flatMap((d) => [...d.events.map((e) => line(d.date, e)), ...(d.moon ? [`- ${d.date} · ${d.moon}`] : [])]);
  const carried = f.carried.map((e) => line(e.date, e));
  const about = scope === "kin" ? "the people: birthdays and who I'm watching, from the kin map and Hearth.md" : "inner work: the Now list, experiments to listen back to, and the moon, from Hearth.md and Rough Notes";
  return `Here is my Hearth forecast for ${f.today} to ${f.last}, ${about}:\n${ahead.join("\n") || "- nothing dated"}${
    carried.length ? `\n\nPassed but still in Hearth.md:\n${carried.join("\n")}` : ""
  }\n\n${scope === "kin" ? "Read the next two weeks of people with me: who to prepare something for now, which days are crowded, and which passed dates to close or move." : "Read the next two weeks of inner work with me: what to make room for, which dates to keep and which to let go."} Short, then ask me one question. Don't write anything to the vault unless I ask.`;
}

function forecastEvent(e, date) {
  const plant = e.name && plantOf(e.name);
  const who = plant ? `<button class="linkish name" data-sheet="${esc(e.name)}">${EVENT_GLYPH[e.kind]} ${esc(e.what)}</button>` : `<span class="name">${EVENT_GLYPH[e.kind]} ${esc(e.what)}</span>`;
  const op = e.kind === "birthday"
    ? `<button class="tiny" data-run="/beeper:thread-reply ${esc(e.name)} — their birthday is ${esc(date)}">Write</button>`
    : e.run ? `<button class="tiny" data-run="${esc(e.run)}">Begin</button>` : "";
  return `<li class="fc-${e.kind}">${who}${op ? `<span class="ops">${op}</span>` : ""}${e.why ? `<div class="why muted">${esc(e.why)}</div>` : ""}</li>`;
}

// Each screen forecasts its own world: Kin the people (birthdays, watch dates), Inner the inner work (Now, listen backs, the moon).
const FORECAST_KINDS = { kin: ["birthday", "watch"], inner: ["now", "listen"] };
const weatherFor = (n) => (n === 0 ? "clear" : n === 1 ? "fair" : n === 2 ? "cloudy" : "stormy");
function forecastSection(scope = "kin") {
  const all = S.forecast;
  if (!all) return "";
  const kinds = FORECAST_KINDS[scope];
  const days = all.days.map((d) => {
    const events = d.events.filter((e) => kinds.includes(e.kind)), moon = scope === "inner" ? d.moon : null;
    return { ...d, events, moon, weather: weatherFor(events.length) };
  });
  const f = { ...all, days, carried: all.carried.filter((e) => kinds.includes(e.kind)) };
  const busy = f.days.filter((d) => d.events.length);
  const pick = f.days.find((d) => d.date === forecastPick) ?? busy[0] ?? f.days[0];
  const cells = f.days.map((d, i) => {
    const [glyph, gloss] = WEATHER[d.weather];
    const label = `${birthdayDay(d.date)}: ${gloss}${d.moon ? `, ${d.moon}` : ""}`;
    return `<button class="fc-day ${d === pick ? "on" : ""} fc-${d.weather}" data-forecast="${esc(d.date)}" aria-pressed="${d === pick}" title="${esc(label)}" aria-label="${esc(label)}">
      <span class="fc-wd">${i === 0 ? "today" : new Date(d.date + "T12:00").toLocaleDateString("en-GB", { weekday: "short" })}</span>
      <span class="fc-n">${Number(d.date.slice(8))}</span>
      <span class="fc-sky" aria-hidden="true">${glyph}</span>
      <span class="fc-marks" aria-hidden="true">${d.events.map((e) => EVENT_GLYPH[e.kind]).join("")}${d.moon ? MOON_GLYPH[d.moon] : ""}</span>
    </button>`;
  }).join("");
  const when = pick.date === f.today ? "today" : birthdayDay(pick.date);
  const list = pick.events.length || pick.moon
    ? `<ul class="frost">${pick.events.map((e) => forecastEvent(e, pick.date)).join("")}${pick.moon ? `<li><span class="name">${MOON_GLYPH[pick.moon]} ${esc(pick.moon)}</span></li>` : ""}</ul>`
    : `<p class="muted">Nothing dated on ${esc(when)}: clear skies.</p>`;
  const carried = f.carried.length
    ? `<div class="label">Carried over <span class="muted">passed, still in Hearth.md</span></div><ul class="frost">${f.carried
        .map((e) => forecastEvent({ ...e, why: `${birthdayDay(e.date)}${e.why ? ` · ${e.why}` : ""}` }, e.date)).join("")}</ul>`
    : "";
  return `<section class="panel forecast" data-scope="${scope}"><h2>Forecast <span class="sub">${busy.length ? `${busy.length} of the next ${f.days.length} days hold something` : `the next ${f.days.length} days are clear`}</span>
      <button class="tiny ghost" data-run="${esc(forecastPrompt(f, scope))}" title="Ask your AI buddy to read the two weeks ahead with you">Read the weeks ahead</button></h2>
    <div class="fc-strip" role="group" aria-label="The next ${f.days.length} days">${cells}</div>
    <div class="label">${esc(when)}</div>${list}${carried}</section>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-forecast]");
  if (!b) return;
  forecastPick = b.dataset.forecast;
  for (const el of document.querySelectorAll(".forecast")) el.outerHTML = forecastSection(el.dataset.scope);
});

function frostSection() {
  const { pinned, watch } = S.config;
  if (!pinned.length && !watch.length) return "";
  const ws = [...watch].sort((a, b) => (day(a.until) || "9999").localeCompare(day(b.until) || "9999"));
  // A name that matches nobody on the Kin map has no sheet to open, so it reads as plain text.
  const strangers = new Set((S.config.notOnMap ?? []).map((n) => n.toLowerCase()));
  const who = (name) => (strangers.has(String(name).normalize("NFC").trim().toLowerCase())
    ? `<span class="name" title="Not on the Kin map">${esc(name)}</span>`
    : `<button class="linkish name" data-sheet="${esc(name)}">${esc(name)}</button>`);
  const row = (w) => {
    const n = daysUntil(w.until);
    const when = n == null ? "" : n < 0 ? "passed" : n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`;
    return `<li class="${n != null && n <= 7 ? "near" : ""}">${who(w.name)}
      ${w.until ? `<span class="when">${esc(day(w.until))} · ${when}</span>` : ""}<div class="why">${esc(w.why ?? "")}</div></li>`;
  };
  const anchors = pinned.map((p) => (typeof p === "string" ? { name: p } : p));
  return `<section class="panel"><h2>Focus</h2>
    ${anchors.length ? `<div class="label">Pinned</div><ul class="frost anchors">${anchors.map((a) => `<li>${who(a.name)}<div class="why">${esc(a.why ?? "")}</div></li>`).join("")}</ul>` : ""}
    ${ws.length ? `<div class="label">Watching</div><ul class="frost">${ws.map(row).join("")}</ul>` : ""}
  </section>`;
}

function weatherSection() {
  const w = S.kin.exists && S.kin.weakPoints;
  const other = S.kin.exists ? S.kin.other : [];
  if (!w && !other.length) return "";
  // A long running log (History) folds away at full width; short asides sit side by side.
  const isHistory = (o) => /^(history|changes)\b/i.test(o.heading);
  const history = other.filter(isHistory);
  const asides = other.filter((o) => !isHistory(o));
  return `${w ? `<section class="panel weather"><h2>${esc(w.heading)}</h2><div class="html">${w.html}</div></section>` : ""}
    ${asides.length ? `<div class="minis">${asides.map((o) => `<section class="panel mini"><h3>${esc(o.heading)}</h3><div class="html">${o.html}</div></section>`).join("")}</div>` : ""}
    ${history.map((o) => `<details class="panel journal kin-history"><summary><h2>${esc(o.heading)} <span class="sub">how the map has changed</span></h2></summary><div class="html">${o.html}</div></details>`).join("")}`;
}

function bedsSection() {
  if (!S.kin.exists) return "";
  const chips = ["all", "here", "land", "lisbon", "far"]
    .map((k) => `<button class="chip ${placeFilter === k ? "on" : ""}" data-filter="${k}">${k === "all" ? "all" : PLACE[k]}</button>`)
    .join("");
  const beds = S.kin.rings.map((r) => {
    const people = r.people.filter((p) => placeFilter === "all" || p.place === placeFilter);
    const rows = people.map((p0) => {
      const p = plantOf(p0.name) ?? p0;
      return `<li><button class="linkish row" data-sheet="${esc(p.name)}"><i class="tdot t-${esc(p.thirst ?? "unknown")}"></i><span class="name">${esc(p.name)}</span>
        ${p.place ? `<span class="pm place-${p.place}" title="${esc(p.placeLabel)}"></span>` : ""}
        ${p.draftsWaiting ? `<span class="badge">${p.draftsWaiting}✎</span>` : ""}
        <span class="since muted">${p.daysSince != null ? `${p.daysSince}d` : ""}</span></button></li>`;
    }).join("");
    return `<details class="bedlist" ${["core", "close"].includes(r.key) ? "open" : ""}><summary>${esc(r.title)} <span class="muted">${people.length}</span></summary>
      ${placeFilter === "all" && r.intro ? `<div class="intro html">${r.intro}</div>` : ""}
      <ul>${rows || `<li class="muted">No one here${placeFilter === "all" ? "" : " in this place"}.</li>`}</ul></details>`;
  }).join("");
  return `<section class="panel beds"><h2>Rings <span class="filters">${chips}</span></h2><div class="bedgrid">${beds}</div></section>`;
}

function soilSection() {
  const { psychology, territory } = S.inner;
  if (!psychology && !territory) return "";
  const col = (title, note) =>
    note ? `<div><div class="label">${esc(title)}${note.updated ? ` · ${esc(day(note.updated))}` : ""}</div>
      ${note.sections.map((s) => `<h3>${esc(s.heading)}</h3><div class="html">${s.html}</div>`).join("")}</div>` : "";
  // One open question from Own psychology, a new one each day, under the same veil as the note it comes from.
  const q = S.inner.question;
  const carry = q ? `<div class="carry"><div class="label">A question to carry today · from ${esc(q.from)}${q.of > 1 ? ` · one of ${q.of}` : ""}</div>
      <div class="html">${q.html}</div>
      <button class="tiny" data-run="${esc(`/inner-work:jung-therapist Sit with me on this open question from my case file (${q.from}): ${q.text}`)}" title="Ask your AI buddy to sit with this one">Sit with it</button></div>` : "";
  const veiled = S.config.innerVeiled && !unveiled.inner;
  return `<section class="panel soil"><h2>Inner work ${S.config.innerVeiled && unveiled.inner ? `<button class="tiny ghost" data-veil="inner">veil again</button>` : ""}</h2>
    <div class="veil ${veiled ? "veiled" : ""}">
      <div class="veil-body inner-cols">${carry}${col("Own psychology", psychology)}${col("Own territory", territory)}</div>
      <div class="veil-cover"><button data-unveil="inner">Tap to unveil</button></div>
    </div></section>`;
}

// The emergent-practice modes, shown under that skill in the main menu.
const PRACTICE_MODES = [
  ["cast", "cast a spell"], ["write a spell", "write a spell"], ["sit", "sit"], ["feel", "feel"],
  ["woes", "woes check-in"], ["the future", "write the future"], ["circle", "circle"], ["inventory", "inventory"],
];
const SKILL_MODES = { "/thinking:emergent-practice": PRACTICE_MODES };

const roman = (n) => [[50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]].reduce((out, [v, r]) => { while (n >= v) { out += r; n -= v; } return out; }, "");
function thinkingSection() {
  const t = S.thinking;
  if (!t) return "";
  const today = new Date().toISOString().slice(0, 10);
  const woes = (t.woes ?? []).map((w) => `<button class="chip" title="${esc(w.rhythm || "woe")}" data-run="/thinking:emergent-practice woes check-in with ${esc(w.name)}">${esc(w.name)}${w.rhythm ? ` <span class="muted">${esc(w.rhythm)}</span>` : ""}</button>`).join("");
  // Who is a woe is private: under the veil only the count shows, and the names are not in the page at all.
  const woeCount = (t.woes ?? []).length;
  const woesVeiled = S.config.innerVeiled && !unveiled.woes;
  const woesRow = !woes ? "" : woesVeiled
    ? `<div class="label">Woes</div><button class="woe-seal" data-unveil="woes" title="Break the seal to read"><span class="seal" aria-hidden="true">${woeCount}</span><span>${woeCount === 1 ? "one woe" : `${woeCount} woes`}, sealed<small>touch to break the seal</small></span></button>`
    : `<div class="label">Woes ${S.config.innerVeiled ? `<button class="tiny ghost" data-veil="woes">seal again</button>` : ""}</div><div class="chips">${woes}</div>`;
  const exp = t.experiments.map((e) => {
    const due = e.listenOn && e.listenOn <= today;
    return `<li><a href="${noteLink(e.name)}" target="_blank" rel="noopener" title="Open in a new window">${esc(e.name.replace(/^Emergent /, ""))}</a>
      ${e.listenOn ? `<span class="${due ? "badge" : "muted"}">listen ${due ? "now" : `on ${esc(e.listenOn)}`}</span>` : ""}
      ${due ? `<button class="tiny" data-run="/thinking:emergent listen back on ${esc(e.name)}">Listen back</button>` : ""}</li>`;
  }).join("");
  // No start button here: the menu already holds emergent practice and every mode of it.
  if (!t.exists && !woes) return `<section class="panel thinking"><h2>Practice</h2>
    <p class="muted">Nothing kept yet. The first practice starts the log and the spellbook; every mode is in the menu.</p></section>`;
  return `<section class="panel thinking"><h2>Practice</h2>
    <div class="inner-cols">
      <div>
        ${t.practices ? `<div class="label">Practices held</div><div class="html">${t.practices}</div>` : ""}
        ${t.recent ? `<div class="label">Lately</div><div class="html">${t.recent}</div>` : ""}
      </div>
      <div>
        ${woesRow}
        ${exp ? `<div class="label">Experiments</div><ul>${exp}</ul>` : ""}
      </div>
    </div></section>`;
}

/* ---------- the spellbook: a tome across the whole page ---------- */

// One spell opens each day on its own; the index on the left page turns to any other.
let spellOpen = null;
// The book stays shut until Alex opens it, and stays as he left it.
let bookOpen = localStorage.getItem("spellbookOpen") === "1";
function spellbookSection() {
  const book = S.thinking?.spellbook ?? [];
  if (!book.length) return "";
  const n = book.length;
  if (!bookOpen) return `<section class="panel tome-panel shut" id="spellbook">
    <header class="tome-head">
      <span class="tome-orn" aria-hidden="true">❦</span>
      <div><h2>Spellbook</h2><p class="tome-sub">${n} spells kept, the book is shut</p>
        <button class="cast" data-book="open"><span class="cast-star" aria-hidden="true">✦</span> Open the book</button></div>
      <span class="tome-orn flip" aria-hidden="true">❦</span>
    </header></section>`;
  const at = ((spellOpen ?? S.thinking.spellOfDay ?? 0) % n + n) % n;
  const s = book[at];
  const index = book.map((x, i) => `<li><button class="tome-entry" data-spell="${i}" ${i === at ? `aria-current="true"` : ""}>
      <span class="tome-n">${roman(i + 1)}</span><span class="tome-name">${esc(x.name)}</span></button></li>`).join("");
  let k = 0; // each line rises a breath after the one before
  const verse = s.verse.map((st) => `<p class="stanza">${st.map((l) => `<span class="line" style="--i:${k++}">${esc(l)}</span>`).join("")}</p>`).join("");
  return `<section class="panel tome-panel" id="spellbook">
    <header class="tome-head">
      <span class="tome-orn" aria-hidden="true">❦</span>
      <div><h2>Spellbook</h2><p class="tome-sub">${n} spells kept · ${spellOpen == null ? "today's spell lies open" : "turned to by hand"} · said aloud, slowly, breathing between lines</p>
        <button class="tiny ghost" data-book="shut">shut the book</button></div>
      <span class="tome-orn flip" aria-hidden="true">❦</span>
    </header>
    <div class="tome">
      <nav class="tome-left" aria-label="Spells"><ol>${index}</ol></nav>
      <article class="tome-right" tabindex="-1" aria-live="polite">
        <div class="sigil" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="38" stroke-dasharray="2 5"/><path d="M50 8 L86 71 L14 71 Z M50 92 L14 29 L86 29 Z"/></svg></div>
        <div class="spell-kicker">Spell ${roman(at + 1)}${spellOpen == null && at === S.thinking.spellOfDay ? " · for today" : ""}</div>
        <h3 class="spell-title">${esc(s.name)}</h3>
        ${s.for ? `<p class="spell-for"><span>for</span> ${esc(s.for)}</p>` : ""}
        <div class="incantation">${verse}</div>
        <div class="spell-foot">
          <button class="cast" data-cast="${esc(s.name)}"><span class="cast-star" aria-hidden="true">✦</span> Cast it</button>
          <div class="turn">
            <button class="turn-btn" data-dir="-1" data-spell="${(at - 1 + n) % n}" title="The spell before" aria-label="The spell before"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg></button>
            <button class="turn-btn" data-dir="1" data-spell="${(at + 1) % n}" title="The next spell" aria-label="The next spell"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button>
          </div>
        </div>
        ${s.ritual ? `<details class="ritual"><summary>The ritual around it</summary><div class="html">${s.ritual}</div></details>` : ""}
        ${s.origin ? `<div class="spell-origin html">${s.origin}</div>` : ""}
      </article>
    </div></section>`;
}
// On a phone the index is a ribbon that slides sideways; keep the open spell in the middle of it.
function settleTome() {
  const ribbon = $("#spellbook .tome-left");
  const here = ribbon?.querySelector("[aria-current]");
  if (!here || ribbon.scrollWidth <= ribbon.clientWidth) return;
  ribbon.scrollLeft = here.offsetLeft - (ribbon.clientWidth - here.offsetWidth) / 2;
}
// Turning a page: `dir` says which way it falls, so the new one slides in from that side.
function turnTo(i, dir = 0) {
  spellOpen = i;
  $("#spellbook").outerHTML = spellbookSection();
  const page = $("#spellbook .tome-right");
  if (dir) page.dataset.turn = dir > 0 ? "next" : "back";
  page.focus?.({ preventScroll: true });
  settleTome();
}
document.addEventListener("click", (e) => {
  const lid = e.target.closest("[data-book]");
  if (lid) {
    bookOpen = lid.dataset.book === "open";
    localStorage.setItem("spellbookOpen", bookOpen ? "1" : "0");
    $("#spellbook").outerHTML = spellbookSection();
    settleTome();
    return;
  }
  const turn = e.target.closest("[data-spell]");
  if (turn) {
    const at = $("#spellbook [aria-current]")?.dataset.spell;
    turnTo(+turn.dataset.spell, turn.dataset.dir ? +turn.dataset.dir : at == null ? 0 : +turn.dataset.spell - +at);
    return;
  }
  // Casting lights the verse line by line, then hands the spell to the practice.
  const cast = e.target.closest("[data-cast]");
  if (!cast) return;
  const page = cast.closest(".tome-right");
  const run = () => startNew(`/thinking:emergent-practice cast my spell "${cast.dataset.cast}"`);
  if (page.classList.contains("casting")) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return run();
  page.classList.add("casting");
  const lines = page.querySelectorAll(".line").length;
  setTimeout(run, Math.min(2400, 500 + lines * 120));
});
// A swipe across the open page turns it, like a real leaf: left for the next spell, right for the one before.
let leafStart = null;
document.addEventListener("touchstart", (e) => {
  const page = e.target.closest("#spellbook .tome-right");
  leafStart = page && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
document.addEventListener("touchend", (e) => {
  if (!leafStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - leafStart.x, dy = t.clientY - leafStart.y;
  leafStart = null;
  if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
  const n = S.thinking?.spellbook?.length ?? 0;
  const at = +($("#spellbook [aria-current]")?.dataset.spell ?? 0);
  if (n > 1) turnTo(((at + (dx < 0 ? 1 : -1)) % n + n) % n, dx < 0 ? 1 : -1);
}, { passive: true });

/* ---------- talk: who Alex talks to, live from Beeper ---------- */

// Messages per person are heavy-tailed, so the bell curve is fitted on a log scale:
// each step on the axis is ×10. Refetched every minute while the screen is open.
let talkDays = 7; // Patterns open on the last week; the buttons widen it
let talkTimer = null;
let T = null;
let SH = null; // shifts: warming, cooling, quiet, waiting
let UN = null; // direct chats with unread messages
let RH = null; // rhythms: when each kin person writes, how fast each side answers
// The folded parts stay as Alex left them across the minute's refetch.
let waitingMoreOpen = false;
let patternsOpen = false;
const DAY_MS = 86_400_000;
const n0 = (n) => n.toLocaleString("en");
const agoMs = (t) => { const d = Math.floor((Date.now() - t) / DAY_MS); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };

async function loadTalk() {
  clearInterval(talkTimer);
  talkTimer = setInterval(() => screen() === "talk" && !document.hidden && fetchTalk(), 60_000);
  if (!T || T.days !== talkDays) $("#talkScreen").innerHTML = `<section class="panel talk"><p class="muted">Counting…</p></section>`;
  await fetchTalk();
}
async function fetchTalk() {
  try {
    const [res, sh, un, rh] = await Promise.all([fetch(`/api/talk?days=${talkDays}`), fetch("/api/shifts").catch(() => null), fetch("/api/unread").catch(() => null), fetch("/api/rhythms").catch(() => null)]);
    const t = await res.json();
    if (t.error) throw new Error(t.error);
    T = t;
    const s = sh?.ok ? await sh.json() : null;
    SH = s && !s.error ? s : null;
    const u = un?.ok ? await un.json() : null;
    UN = u && !u.error ? u : null;
    const r = rh?.ok ? await rh.json() : null;
    RH = r && !r.error ? r : null;
  } catch (e) {
    $("#talkScreen").innerHTML = `<section class="panel talk"><h2>Who I talk to</h2><p class="muted">${esc(e.message)}</p></section>`;
    return;
  }
  renderTalk();
}

// Who is shifting: this month against the usual month over the three before. People on the kin
// map open their sheet; "Bring into the hearth" hands the shifts to /kin:hearth, which edits Hearth.md.
const SHIFT = {
  warming: { title: "Warming", hint: "a lot more than usual this month", line: (p) => `${p.recent} this month · usually ${Math.round(p.usual)}` },
  cooling: { title: "Cooling", hint: "well under the usual", line: (p) => `${p.recent} this month · usually ${Math.round(p.usual)}` },
  quiet: { title: "Gone quiet", hint: "had a rhythm, nothing this month", line: (p) => `usually ${Math.round(p.usual)} a month · last ${agoMs(Math.max(p.lastSent, p.lastReceived))}` },
  waiting: { title: "Waiting on you", hint: "they wrote last", line: (p) => `wrote ${agoMs(p.lastReceived)}` },
};
function shiftsPrompt() {
  const who = (key, p) => `${p.name}${p.ring ? ` (${p.ring})` : " (not on the kin map)"}: ${SHIFT[key].line(p)}`;
  const parts = Object.keys(SHIFT).filter((key) => SH[key].length)
    .map((key) => `${SHIFT[key].title}: ${SH[key].slice(0, 12).map((p) => who(key, p)).join("; ")}.`);
  return `/kin:hearth Also weigh what Beeper shows, message counts only (the last 30 days against the usual month over the 90 days before):\n${parts.join("\n")}\nUse it as one more signal for pinned, watch and the Now list. For people not on the kin map who are warming, suggest kin:map rather than adding them.`;
}
function shiftsSection() {
  if (!SH) return "";
  const row = (key, p) => {
    const name = p.ring ? `<button class="name" data-sheet="${esc(p.kin)}">${esc(p.name)}</button>` : `<span>${esc(p.name)}</span>`;
    const reply = key === "waiting" ? `<button class="tiny ghost" data-run="${esc(`/beeper:thread-reply ${p.name}`)}" title="Draft a reply">Reply</button>` : "";
    return `<li>${name}${p.ring ? `<span class="ring-tag">${esc(p.ring)}</span>` : ""}<small>${esc(SHIFT[key].line(p))}</small>${reply}</li>`;
  };
  const col = (key) => {
    const list = SH[key];
    const shown = list.slice(0, 6), more = list.slice(6);
    return `<div class="shift"><h4>${SHIFT[key].title} <span class="count">${list.length}</span></h4><p class="muted">${SHIFT[key].hint}</p>
      ${list.length ? `<ul>${shown.map((p) => row(key, p)).join("")}</ul>` : `<p class="muted">no one</p>`}
      ${more.length ? `<details><summary>${more.length} more</summary><ul>${more.map((p) => row(key, p)).join("")}</ul></details>` : ""}</div>`;
  };
  // "Waiting on you" lives at the top of the screen; here only how the month is moving.
  return `<h3>Who is shifting <span class="sub">this month against the usual month</span></h3>
    <div class="shifts">${Object.keys(SHIFT).filter((key) => key !== "waiting").map(col).join("")}</div>
    <div class="shift-bar"><button class="tool gardener" data-run="${esc(shiftsPrompt())}" title="Ask /kin:hearth to update pinned, watch and Now from these shifts">Bring into the hearth</button>
    <span class="muted">Kin map people first; tap one to open them.</span></div>`;
}

// Rhythms: when each kin person writes and how fast each side answers, from Beeper's timestamps.
// "Around now" is who is likely to be on their phone this hour; the sheet shows anyone's rhythm.
const WEEKDAY = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const minsText = (m) => (m < 60 ? `~${Math.max(1, m)} min` : m < 1440 ? `~${Math.round(m / 60)} h` : `~${Math.round(m / 1440)} days`);
const inPeak = (r, h) => (r.peak.from < r.peak.to ? h >= r.peak.from && h < r.peak.to : h >= r.peak.from || h < r.peak.to);
const rhythmOf = (name) => RH?.people.find((r) => r.name === name) ?? null;
function rhythmWhen(r) {
  const h = new Date().getHours();
  if (inPeak(r, h)) return "this is their hour";
  const n = (r.peak.from - h + 24) % 24;
  return `their hours start in ${n} h`;
}
function rhythmLine(r) {
  const top = r.weekdays.indexOf(Math.max(...r.weekdays));
  return [
    `writes most ${r.peak.from}–${r.peak.to}h${r.weekdays[top] > r.n / 4 ? `, ${WEEKDAY[top]}` : ""}`,
    r.theyAnswer != null ? `answers you in ${minsText(r.theyAnswer)}` : "",
    r.youAnswer != null ? `you answer in ${minsText(r.youAnswer)}` : "",
  ].filter(Boolean).join(" · ");
}
/** Their messages over the 24 hours as small bars, this hour marked. */
function rhythmSpark(r) {
  const max = Math.max(...r.hours, 1), h = new Date().getHours();
  const bars = r.hours.map((c, i) => `<rect x="${i * 5}" y="${20 - (c / max) * 18}" width="4" height="${Math.max(1, (c / max) * 18)}" rx="1" class="${i === h ? "now" : inPeak(r, i) ? "peak" : ""}"><title>${i}h · ${c}</title></rect>`).join("");
  return `<svg class="spark" viewBox="0 0 120 22" width="120" height="22" role="img" aria-label="When they write, by hour; now is ${h}h">${bars}</svg>`;
}
function rhythmBox(name) {
  if (!S.beeper) return "";
  const r = rhythmOf(name);
  if (!RH) return `<div class="sheet-box rhythm-box" data-rhythm="${esc(name)}"><strong>🕰 Rhythm</strong><p class="muted">Reading Beeper…</p></div>`;
  if (!r) return `<div class="sheet-box rhythm-box" data-rhythm="${esc(name)}"><strong>🕰 Rhythm</strong><p class="muted">Too few messages in the last half year to know their hours.</p></div>`;
  // The mirror: when Alex is much slower than they are, say so gently.
  const slow = r.youAnswer != null && r.theyAnswer != null && r.youAnswer > 60 && r.youAnswer > 3 * r.theyAnswer;
  return `<div class="sheet-box rhythm-box" data-rhythm="${esc(name)}"><strong>🕰 Rhythm</strong> <span class="muted">${esc(rhythmWhen(r))}</span>
    <p>${rhythmSpark(r)}</p><p>${esc(rhythmLine(r))}</p>
    ${slow ? `<p class="muted">They answer faster than you do; a short line in their hours goes a long way.</p>` : ""}</div>`;
}
let rhLoading = false;
async function loadRhythms() {
  // Once, then again when ten minutes old, so "around now" follows the clock.
  if (rhLoading || !S.beeper || (RH && Date.now() - RH.at < 600_000)) return;
  rhLoading = true;
  try {
    const r = await (await fetch("/api/rhythms")).json();
    if (r.error) return;
    RH = r;
  } catch { return; } finally { rhLoading = false; }
  const box = $("#sheet[open] .rhythm-box");
  if (box) box.outerHTML = rhythmBox(box.dataset.rhythm);
  const today = $(".today-panel");
  if (today) today.outerHTML = todaySection();
  const came = $(".came-panel");
  if (came) came.outerHTML = cameSection();
}
function aroundSection() {
  if (!RH) return "";
  const list = RH.around.map(rhythmOf).filter(Boolean).slice(0, 3);
  const row = (r) => {
    const fresh = Date.now() - r.lastReceived < 15 * 60_000;
    const prompt = `/beeper:thread-reply ${r.name} — they are likely around now (${rhythmLine(r)}), so a line now may turn into a live chat`;
    return `<li><button class="name" data-sheet="${esc(r.name)}">${esc(r.name)}</button><span class="ring-tag">${esc(r.ring)}</span>
      ${rhythmSpark(r)}<small>${fresh ? `wrote ${esc(agoMs(r.lastReceived))} · ` : ""}${esc(rhythmLine(r))}</small>
      <button class="tiny ghost" data-run="${esc(prompt)}" title="Draft a line while they're around">Write now</button></li>`;
  };
  return `<h3>Around now <span class="sub">kin who usually write at this hour, from half a year of timestamps</span></h3>
    ${list.length ? `<ul class="around">${list.map(row).join("")}</ul>` : `<p class="muted">No one's usual hour. A message now will likely wait until later.</p>`}`;
}

// Who is around this hour, shown first; the waiting list leaves them out, so each person shows once.
const aroundNames = () => new Set((RH?.around ?? []).map(rhythmOf).filter(Boolean).slice(0, 3).map((r) => r.name));

// One list of everyone who wrote last: Beeper's "they wrote last", its unread chats, and the
// garden's reply clock folded together, one row per person. Past twice their window is a soft
// mark, not an alarm. Three show; the rest wait folded.
function waitingSection() {
  const byKey = new Map();
  const get = (key, base) => byKey.get(key) ?? byKey.set(key, { ...base, since: 0, count: 0, messages: [], reactions: [], late: false }).get(key);
  for (const p of SH?.waiting ?? []) {
    const w = get(p.kin || p.name, { name: p.name, kin: p.kin, ring: p.ring });
    w.since = Math.max(w.since, p.lastReceived);
  }
  for (const c of UN?.chats ?? []) {
    const w = get(c.kin || c.name, { name: c.name, kin: c.kin, ring: c.ring });
    w.since = Math.max(w.since, c.last);
    Object.assign(w, { count: c.count, messages: c.messages, reactions: c.reactions });
  }
  const answered = (p) => SH?.all?.some((c) => c.kin === p.name && c.lastSent > p.waitingSince);
  for (const p of G?.plants ?? []) {
    if (!p.waitingSince || !p.replyWithin || answered(p)) continue;
    if ((Date.now() - p.waitingSince) / DAY_MS / p.replyWithin <= 2) continue;
    const w = get(p.name, { name: p.name, kin: p.name, ring: p.ring ?? "" });
    w.since = Math.max(w.since, p.waitingSince);
    w.late = true;
  }
  const around = aroundNames();
  const list = [...byKey.values()]
    .filter((w) => !around.has(w.kin) && !around.has(w.name))
    .sort((a, b) => b.late - a.late || !!b.ring - !!a.ring || b.since - a.since);
  if (!list.length) return `<h3>Waiting on you</h3><p class="muted">No one is waiting on a reply.</p>`;
  const when = (t) => {
    const d = new Date(t), today = new Date().toDateString() === d.toDateString();
    return today ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short" });
  };
  const row = (w) => {
    const name = w.ring ? `<button class="name" data-sheet="${esc(w.kin)}">${esc(w.name)}</button>` : `<span class="name">${esc(w.name)}</span>`;
    const newest = w.messages.at(-1);
    const line = newest
      ? `<li><time>${esc(when(newest.at))}</time><span class="${newest.type === "TEXT" ? "" : "media"}">${esc(newest.text)}</span></li>`
      : w.reactions.length ? `<li class="reacted">reacted ${esc(w.reactions.join(" "))}</li>` : "";
    const meta = [w.count ? `${w.count} new` : "", w.since ? `wrote ${agoMs(w.since)}` : ""].filter(Boolean).join(" · ");
    return `<li class="unread-chat${w.late ? " late" : ""}"><div class="unread-head">${name}${w.ring ? `<span class="ring-tag">${esc(w.ring)}</span>` : ""}
        ${w.late ? `<span class="late-tag" title="Past twice their usual reply window">a while now</span>` : ""}
        <small>${esc(meta)}</small>
        <button class="tiny ghost" data-run="${esc(`/beeper:thread-reply ${w.name}`)}" title="Draft a reply">Reply</button></div>
      ${line ? `<ul class="unread-lines">${line}</ul>` : ""}</li>`;
  };
  const shown = list.slice(0, 3), more = list.slice(3);
  return `<h3>Waiting on you <span class="sub">they wrote last · no rush, one at a time</span></h3>
    <ul class="unread-list waiting-list">${shown.map(row).join("")}</ul>
    ${more.length ? `<details class="waiting-more"${waitingMoreOpen ? " open" : ""}><summary>and ${more.length} more</summary><ul class="unread-list waiting-list">${more.map(row).join("")}</ul></details>` : ""}`;
}

function renderTalk() {
  const P = T.people, N = P.length;
  // The top is about people: who is around, then who is waiting. Everything counted is folded under Patterns.
  const head = `<h2>Who I talk to <span class="sub">direct chats on Beeper · updated ${new Date(T.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></h2>
    ${aroundSection()}
    ${waitingSection()}`;
  const bar = `<div class="talk-bar"><div class="talk-days" role="group" aria-label="Time window">${[7, 30, 90, 365].map((d) => `<button class="ghost" data-talk-days="${d}" aria-pressed="${d === talkDays}">${d === 7 ? "Last week" : d === 365 ? "1 year" : `${d} days`}</button>`).join("")}</div>
    <button class="ghost" data-talk-refresh title="Count again from Beeper">↻ Refresh</button></div>`;
  const patterns = (inner) => `<details class="patterns"${patternsOpen ? " open" : ""}><summary>Patterns <span class="sub">counts, shifts and curves, when you're curious</span></summary>${bar}${inner}</details>`;
  if (!N) { $("#talkScreen").innerHTML = `<section class="panel talk">${head}${patterns(`<p class="muted">No direct messages in this window.</p>`)}</section>`; return; }
  const total = P.reduce((a, p) => a + p.total, 0);
  const xs = P.map((p) => Math.log10(p.total));
  const mu = xs.reduce((a, b) => a + b, 0) / N;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mu) ** 2, 0) / N) || 0.3;
  const z = (p) => (Math.log10(p.total) - mu) / sd;
  const top5 = P.slice(0, 5).reduce((a, p) => a + p.total, 0);
  const tiles = [[N, "people"], [n0(total), "messages"], [P[Math.floor(N / 2)].total, "with the median person"], [`${Math.round((top5 / total) * 100)}%`, "go to the top 5"]]
    .map(([b, s]) => `<div class="talk-tile"><b>${b}</b><span>${s}</span></div>`).join("");

  // The spread: soft histogram and curve, the usual range shaded, then a dot per person below.
  // Drawn at the card's real width, so text stays 12px on a phone instead of shrinking with the chart.
  const W = Math.round(Math.min(1000, Math.max(280, ($("#talkScreen").clientWidth || 1000) - 76)));
  const narrow = W < 560;
  const L = 8, R = 8, top = 40, base = narrow ? 150 : 190, bw = 0.2, r = narrow ? 5 : 6, step = 2 * r + 3;
  const minX = -0.05, maxX = Math.max(xs[0], mu + 2.5 * sd) + 0.15;
  const X = (v) => L + ((v - minX) / (maxX - minX)) * (W - L - R);
  const bins = Array.from({ length: Math.ceil(maxX / bw) }, () => 0);
  xs.forEach((v) => bins[Math.min(bins.length - 1, Math.floor(v / bw))]++);
  const pdf = (v) => (Math.exp(-((v - mu) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI))) * N * bw;
  const ymax = Math.max(...bins, pdf(mu)) * 1.1, Y = (c) => base - (c / ymax) * (base - top);
  const lo = Math.max(minX, mu - sd), hi = Math.min(maxX, mu + sd);
  let g = `<defs><linearGradient id="spreadFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="fill-top"/><stop offset="1" class="fill-bottom"/></linearGradient></defs>`;
  g += `<rect x="${X(lo)}" y="${top - 8}" width="${X(hi) - X(lo)}" height="${base - top + 8}" rx="10" class="band"/>`;
  for (let e = 0; e <= maxX; e++) g += `<line x1="${X(e)}" x2="${X(e)}" y1="${top}" y2="${base}" class="grid"/><text x="${X(e)}" y="${base + 20}" text-anchor="middle">${n0(10 ** e)}</text>`;
  bins.forEach((c, i) => {
    if (!c) return;
    const x = X(i * bw) + 1, w = X((i + 1) * bw) - X(i * bw) - 2, y = Y(c), rr = Math.min(4, w / 2);
    g += `<path d="M${x},${base}V${y + rr}q0,-${rr} ${rr},-${rr}h${w - 2 * rr}q${rr},0 ${rr},${rr}V${base}Z" class="bin"/>`;
  });
  let d = "";
  for (let v = minX; v <= maxX; v += 0.02) d += `${d ? "L" : "M"}${X(v).toFixed(1)},${Y(pdf(v)).toFixed(1)}`;
  g += `<path d="${d}L${X(maxX).toFixed(1)},${base}L${X(minX).toFixed(1)},${base}Z" class="area"/><path d="${d}" class="curve"/>`;
  const tw = narrow ? 92 : 104;
  g += `<line x1="${X(mu)}" x2="${X(mu)}" y1="${Y(pdf(mu))}" y2="${base}" class="mu"/>
    <rect x="${X(mu) - tw / 2}" y="${Y(pdf(mu)) - 30}" width="${tw}" height="22" rx="11" class="pill"/>
    <text x="${X(mu)}" y="${Y(pdf(mu)) - 15}" text-anchor="middle" class="ink">typical · ${Math.round(10 ** mu)}</text>`;
  g += `<line x1="${L}" x2="${W - R}" y1="${base}" y2="${base}" class="axis"/>`;
  const dots = [];
  [...P].reverse().forEach((p) => {
    const x = X(Math.log10(p.total));
    let k = 0;
    while (dots.some((o) => o.k === k && Math.abs(o.x - x) < step)) k++;
    dots.push({ x, k, p, cy: base + 62 + k * step });
  });
  const H = base + 62 + (Math.max(...dots.map((o) => o.k)) + 1) * step + 10;
  g += `<text x="${L}" y="${base + 40}" class="axis-label">fewer messages</text><text x="${W - R}" y="${base + 40}" text-anchor="end" class="axis-label">more messages →</text>`;
  dots.forEach((o) => { g += `<circle cx="${o.x}" cy="${o.cy}" r="${r}" class="${Date.now() - o.p.last < 14 * DAY_MS ? "dot" : "dot quiet"}"/>`; });
  dots.forEach((o) => { g += `<circle cx="${o.x}" cy="${o.cy}" r="${r + 5}" class="hit" data-talk="${P.indexOf(o.p)}"/>`; });
  const far = P.filter((p) => z(p) > 2);

  // Most frequent: one rounded track per person, sent and received as two segments with a gap.
  const top20 = P.slice(0, 20), bh = 12, rowH = 34, LW = narrow ? 104 : 170, VW = narrow ? 52 : 130, BW = W - LW - VW - 12, bmax = P[0].total, cut = narrow ? 13 : 22;
  const bars = top20.map((p, i) => {
    const y = i * rowH, by = y + (rowH - bh) / 2, ws = (p.sent / bmax) * BW, wr = (p.received / bmax) * BW, gapW = ws > 0 && wr > 0 ? 2 : 0;
    return `<g data-talk="${i}" class="row"><rect x="0" y="${y + 2}" width="${W}" height="${rowH - 4}" rx="8" class="hit"/>
      <text x="8" y="${y + rowH / 2 + 4}" class="name">${esc(p.name.length > cut ? p.name.slice(0, cut - 1) + "…" : p.name)}</text>
      <rect x="${LW}" y="${by}" width="${BW}" height="${bh}" rx="${bh / 2}" class="track"/>
      ${ws > 0 ? `<rect x="${LW}" y="${by}" width="${Math.max(ws, bh)}" height="${bh}" rx="${bh / 2}" class="sent"/>` : ""}
      ${wr > 0 ? `<rect x="${LW + ws + gapW}" y="${by}" width="${Math.max(wr - gapW, bh)}" height="${bh}" rx="${bh / 2}" class="received"/>` : ""}
      <text x="${W - 8}" y="${y + rowH / 2 + 4}" text-anchor="end"><tspan class="value">${n0(p.total)}</tspan>${narrow ? "" : `<tspan dx="6">· ${agoMs(p.last)}</tspan>`}</text></g>`;
  }).join("");
  const rows = P.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${esc(p.nets.join(", "))}</td><td class="n">${p.sent}</td><td class="n">${p.received}</td><td class="n">${p.total}</td><td class="n">${z(p).toFixed(1)}</td><td>${agoMs(p.last)}</td></tr>`).join("");
  const span = talkDays === 7 ? "week" : talkDays === 365 ? "year" : `${talkDays} days`;

  $("#talkScreen").innerHTML = `<section class="panel talk">${head}${patterns(`
    <div class="talk-tiles">${tiles}</div>
    ${shiftsSection()}
    <div class="chart-card">
      <div class="chart-head"><h3>How your attention spreads</h3><span class="sub">last ${span}</span></div>
      <p class="muted">Each dot is a person, placed by how many messages you exchanged. The shaded band is your usual range; each step to the right is ten times more.</p>
      <div class="talk-legend"><span><i class="dot"></i>talked in the last 14 days</span><span><i class="dot quiet"></i>quiet for 14+ days</span></div>
      <svg class="talk-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="How many messages you exchanged with each person">${g}</svg>
      ${far.length ? `<p class="muted">Far beyond your usual range: ${far.map((p) => esc(p.name)).join(", ")}.</p>` : ""}
    </div>
    <div class="chart-card">
      <div class="chart-head"><h3>Most frequent</h3><span class="sub">top ${top20.length} · last ${span}</span></div>
      <div class="talk-legend"><span><i class="sent"></i>sent by me</span><span><i class="received"></i>received</span></div>
      <svg class="talk-svg" viewBox="0 0 ${W} ${top20.length * rowH}" width="${W}" height="${top20.length * rowH}" role="img" aria-label="The ${top20.length} people you exchange most messages with">${bars}</svg>
    </div>
    <details><summary>Everyone, as a table</summary><table class="talk-table"><tr><th>#</th><th>Person</th><th>Where</th><th class="n">Sent</th><th class="n">Received</th><th class="n">Total</th><th class="n">σ</th><th>Last</th></tr>${rows}</table></details>`)}
  </section>`;
}

$("#talkScreen").addEventListener("click", (e) => {
  const d = e.target.closest("[data-talk-days]");
  if (d) { talkDays = Number(d.dataset.talkDays); loadTalk(); }
  if (e.target.closest("[data-talk-refresh]")) fetchTalk();
  // The toggle lands after this click, so read the state on the next tick.
  if (e.target.closest("details.patterns > summary")) setTimeout(() => { patternsOpen = !!$("#talkScreen details.patterns")?.open; });
  if (e.target.closest("details.waiting-more > summary")) setTimeout(() => { waitingMoreOpen = !!$("#talkScreen details.waiting-more")?.open; });
});
// The card for a dot or a bar, under the pointer or finger, kept inside the screen.
function showTalkTip(e) {
  const h = e.target.closest("[data-talk]"), tip = talkTip();
  if (!h || !T) { tip.hidden = true; return; }
  const p = T.people[Number(h.dataset.talk)];
  tip.innerHTML = `<strong>${esc(p.name)}</strong><br>${n0(p.total)} messages (${p.sent} sent · ${p.received} received)<br>last ${agoMs(p.last)} · ${esc(p.nets.join(", "))}`;
  tip.hidden = false;
  tip.style.left = `${Math.max(8, Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8))}px`;
  tip.style.top = `${e.clientY + 14 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 14 : e.clientY + 14}px`;
}
$("#talkScreen").addEventListener("mousemove", showTalkTip);
$("#talkScreen").addEventListener("mouseleave", () => { talkTip().hidden = true; });
// Phones have no hover: a tap on a dot or a bar shows the same card, a tap elsewhere hides it.
$("#talkScreen").addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") showTalkTip(e); });
let talkResize;
window.addEventListener("resize", () => { clearTimeout(talkResize); talkResize = setTimeout(() => screen() === "talk" && T && renderTalk(), 200); });
// Its own tooltip: the kin one lives inside the hidden kin screen.
function talkTip() {
  let t = $("#talkTip");
  if (!t) { t = Object.assign(document.createElement("div"), { id: "talkTip", className: "tip talk-tip", hidden: true }); document.body.append(t); }
  return t;
}

/* ---------- servers: which Hearth this is, and the others to connect to ---------- */

const serverName = (o) => { const h = new URL(o).hostname; return /^(127\.|localhost$)/.test(h) ? "this Mac" : h.split(".")[0]; };
$("#serverHere").textContent = serverName(location.origin);
// A no-cors fetch of an open file resolves when the server is up, whatever it answers.
const serverUp = (o) => Promise.race([
  fetch(`${o}/favicon.svg?ping=${Date.now()}`, { mode: "no-cors", cache: "no-store" }).then(() => true, () => false),
  new Promise((r) => setTimeout(() => r(false), 5000)),
]);
function openServers() {
  const list = S?.config?.servers ?? [];
  const all = list.includes(location.origin) ? list : [location.origin, ...list];
  $("#serverList").innerHTML = all.map((o, i) => {
    const here = o === location.origin;
    return `<li class="${here ? "here" : ""}"><i class="${here ? "up" : ""}" data-server="${i}"></i>
      <span class="who"><strong>${esc(serverName(o))}</strong><small>${esc(new URL(o).host)}${list.includes(o) ? "" : " · not in Hearth.md"}</small></span>
      ${here ? `<span class="state">connected</span>` : `<span class="state" data-server-state="${i}">checking…</span><a class="connect" href="${esc(o + location.pathname + location.hash)}" title="Connect to ${esc(serverName(o))}" aria-label="Connect to ${esc(serverName(o))}">🔌</a>`}</li>`;
  }).join("") || `<li>No servers listed yet: add <code>servers:</code> to Hearth.md.</li>`;
  $("#servers").showModal();
  all.forEach(async (o, i) => {
    if (o === location.origin) return;
    const up = await serverUp(o);
    $(`[data-server="${i}"]`)?.setAttribute("class", up ? "up" : "down");
    const st = $(`[data-server-state="${i}"]`);
    if (st) st.textContent = up ? "up" : "not answering";
  });
}
$("#serversOpen").addEventListener("click", openServers);
$("#servers").addEventListener("click", (e) => { if (e.target === $("#servers")) $("#servers").close(); });

/* ---------- screens ---------- */

// Inner is the first screen; the kin garden is #kin; who Alex talks to is #talk.
// Talk needs Beeper on this machine; without it the tab goes away and #talk falls back to Inner.
const screen = () => (location.hash === "#kin" ? "kin" : location.hash === "#talk" && S?.beeper ? "talk" : "inner");
// The line under the date belongs to the screen: practice on Inner, contact on Kin, Beeper on Talk.
function headerLine(s) {
  if (!G) return;
  const week = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(G.today) - (6 - i) * 864e5).toISOString().slice(0, 10));
  const dots = (days, word) => `<span class="dots">${days.map((d) => `<i class="${d.on ? "on" : ""}" title="${esc(d.date)}${d.on ? ` · ${word}` : ""}"></i>`).join("")}</span>`;
  if (s === "talk") { $("#rhythm").innerHTML = `<span class="muted">📊 direct chats, live from Beeper · counts and times, never the words</span>`; return; }
  if (s === "inner") {
    const lit = new Set([...(S.thinking?.days ?? []), ...(S.innerScreen?.proprioception?.days ?? [])]);
    const days = week.map((date) => ({ date, on: lit.has(date) })), n = days.filter((d) => d.on).length;
    $("#rhythm").innerHTML = `${dots(days, "practised")}<span class="muted">${n ? `practised on ${n} of the last 7 days` : "no practice logged this week yet"}</span>`;
    return;
  }
  const active = G.rhythm.filter((r) => r.active).length;
  $("#rhythm").innerHTML = G.rhythm.length
    ? `${dots(G.rhythm.map((r) => ({ date: r.date, on: r.active })), "in touch")}<span class="muted">${active ? `in touch on ${active} of the last 7 days` : "a quiet week so far"}</span>`
    : "";
}
function showScreen() {
  const s = screen();
  document.querySelectorAll('[data-screen="talk"]').forEach((a) => (a.hidden = !S?.beeper));
  $("#kinScreen").hidden = s !== "kin";
  $("#innerScreen").hidden = s !== "inner";
  $("#talkScreen").hidden = s !== "talk";
  if (s === "talk") loadTalk(); else clearInterval(talkTimer);
  document.body.dataset.screen = s;
  headerLine(s);
  placeholder();
  document.querySelectorAll("[data-screen]").forEach((a) => a.setAttribute("aria-current", a.dataset.screen === s ? "page" : "false"));
}
window.addEventListener("hashchange", () => { showScreen(); window.scrollTo(0, 0); });

function proprioceptionSection() {
  const p = S.innerScreen?.proprioception;
  if (!p) return "";
  const moments = p.moments.map((m) => `<h3>${esc(m.title || "a moment")} <span class="sub">${esc(m.date)}</span></h3><div class="html">${m.html}</div>`).join("");
  return `<section class="panel"><h2>Proprioception <span class="sub">${p.count} moment${p.count === 1 ? "" : "s"}</span>
      <button class="tiny" data-run="/inner-work:proprioception">A moment</button></h2>
    ${moments || `<p class="muted">No moments logged yet.</p>`}
    ${p.weekly ? `<div class="label">Weekly</div><div class="html">${p.weekly}</div>` : ""}</section>`;
}

function coordinationSection() {
  const c = S.innerScreen?.coordination;
  if (!c) return "";
  return `<section class="panel"><h2>Coordination partner <button class="tiny" data-run="/thinking:coordination-partner">Check in</button></h2>
    ${c.sections.slice(0, 2).map((x) => `<h3>${esc(x.heading)}</h3><div class="html">${x.html}</div>`).join("")}</section>`;
}

function notesSection() {
  const n = S.innerScreen?.notes ?? [];
  if (!n.length) return "";
  return `<section class="panel"><h2>Lately thought and made</h2><ul class="notes">${n.map((x) =>
    `<li><a href="${noteLink(x.name)}" target="_blank" rel="noopener" title="Open in a new window">${esc(x.name)}</a> <span class="muted">${esc(new Date(x.mtime).toISOString().slice(0, 10))}</span></li>`).join("")}</ul></section>`;
}

/* ---------- the inner sky ---------- */

// Moon age in days since a known new moon (2000-01-06 18:14 UTC), synodic month 29.53 days.
const SYNODIC = 29.530588;
function moonAge(date) {
  const age = ((date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % SYNODIC;
  return age < 0 ? age + SYNODIC : age;
}
function moonName(age) {
  const names = ["new moon", "waxing crescent", "first quarter", "waxing gibbous", "full moon", "waning gibbous", "last quarter", "waning crescent", "new moon"];
  return names[Math.min(8, Math.floor((age / SYNODIC) * 8 + 0.5))];
}
function moonSvg(cx, cy, r, age) {
  const k = Math.cos((2 * Math.PI * age) / SYNODIC); // 1 new, -1 full
  const rx = (r * Math.abs(k)).toFixed(2);
  const waxing = age < SYNODIC / 2;
  const lit = (1 - k) / 2;
  const [s1, s2] = waxing ? [1, k > 0 ? 0 : 1] : [0, k > 0 ? 1 : 0];
  const d = `M${cx} ${cy - r} A${r} ${r} 0 0 ${s1} ${cx} ${cy + r} A${rx} ${r} 0 0 ${s2} ${cx} ${cy - r}Z`;
  return `<g class="moon"><circle class="moon-dark" cx="${cx}" cy="${cy}" r="${r}"/>${lit > 0.02 ? `<path class="moon-lit" d="${d}"/>` : ""}</g>`;
}

function skySvg() {
  const today = G.today;
  const lit = new Set([...(S.thinking?.days ?? []), ...(S.innerScreen?.proprioception?.days ?? [])]);
  const days = Array.from({ length: 28 }, (_, i) => new Date(Date.parse(today) - (27 - i) * 864e5).toISOString().slice(0, 10));
  const [cx, cy, rx, ry] = [400, 236, 318, 168];
  const stars = days.map((d, i) => {
    const a = Math.PI + (i / 27) * Math.PI * 1.9 - 0.15; // from the left, over the top, round to today
    const x = (cx + rx * Math.cos(a)).toFixed(1), y = (cy + ry * Math.sin(a)).toFixed(1);
    const on = lit.has(d), now = d === today;
    const size = now ? 9 : on ? 7 : 2.6;
    const star = on || now
      ? `<path class="star ${on ? "on" : ""}" style="animation-delay:${(i % 7) * 0.6}s" d="M0 ${-size} Q1.4 -1.4 ${size} 0 Q1.4 1.4 0 ${size} Q-1.4 1.4 ${-size} 0 Q-1.4 -1.4 0 ${-size}Z"/>`
      : `<circle class="star-off" r="${size}"/>`;
    return `<g transform="translate(${x} ${y})"><title>${esc(d)}${on ? " · practised" : ""}${now ? " · today" : ""}</title>${now ? `<circle class="today-ring" r="14"/>` : ""}${star}</g>`;
  }).join("");
  const spells = (S.thinking?.spells ?? []).slice(0, 7);
  const seeds = spells.map((n, i) => {
    const x = 400 + (i - (spells.length - 1) / 2) * 70 + (i % 2 ? 14 : -14);
    return `<g class="seed-drift" style="animation-duration:${16 + (i % 3) * 3}s;animation-delay:${-i * 4.3}s" transform="translate(${x.toFixed(0)} 360)"><title>${esc(n)}</title>
      <line class="seed-stem" x1="0" y1="0" x2="0" y2="-14"/>${Array.from({ length: 9 }, (_, j) => { const a = -Math.PI / 2 + (j - 4) * 0.33; return `<line class="seed-hair" x1="0" y1="-14" x2="${(Math.cos(a) * 9).toFixed(1)}" y2="${(-14 + Math.sin(a) * 9).toFixed(1)}"/>`; }).join("")}
      <circle class="seed-head" cy="1" r="1.8"/></g>`;
  }).join("");
  const age = moonAge(new Date(today + "T21:00"));
  return `<svg viewBox="0 0 800 440" role="img" aria-label="Inner sky: a breathing candle, the last 28 days of practice as stars, tonight's moon">
    <defs><radialGradient id="candleGlow"><stop offset="0" stop-color="var(--amber)" stop-opacity=".45"/><stop offset="1" stop-color="var(--amber)" stop-opacity="0"/></radialGradient></defs>
    ${moonSvg(704, 62, 24, age)}
    ${stars}
    <circle class="glow" cx="400" cy="270" r="120" fill="url(#candleGlow)"/>
    <g class="breath" transform="translate(400 262)"><circle class="halo" r="46"/><circle class="halo halo-2" r="46"/></g>
    ${seeds}
    <g class="candle" transform="translate(400 300)" aria-hidden="true">
      <ellipse class="stone" cx="0" cy="34" rx="34" ry="7"/>
      <rect class="wax" x="-11" y="-6" width="22" height="40" rx="3"/>
      <line class="wick" x1="0" y1="-6" x2="0" y2="-11"/>
      <g transform="translate(0 -9) scale(.7)">
        <path class="flame f1" d="M0 4 C -18 -4, -16 -26, -2 -44 C -2 -30, 10 -28, 8 -14 C 14 -20, 16 -10, 16 -4 C 14 2, 8 4, 0 4Z"/>
        <path class="flame f2" d="M0 4 C -10 0, -10 -16, 0 -28 C 2 -18, 9 -14, 8 -4 C 6 2, 3 4, 0 4Z"/>
        <path class="flame f3" d="M0 4 C -5 2, -5 -6, 0 -14 C 2 -8, 5 -5, 4 0 C 3 3, 1 4, 0 4Z"/>
      </g>
    </g>
    <text class="breath-word in" x="400" y="372" text-anchor="middle">breathe in</text>
    <text class="breath-word out" x="400" y="372" text-anchor="middle">breathe out</text>
  </svg>`;
}

function skySection() {
  if (!G) return "";
  const lit = new Set([...(S.thinking?.days ?? []), ...(S.innerScreen?.proprioception?.days ?? [])]);
  const since = Date.parse(G.today) - 27 * 864e5;
  const n = [...lit].filter((d) => Date.parse(d) >= since && Date.parse(d) <= Date.parse(G.today)).length;
  const age = moonAge(new Date(G.today + "T21:00"));
  const pct = Math.round(((1 - Math.cos((2 * Math.PI * age) / SYNODIC)) / 2) * 100);
  const spells = S.thinking?.spells?.length ?? 0;
  return `<section class="garden-wrap sky-wrap" aria-label="Inner sky">
    <h2 class="map-title">Inner sky</h2>
    <div class="garden sky">${skySvg()}</div>
    <div class="legend"><span>✦ practised on ${n} of the last 28 days</span><span>☾ ${esc(moonName(age))}, ${pct}% lit</span>${spells ? `<span>🌬️ ${spells} spell${spells > 1 ? "s" : ""} adrift</span>` : ""}<span class="muted">breathe with the halo: in for four, out for six</span></div>
  </section>`;
}

function nowSection() {
  const now = S.config.now ?? [];
  if (!now.length) return `<section class="panel now"><h2>Now</h2>
    <p class="muted">Nothing named yet. <button class="tiny" data-run="/kin:hearth">Refresh</button> reads what the skills wrote lately and fills this.</p></section>`;
  return `<section class="panel now"><h2>Now <button class="tiny ghost" data-run="/kin:hearth" title="Read what the skills wrote lately and refresh the dashboard">refresh</button></h2>
    <div class="now-list">${now.map((n) => {
      const left = daysUntil(n.until);
      return `<div class="now-item"><div><strong>${esc(n.what)}</strong>${n.until ? ` <span class="${left != null && left <= 3 ? "badge" : "muted"}">${left != null && left < 0 ? "passed" : left === 0 ? "today" : `until ${esc(day(n.until))}`}</span>` : ""}
        ${n.why ? `<p class="muted">${esc(n.why)}</p>` : ""}</div>
        ${n.run ? `<button class="tiny" data-run="${esc(n.run)}">Begin</button>` : ""}</div>`;
    }).join("")}</div></section>`;
}

/* ---------- embers: one thing from the logs, brought back ---------- */

// Older than a week, so it has had time to cool. An echo (a year, a season, a month ago today, give or take two days)
// comes first; the rest follow in an order fixed for the day. "Another" walks on from there.
const ECHOES = [[365, "a year ago today"], [182, "half a year ago"], [91, "a season ago"], [30, "a month ago"]];
const EMBER_GLYPH = { moment: "🫀", practice: "🕯️", spell: "🌬️", tending: "🌱" };
let emberStep = 0;
function emberOrder(list = S.embers ?? []) {
  const today = Date.parse(G.today);
  const old = list.filter((e) => today - Date.parse(e.date) >= 7 * 864e5);
  const echoOf = (e) => ECHOES.find(([d]) => Math.abs((today - Date.parse(e.date)) / 864e5 - d) <= 2)?.[1] ?? null;
  const key = (e) => hash(G.today + e.date + e.title);
  const echoes = ECHOES.flatMap(([, label]) => old.filter((e) => echoOf(e) === label));
  const rest = old.filter((e) => !echoOf(e)).sort((a, b) => key(a) - key(b));
  return [...echoes, ...rest].map((e) => ({ ...e, echo: echoOf(e) }));
}
function emberAgo(date) {
  const n = Math.round((Date.parse(G.today) - Date.parse(date)) / 864e5);
  return n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} weeks ago` : n < 548 ? `${Math.round(n / 30.4)} months ago` : `${Math.round(n / 365)} years ago`;
}
function emberSection() {
  const all = G ? emberOrder() : [];
  if (!all.length) return "";
  const e = all[emberStep % all.length];
  const when = new Date(e.date + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const prompt = `Bring back this ember from my ${e.note} note, ${e.date}: "${e.title}". Read that entry in the vault, tell me in two lines what I wrote then, and ask me one question about what has moved since. Don't write anything to the vault unless I ask.`;
  return `<section class="panel kindle" aria-label="An ember from your logs">
    <div class="kindle-glyph" aria-hidden="true">${EMBER_GLYPH[e.kind] ?? "✦"}</div>
    <div class="kindle-body">
      <div class="label">An ember · ${esc(e.echo ?? emberAgo(e.date))}</div>
      <h3>${esc(e.title)}</h3>
      ${e.html ? `<div class="html">${e.html}</div>` : ""}
      <p class="muted kindle-from">${esc(when)} · <a href="${obsidianLink(e.note)}">${esc(e.note)}</a></p>
    </div>
    <div class="kindle-buttons">
      <button class="tiny" data-run="${esc(prompt)}" title="Ask your AI buddy to sit with this one">Sit with it</button>
      ${all.length > 1 ? `<button class="tiny ghost" data-ember-next title="Another one (${all.length} to draw from)">Another</button>` : ""}
    </div>
  </section>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ember-next]");
  if (!b) return;
  emberStep++;
  b.closest(".kindle").outerHTML = emberSection();
});

function innerScreen() {
  if (!S) return "";
  return [
    skySection(),
    nowSection(),
    spellbookSection(),
    forecastSection("inner"),
    emberSection(),
    soilSection(),
    `<div class="inner-cols">${proprioceptionSection()}${thinkingSection()}</div>`,
    `<div class="inner-cols">${coordinationSection()}${notesSection()}</div>`,
  ].join("");
}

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
const SCREEN_PLUGINS = { inner: ["inner-work", "thinking", "readings", "writing"], kin: ["kin", "beeper"], talk: ["beeper", "kin"] };
const SCREEN_CHAT = {
  inner: ["Bring a dream, a feeling, something that landed hard, or open the menu for a practice.", "What's alive in you…"],
  kin: ["Pick a person from Today or the map to write, tend or repair, or ask who needs you this week.", "Ask about someone, or who to reach…"],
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

// The Tending log as a log: one ruled line per entry, newest first, under a header per week.
// date · kind · who · what happened, with the gesture and its outcome on the line beneath.
const KIND_CLASS = { tended: "k-tended", carrying: "k-carrying", growing: "k-growing", drifting: "k-drifting", warm: "k-warm", new: "k-new" };
const logDay = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
function logLine(l) {
  const kind = l.kind.toLowerCase();
  const detail = [
    l.gesture ? `<span class="ll-tag">gesture</span>${l.gesture}` : "",
    l.outcome ? `<span class="ll-tag">outcome</span>${l.outcome}` : l.gesture ? `<span class="ll-tag open">open</span>` : "",
  ].filter(Boolean).map((d) => `<div class="ll-detail">${d}</div>`).join("");
  return `<li class="ll"><time class="ll-date" datetime="${esc(l.date)}">${esc(logDay(l.date))}</time>
    <span class="ll-kind ${KIND_CLASS[kind] ?? ""}">${esc(kind)}</span>
    <div class="ll-body">${(S.config.notOnMap ?? []).some((n) => n.toLowerCase() === l.name.toLowerCase()) ? `<span class="name" title="Not on the Kin map">${esc(l.name)}</span>` : `<button class="linkish name" data-sheet="${esc(l.name)}">${esc(l.name)}</button>`}${l.note ? `<span class="ll-note">${l.note}</span>` : ""}${l.fromHearth ? `<span class="ll-src">from Hearth</span>` : ""}${detail}</div></li>`;
}
function journalSection() {
  const t = S.tending;
  const weeks = t?.log ?? [];
  const count = weeks.reduce((n, w) => n + w.lines.length, 0);
  const log = weeks.length
    ? `<ol class="tlog">${weeks.map((w) => `<li class="tlog-week"><div class="tlog-head"><span class="tlog-wk">${esc(w.heading.split("·")[0].trim())}</span><span class="muted">${esc(w.heading.split("·").slice(1).join("·").trim())}</span><span class="tlog-n">${w.lines.length}</span></div>
        ${w.intro ? `<div class="tlog-intro html">${w.intro}</div>` : ""}
        <ol class="tlog-lines">${w.lines.map(logLine).join("")}</ol></li>`).join("")}</ol>`
    : t?.latest?.length // a server from before the log view: show the blocks as written
      ? t.latest.map((b) => `<h3>${esc(b.heading)}</h3><div class="html">${b.html}</div>`).join("")
      : `<p class="muted">No tending log yet.</p>`;
  return `<details class="panel journal"><summary><h2>Tending log ${count ? `<span class="sub">${count} entries over ${weeks.length} week${weeks.length === 1 ? "" : "s"}, newest first</span>` : ""}</h2></summary>
    ${log}
    ${S.config.changes ? `<details class="tlog-changes"><summary>How the hearth has changed</summary><div class="html">${S.config.changes}</div></details>` : ""}
  </details>`;
}

/* ---------- came to you: care that runs the other way ---------- */

// Who on the map reached out first (wrote after half a day of quiet), from Beeper's timestamps. A record of being
// thought of, kept beside the list of who to reach. Nothing to do here: it shows on every jar, empty most of all.
const CAME_SHOWN = 6;
const reachedOf = (name) => RH?.received?.find((r) => r.name === name) ?? null;
const timesText = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
function reachedLine(name) {
  const r = reachedOf(name);
  if (!r) return "";
  return `<p class="muted came-line">💌 reached out to you ${esc(agoMs(r.last))}${r.month ? `, ${timesText(r.month)} this month` : `, ${timesText(r.season)} this season`}</p>`;
}
function cameSection() {
  if (!S.beeper) return "";
  if (!RH) return `<section class="panel came-panel"><h2>Came to you</h2><p class="muted">Reading Beeper…</p></section>`;
  const list = RH.received ?? [];
  const month = list.filter((r) => r.month > 0);
  const row = (r) => `<li><button class="linkish name" data-sheet="${esc(r.name)}">${esc(r.name)}</button>
      <span class="ring-tag">${esc(RING_NAME[r.ring] ?? r.ring)}</span>
      <span class="muted">reached out ${esc(agoMs(r.last))}${r.month > 1 ? ` · ${timesText(r.month)} this month` : ""}</span></li>`;
  const lead = month.length
    ? `${month.length === 1 ? "One person" : `${month.length} people`} on your map reached out to you first this month.`
    : list.length ? "No one reached out first this month; earlier this season, these did." : "";
  if (!list.length)
    return `<section class="panel came-panel"><h2>Came to you <span class="sub">who reached out first</span></h2>
      <p class="muted">No one on your map started a conversation in the last three months. Quiet on Beeper is not the whole story: a visit or a call counts too.</p></section>`;
  const more = list.length - CAME_SHOWN;
  return `<section class="panel came-panel"><h2>Came to you <span class="sub">who reached out first, the last three months</span></h2>
    <p>${esc(lead)}</p>
    <ul class="came-list">${list.slice(0, CAME_SHOWN).map(row).join("")}</ul>
    ${more > 0 ? `<details class="today-more"><summary>${more} more</summary><ul class="came-list">${list.slice(CAME_SHOWN).map(row).join("")}</ul></details>` : ""}</section>`;
}

/* ---------- a kin ember: a moment with someone, brought back ---------- */

// A planned gesture that came to pass, from the Tending log, at least a week old: an echo of a year, a season or
// a month ago first. Remembrance only, so there is nothing to press but Another.
let kinEmberStep = 0;
function kinEmberSection() {
  const all = G ? emberOrder((S.embers ?? []).filter((e) => e.who)) : [];
  if (!all.length) return "";
  const e = all[kinEmberStep % all.length];
  const when = new Date(e.date + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return `<section class="panel kindle kin-kindle" aria-label="A moment with someone, from your Tending log">
    <div class="kindle-glyph" aria-hidden="true">🌱</div>
    <div class="kindle-body">
      <div class="label">Remember · ${esc(e.echo ?? emberAgo(e.date))}</div>
      <h3><button class="linkish name" data-sheet="${esc(e.who)}">${esc(e.who)}</button></h3>
      ${e.html ? `<div class="html">${e.html}</div>` : ""}
      <p class="muted kindle-from">${esc(when)} · <a href="${obsidianLink(e.note)}">${esc(e.note)}</a></p>
    </div>
    ${all.length > 1 ? `<div class="kindle-buttons"><button class="tiny ghost" data-kin-ember-next title="Another moment (${all.length} to draw from)">Another</button></div>` : ""}
  </section>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-kin-ember-next]");
  if (!b) return;
  kinEmberStep++;
  b.closest(".kin-kindle").outerHTML = kinEmberSection();
});

/* ---------- person sheet ---------- */

function openSheet(name) {
  const p = plantOf(name);
  const w = G.thisWeek.find((t) => t.name === name);
  const n = esc(name);
  if (!p) { toast(`${name} is not in the kin map.`); return; }
  $("#sheet").innerHTML = `<form method="dialog" class="sheet-close"><button class="ghost" aria-label="Close">✕</button></form>
    <h2>${p.linked ? `<a href="${obsidianLink(p.name)}">${n}</a>` : n}</h2>
    ${p.bond ? `<p class="bond">${esc(p.bond)}</p>` : ""}
    <p class="muted">${esc(RING_NAME[p.ring])}${p.placeLabel ? ` · ${esc(p.placeLabel)}` : ""} · ${p.interval ? `every ${spanText(p.interval)}` : "no set rhythm"}${p.replyWithin ? `, reply within ${spanText(p.replyWithin)}` : ""}</p>
    <p class="since-line t-${esc(p.thirst)}"><i class="tdot t-${esc(p.thirst)}"></i>${esc(sinceText(p))}${p.lastHeard ? ` <span class="muted">· on Beeper</span>` : p.lastTendedFrom ? ` <span class="muted">· from ${esc(FROM[p.lastTendedFrom] ?? p.lastTendedFrom)}</span>` : ""}</p>
    ${reachedLine(p.name)}
    ${p.heldBy?.length ? `<p class="held-line">Also held by ${esc(heldText(p))}</p>` : ""}
    ${p.note ? `<p class="note">${esc(p.note.replace(/\[\[([^\]|]+)(\|[^\]]+)?\]\]/g, "$1"))}</p>` : ""}
    ${p.nextBirthday ? `<p class="muted">🎂 ${esc(birthdayDay(p.nextBirthday.date))} · ${birthdayWhen(p.nextBirthday.in)}</p>` : ""}
    ${p.draftsWaiting ? `<p><span class="badge">${p.draftsWaiting} draft${p.draftsWaiting > 1 ? "s" : ""} not fully sent</span></p>` : ""}
    ${w ? `<div class="sheet-box">${kindChip(w.kind)} <strong>This week</strong><p>${esc(w.gesture)}</p>${w.done ? `<p class="outcome">✓ ${esc(w.outcome || "tended")}</p>` : ""}</div>` : ""}
    ${p.pinned ? `<div class="sheet-box"><strong>Pinned</strong><p>${esc(p.pinned)}</p></div>` : ""}
    ${p.watch ? `<div class="sheet-box"><strong>Watching${p.watch.until ? ` until ${esc(day(p.watch.until))}` : ""}</strong><p>${esc(p.watch.why ?? "")}</p></div>` : ""}
    ${rhythmBox(p.name)}
    <div class="ops sheet-ops">
      <button class="water" data-water="${n}">Tended</button>
      <button class="tiny" data-run="/beeper:thread-reply ${n}${w?.gesture ? ` — gesture: ${esc(w.gesture)}` : ""}">Write</button>
      <button class="tiny" data-run="/kin:tend focus on ${n}">Tend</button>
      <button class="tiny" data-run="/kin:repair ${n}">Repair</button>
      ${p.linked ? `<a class="tiny btnlike" href="${obsidianLink(p.name)}">Open in Obsidian</a>` : ""}
    </div>`;
  $("#sheet").showModal();
  loadRhythms();
}

/* ---------- tooltip ---------- */

function showTip(g) {
  const p = plantOf(g.dataset.plant);
  if (!p) return;
  const tip = $("#tip");
  tip.innerHTML = `<strong>${esc(p.name)}</strong>${p.bond ? `<span class="muted">${esc(p.bond)}</span>` : ""}<span>${esc(sinceText(p))}</span>${p.heldBy?.length ? `<span class="muted">with ${esc(listNames(p.heldBy.map((h) => h.name)))}</span>` : ""}${p.note ? `<span class="muted">${esc(p.note.replace(/\[\[([^\]|]+)(\|[^\]]+)?\]\]/g, "$1").slice(0, 110))}${p.note.length > 110 ? "…" : ""}</span>` : ""}`;
  tip.hidden = false;
  const wrap = $(".garden-wrap").getBoundingClientRect();
  const r = g.getBoundingClientRect();
  const x = Math.min(Math.max(r.left + r.width / 2 - wrap.left, 110), wrap.width - 110);
  tip.style.left = `${x}px`;
  tip.style.top = `${r.top - wrap.top - 8}px`;
}
const hideTip = () => ($("#tip").hidden = true);

$("#garden").addEventListener("mouseover", (e) => { const g = e.target.closest(".plant"); g ? showTip(g) : hideTip(); lightThreads(g?.dataset.plant); });
$("#garden").addEventListener("mouseleave", () => { hideTip(); lightThreads(); });
$("#garden").addEventListener("focusin", (e) => { const g = e.target.closest(".plant"); if (g) { showTip(g); lightThreads(g.dataset.plant); } });
$("#garden").addEventListener("focusout", () => { hideTip(); lightThreads(); });
$("#garden").addEventListener("keydown", (e) => {
  const g = e.target.closest(".plant");
  if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openSheet(g.dataset.plant); }
});

/* ---------- clicks ---------- */

document.addEventListener("click", (e) => {
  const plant = e.target.closest(".plant[data-plant]");
  if (plant && plant.closest("#garden")) { hideTip(); openSheet(plant.dataset.plant); return; }
  const t = e.target.closest("[data-action],[data-run],[data-filter],[data-unveil],[data-veil],[data-sheet],[data-water]");
  if (!t) return;
  if (t.dataset.water != null) {
    const name = t.dataset.water;
    const card = t.closest("[data-wcard]") ?? document.querySelector(`#garden .plant[data-plant="${CSS.escape(name)}"]`);
    if ($("#sheet").open) $("#sheet").close();
    const inGarden = document.querySelector(`#garden .plant[data-plant="${CSS.escape(name)}"]`);
    inGarden?.classList.add("rippling");
    water(name, card);
  } else if (t.dataset.action != null) { if ($("#menu").open) $("#menu").close(); { const a = S.config.actions[+t.dataset.action]; startNew(a.prompt, a.model); } }
  else if (t.dataset.run != null) { for (const d of ["#sheet", "#menu"]) if ($(d).open) $(d).close(); startNew(t.dataset.run); }
  else if (t.dataset.sheet != null) openSheet(t.dataset.sheet);
  else if (t.dataset.filter) { placeFilter = t.dataset.filter; render(); }
  else if (t.hasAttribute("data-unveil")) { unveiled[t.dataset.unveil] = true; render(); }
  else if (t.hasAttribute("data-veil")) { unveiled[t.dataset.veil] = false; render(); }
});
$("#sheet").addEventListener("click", (e) => { if (e.target === $("#sheet")) $("#sheet").close(); });

function listen() {
  const es = (events = new EventSource("/api/events"));
  let timer;
  let opened = false;
  // After a server restart the stream reconnects: reload in case we missed changes.
  es.onopen = () => { if (opened) load(); opened = true; };
  // The stream dropped: check the server, so a dead one leads to the next server rather than waiting.
  es.onerror = () => { clearTimeout(timer); timer = setTimeout(load, 1000); };
  es.onmessage = (m) => {
    try {
      const type = JSON.parse(m.data).type;
      if (type === "vault") { clearTimeout(timer); timer = setTimeout(() => { watered.clear(); load(); }, 300); }
      // A kin person wrote on Beeper, or Alex wrote to one: the garden, Today and Talk catch up by themselves.
      else if (type === "beeper") { clearTimeout(timer); timer = setTimeout(() => { load(); if (screen() === "talk") fetchTalk(); }, 300); }
    } catch {}
  };
}

/* Stay current without a refresh: catch up when the tab comes back after a while away (a sleeping
   laptop or a backgrounded phone misses events), and when the day turns over while the page is open. */
const STALE_MS = 60_000;
let awayAt = 0;
let shownDay = new Date().toDateString();
function catchUp() {
  if (document.hidden) { awayAt = Date.now(); return; }
  const day = new Date().toDateString();
  if (day !== shownDay || (awayAt && Date.now() - awayAt > STALE_MS)) load();
  shownDay = day;
  awayAt = 0;
}
document.addEventListener("visibilitychange", catchUp);

/* Back after two days or more (the server counts visits across every browser): the dashboard's own note is
   stale too, so /kin:hearth starts by itself. With a conversation in the panel it asks first instead of replacing it. */
function refreshAfterAway(days) {
  if (running || proposal) return;
  const prompt = S.config.actions.find((a) => /hearth/i.test(a.prompt))?.prompt ?? "/kin:hearth";
  toast(`${days} days away: catching the hearth up.`);
  if (hasThread()) startNew(prompt);
  else { openChat(); send(prompt); }
}
setInterval(() => !document.hidden && catchUp(), 60_000);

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

/* Attachments: the browser hides real paths, so files go to the server and Claude reads the copy.
   A note dragged from Obsidian arrives as an obsidian:// link and is read in place in the vault. */
let attachments = []; // { id, name, path?, ready: Promise, error? }

function renderAttachments() {
  const box = $("#attachments");
  box.hidden = !attachments.length;
  box.innerHTML = attachments.map((a) => `<span class="chip ${a.path ? "" : a.error ? "failed" : "loading"}" title="${esc(a.error || a.path || "Uploading…")}">
    ${esc(a.name)}<button type="button" class="linkish" data-unattach="${a.id}" aria-label="Remove ${esc(a.name)}">×</button></span>`).join("");
  box.querySelectorAll("[data-unattach]").forEach((b) => (b.onclick = () => {
    attachments = attachments.filter((a) => a.id !== b.dataset.unattach);
    renderAttachments();
  }));
}

function attach(form, names) {
  const items = names.map((name) => ({ id: crypto.randomUUID(), name }));
  const ready = fetch("/api/attach", { method: "POST", body: form })
    .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; })
    .then((saved) => items.forEach((it, i) => Object.assign(it, saved[i])))
    .catch((e) => items.forEach((it) => (it.error = e.message)))
    .finally(renderAttachments);
  items.forEach((it) => (it.ready = ready));
  attachments.push(...items);
  renderAttachments();
}

function attachFiles(files) {
  if (!files.length) return;
  const form = new FormData();
  for (const f of files) form.append("file", f, f.name || "pasted.png");
  attach(form, [...files].map((f) => f.name || "pasted image"));
}

function attachObsidian(uris) {
  const form = new FormData();
  uris.forEach((u) => form.append("obsidian", u));
  attach(form, uris.map((u) => new URL(u).searchParams.get("file")?.split("/").pop() || "note"));
}

/** The message as Claude gets it: the text, then one line per attached path. Clears the chips. */
async function withAttachments(text) {
  const list = attachments;
  attachments = []; renderAttachments();
  await Promise.all(list.map((a) => a.ready));
  const ok = list.filter((a) => a.path);
  list.filter((a) => a.error).forEach((a) => append("msg error", esc(`${a.name}: ${a.error}`)));
  if (!ok.length) return text;
  return `${text.trim() || "Have a look at this."}\n\nAttached:\n${ok.map((a) => `- ${a.path}`).join("\n")}`;
}

$("#attach").onclick = () => $("#file").click();
$("#file").onchange = (e) => { attachFiles(e.target.files); e.target.value = ""; };
$("#input").addEventListener("paste", (e) => {
  const files = [...(e.clipboardData?.files ?? [])];
  if (files.length) { e.preventDefault(); attachFiles(files); }
});
{
  const chat = $("#chat");
  let depth = 0;
  chat.addEventListener("dragenter", (e) => { e.preventDefault(); depth++; chat.classList.add("dropping"); });
  chat.addEventListener("dragleave", () => { if (--depth <= 0) { depth = 0; chat.classList.remove("dropping"); } });
  chat.addEventListener("dragover", (e) => e.preventDefault());
  chat.addEventListener("drop", (e) => {
    e.preventDefault();
    depth = 0; chat.classList.remove("dropping");
    const dt = e.dataTransfer;
    const links = `${dt.getData("text/uri-list")}\n${dt.getData("text/plain")}`.split(/\s+/).filter((l) => l.startsWith("obsidian://"));
    if (links.length) attachObsidian([...new Set(links)]);
    else attachFiles(dt.files);
    openChat();
  });
}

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

async function send(message, again = false) {
  if (!message.trim()) return;
  if (running) { queue.push(message.trim()); renderQueue(); return; }
  stopAsked = false;
  retryEl?.remove(); retryEl = null;
  confirmEl?.remove(); confirmEl = null;
  replied = failed = asked = false;
  if (!again) copyable(append("msg user", esc(message)), message);
  bubble = null; bubbleText = "";
  setRunning(true);
  // randomUUID only exists on https or localhost; a phone on plain http gets the fallback.
  runId = crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, runId, ...(sessionId && { sessionId }), ...($("#model").value && { model: $("#model").value }), ...(autoAllow !== "off" && { autoAllow }) }),
    });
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
    waitingPermissions = 0;
    setRunning(false);
    if ((failed || !replied) && !stopAsked) offerRetry(message);
    else if (asked && !stopAsked && !queue.length) offerConfirm();
    flushQueue();
  }
}

function handle(ev) {
  switch (ev.type) {
    case "session": sessionId = ev.sessionId; break;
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
      // The server says which Auto-allow may answer this card for you: "most" (off Beeper), "all" (a Beeper send), or
      // none, for other Beeper changes, which always wait.
      if (ev.opensAt) el.dataset.opensAt = ev.opensAt;
      if (covers(ev.opensAt)) decide(true);
      renderWork();
      break;
    }
    case "done":
      if (ev.isError) { failed = true; append("msg error", esc(ev.result || "The turn ended with an error.")); }
      asked = !!bubble && CONFIRM.test(bubbleText);
      append("stamp", new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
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

/* Auto-allow, three steps the button cycles through. Off: the card for anything outside the vault. Most: every tool runs
   without the card except Beeper changes, sends included. All: Beeper sends go through too; other Beeper changes
   (archive, edit, delete…) always ask. Off by default; each browser remembers its own choice ("1" was the old on).
   Stepping up mid-turn also allows the cards already waiting that the new step covers. */
const AUTO = {
  off: { label: "Auto-allow off", pressed: "false", title: "Your AI buddy asks before tools outside the vault. Click to let it run them without asking, Beeper changes still ask" },
  most: { label: "Auto-allow, Beeper asks", pressed: "mixed", title: "Your AI buddy runs every tool without asking, but asks before anything that changes Beeper, sends included. Click to let Beeper sends through too" },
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

async function openSession(id) {
  if (running) { toast("Your AI buddy is still working. Stop the turn first."); return; }
  if (id === sessionId) { showHistory(false); return; }
  if ($(".msg", $("#log")) && !confirm("Open this conversation? The one in the panel stays in History.")) return;
  const res = await fetch(`/api/sessions/${encodeURIComponent(id)}`);
  const lines = res.ok ? await res.json() : null;
  if (!Array.isArray(lines) || !lines.length) { toast("That conversation could not be read back."); return; }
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
  if (id) openSession(id).catch(() => {});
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

/* ---------- resizable conversation panel ---------- */

const CHAT_W = { min: 300, def: 420 };
const maxChatW = () => Math.max(CHAT_W.min, Math.min(1100, window.innerWidth - 480)); // keep the page usable
function setChatWidth(w, save = true) {
  const px = Math.round(Math.min(maxChatW(), Math.max(CHAT_W.min, w)));
  document.documentElement.style.setProperty("--chat-w", px + "px");
  resizer.setAttribute("aria-valuenow", String(px));
  if (save) try { localStorage.setItem("hearth.chatWidth", String(px)); } catch {}
  return px;
}
const resizer = document.createElement("div");
resizer.className = "chat-resize";
Object.assign(resizer, { tabIndex: 0, title: "Drag to resize · double-click to reset" });
resizer.setAttribute("role", "separator");
resizer.setAttribute("aria-orientation", "vertical");
resizer.setAttribute("aria-label", "Resize the conversation panel");
resizer.setAttribute("aria-valuemin", String(CHAT_W.min));
$("#chat").prepend(resizer);

let saved = CHAT_W.def;
try { saved = Number(localStorage.getItem("hearth.chatWidth")) || CHAT_W.def; } catch {}
setChatWidth(saved, false);

resizer.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  resizer.setPointerCapture(e.pointerId);
  document.body.classList.add("resizing");
  const move = (ev) => setChatWidth(window.innerWidth - ev.clientX, false);
  const up = (ev) => {
    resizer.releasePointerCapture(ev.pointerId);
    resizer.removeEventListener("pointermove", move);
    document.body.classList.remove("resizing");
    setChatWidth(window.innerWidth - ev.clientX);
  };
  resizer.addEventListener("pointermove", move);
  resizer.addEventListener("pointerup", up, { once: true });
});
resizer.addEventListener("dblclick", () => setChatWidth(CHAT_W.def));
resizer.addEventListener("keydown", (e) => {
  const cur = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--chat-w")) || CHAT_W.def;
  const step = e.shiftKey ? 80 : 20;
  if (e.key === "ArrowLeft") { e.preventDefault(); setChatWidth(cur + step); }
  else if (e.key === "ArrowRight") { e.preventDefault(); setChatWidth(cur - step); }
  else if (e.key === "Home") { e.preventDefault(); setChatWidth(CHAT_W.def); }
});
// A smaller window must not leave the panel wider than the page allows.
window.addEventListener("resize", () => setChatWidth(parseInt(getComputedStyle(document.documentElement).getPropertyValue("--chat-w")) || CHAT_W.def, false));
document.addEventListener("toggle", (e) => { if (e.target.matches?.(".today-more")) todayMoreOpen = e.target.open; }, true);
