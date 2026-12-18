// Hearth page script, part "kin-log": the Tending log, who came to you, kin embers. Served with the other parts as one /app.js (src/http/app-script.ts).
// The Tending log as a log: one ruled line per entry, newest first, under a header per week.
// date · kind · who · what happened, with the gesture and its outcome on the line beneath.
const KIND_CLASS = { tended: "k-tended", held: "k-held", carrying: "k-carrying", growing: "k-growing", drifting: "k-drifting", warm: "k-warm", new: "k-new" };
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

