// Hearth page script, part "screens": switching screens and the header line. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- screens ---------- */

// Inner is the first screen; the kin garden is #kin; the way back to the land is #land; who Alex talks to is #talk.
// Talk needs Beeper on this machine; without it the tab goes away and #talk falls back to Inner.
const screen = () => (location.hash === "#kin" ? "kin" : location.hash === "#land" ? "land" : location.hash === "#talk" && S?.beeper ? "talk" : "inner");
// The line under the date belongs to the screen: practice on Inner, contact on Kin, Beeper on Talk.
function headerLine(s) {
  if (!G) return;
  const week = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(G.today) - (6 - i) * 864e5).toISOString().slice(0, 10));
  const dots = (days, word) => `<span class="dots">${days.map((d) => `<i class="${d.on ? "on" : ""}" title="${esc(d.date)}${d.on ? ` · ${word}` : ""}"></i>`).join("")}</span>`;
  if (s === "land") { $("#rhythm").innerHTML = `<span class="muted">🌳 the way back to the land · the step first</span>`; return; }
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
  $("#landScreen").hidden = s !== "land";
  if (s === "land") loadLand(); else clearInterval(landTimer);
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

