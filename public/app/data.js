// Hearth page script, part "data": loading /api/state, the derived garden, note links, watering, toasts. Served with the other parts as one /app.js (src/http/app-script.ts).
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

