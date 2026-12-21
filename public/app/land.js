// Hearth page script, part "land": the Land screen, the way back to the land. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- land: the step, the five threads, what is near the base ---------- */

// Read from /api/land when the screen opens and whenever the vault changes while it is open.
// The step sits at the top on purpose: every map here ends in one act.
let L = null;
const obsidian = (name) => `obsidian://open?vault=${encodeURIComponent(S?.vaultName ?? "")}&file=${encodeURIComponent(name)}`;
const THREAD_ICON = { Hands: "🤲", Place: "🌍", Runway: "💶", People: "🫂", Readiness: "🕯️" };

async function loadLand() {
  if (!L) $("#landScreen").innerHTML = `<section class="panel land"><p class="muted">Walking out to the land…</p></section>`;
  try {
    const res = await fetch("/api/land");
    const l = await res.json();
    if (l.error) throw new Error(l.error);
    L = l;
  } catch (e) {
    $("#landScreen").innerHTML = `<section class="panel land"><h2>Land</h2><p class="muted">${esc(e.message)}</p></section>`;
    return;
  }
  if (screen() === "land") $("#landScreen").innerHTML = landScreen();
}

function landScreen() {
  return [landStep(), landThreads(), landNear(), landEvents(), landBrief()].join("");
}

function landStep() {
  const c = L.crossing;
  if (!c) return `<section class="panel land-step"><h2>The step</h2><p class="muted">No crossing yet. The first one scores the five threads and agrees one step for the next 30 days.</p>
    <button class="tiny" data-run="/homestead:the-crossing">Start the first crossing</button></section>`;
  const when = c.checkIn === null ? "" : c.checkIn > 0 ? `checked in ${c.checkIn} day${c.checkIn === 1 ? "" : "s"}, on ${esc(c.check)}` : c.checkIn === 0 ? "checked today" : `the check was ${-c.checkIn} day${c.checkIn === -1 ? "" : "s"} ago (${esc(c.check)})`;
  const run = c.checkIn !== null && c.checkIn <= 0 ? `<button class="tiny" data-run="/homestead:the-crossing">Check it</button>` : `<button class="tiny" data-run="/homestead:the-crossing">Crossing</button>`;
  return `<section class="panel land-step"><h2>The step <span class="sub">${esc(c.month)}${c.agreed ? ` · agreed ${esc(c.agreed)}` : ""}</span> ${run}</h2>
    <div class="html step">${c.stepHtml || `<p class="muted">No step agreed this month.</p>`}</div>
    ${when ? `<p class="muted">${when}: done, yes or no.</p>` : ""}</section>`;
}

function landThreads() {
  const c = L.crossing;
  if (!c) return "";
  const rows = c.threads.map((t) => {
    const held = c.bottleneck && c.bottleneck.toLowerCase().startsWith(t.name.toLowerCase());
    const dots = t.score === null ? `<span class="muted">${esc(t.note || "not scored")}</span>`
      : `<span class="dots" title="${t.score} of 5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < t.score ? "on" : ""}"></i>`).join("")}</span> <span class="muted">${t.score}${t.note ? ` ${esc(t.note)}` : ""}</span>`;
    return `<li class="${held ? "held" : ""}"><span class="thread">${THREAD_ICON[t.name] ?? ""} ${esc(t.name)}</span> ${dots}${held ? ` <span class="chip">holds the rest back</span>` : ""}</li>`;
  }).join("");
  return `<section class="panel land-threads"><h2>Five threads <span class="sub"><a href="${obsidian(c.detail || c.ledger)}">${esc(c.detail || c.ledger)}</a></span></h2><ul class="threads">${rows}</ul></section>`;
}

function landNear() {
  const n = L.near;
  if (!n.watch) return `<section class="panel"><h2>Near the land</h2><p class="muted">No Baldio watch note yet (projects/retro-suburbia/Baldio watch.md).</p></section>`;
  if (!n.base) return `<section class="panel"><h2>Near the land</h2><p class="muted">Set the base in <a href="${obsidian(n.watch)}">${esc(n.watch)}</a>'s frontmatter (base, base_lat, base_lng) to rank projects by distance.</p></section>`;
  const pulled = n.pulled ? `pulled ${esc(new Date(n.pulled).toISOString().slice(0, 10))}` : "";
  const rows = n.projects.map((p, i) => `<li><h3><span class="rank">${i + 1}</span> <a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.name)}</a>
      <span class="sub">${esc(p.place)} · ~${p.km} km · ${esc(p.type)}${p.stage ? ` · ${esc(p.stage)}` : ""}</span></h3>
      ${p.why.length ? `<div class="chips">${p.why.map((w) => `<span class="chip">${esc(w)}</span>`).join("")}</div>` : ""}
      ${p.needs ? `<p><span class="label">They need</span> ${esc(p.needs)}</p>` : ""}</li>`).join("");
  return `<section class="panel land-near"><h2>Near the land <span class="sub">from ${esc(n.base)} · ${n.count} projects on Baldio${pulled ? ` · ${pulled}` : ""}</span>
      <button class="tiny" data-run="Read the five Baldio projects nearest my base on the Land screen with me: which one fits the next step, and what one small first contact could be. Short, then one question.">Ask</button></h2>
    ${n.stale ? `<p class="muted">Baldio did not answer (${esc(n.stale)}), so this is the last copy.</p>` : ""}
    ${rows ? `<ol class="land-projects">${rows}</ol>` : `<p class="muted">Baldio could not be reached yet.</p>`}
    <p class="muted">Ranked by distance from the base, then what each project says it does and needs: building, land, community, inner practice, circular, asks for hands. Notes in <a href="${obsidian(n.watch)}">${esc(n.watch)}</a>.</p></section>`;
}

function landEvents() {
  const e = L.near.events ?? [];
  if (!e.length) return "";
  return `<section class="panel"><h2>Gatherings near the base <span class="sub">Baldio, within 50 km</span></h2><ul class="notes">${e.map((x) =>
    `<li><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a> <span class="muted">${x.date ? esc(x.date) + (x.time ? ` ${esc(x.time)}` : "") : "no date yet"} · ${esc(x.place)} · ~${x.km} km</span></li>`).join("")}</ul></section>`;
}

function landBrief() {
  const b = L.brief;
  if (!b) return "";
  return `<section class="panel"><h2>Re.Rural <span class="sub"><a href="${obsidian(b.name)}">${esc(b.name)}</a></span>
      <button class="tiny" data-run="/beeper:rerural-scout">Scout</button></h2>
    ${b.html ? `<div class="html">${b.html}</div>${b.more ? `<p class="muted">More in the brief.</p>` : ""}` : `<p class="muted">The brief has no "Changed since" section.</p>`}</section>`;
}
