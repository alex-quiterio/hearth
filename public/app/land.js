// Hearth page script, part "land": the Land screen, the way back to the land. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- land: the step, the five threads, what is near the base ---------- */

// Read from /api/land when the screen opens and whenever the vault changes while it is open.
// The step sits at the top on purpose: every map here ends in one act.
let L = null;
const obsidian = (name) => `obsidian://open?vault=${encodeURIComponent(S?.vaultName ?? "")}&file=${encodeURIComponent(name)}`;
const THREAD_ICON = { Hands: "🤲", Place: "🌍", Runway: "💶", People: "🫂", Readiness: "🕯️" };

// While the screen is open it reads again every 15 minutes; Baldio itself is pulled once a day, or by Refresh.
let landTimer = null;
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 2 ? "just now" : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

async function loadLand(fresh = false) {
  clearInterval(landTimer);
  landTimer = setInterval(() => screen() === "land" && !document.hidden && loadLand(), 15 * 60_000);
  if (!L) $("#landScreen").innerHTML = `<section class="panel land"><p class="muted">Walking out to the land…</p></section>`;
  try {
    const res = await fetch(fresh ? "/api/land?fresh=1" : "/api/land");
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
  if (L.stars?.quiet) return landQuiet();
  return `${landFire()}${landStars()}${landAloud()}${landSeason()}${landThreads()}${landStep()}${landPeople()}${landNear()}<div class="land-pair">${landEvents()}${landBrief()}</div>`;
}

const SHORT_MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (d) => (d ? `${+d.slice(8, 10)} ${SHORT_MONTH[+d.slice(5, 7) - 1]}` : "");

// The North stars note. With it, the week's one act stands alone on top, and the season card below keeps the rest.
const STARS_NOTE = "4 - Archive/practice/North stars.md";
const SEASON_NOTE = "4 - Archive/practice/My season.md";
const movedText = (a) => (a.moved ? `<small class="${a.moved > 1 ? "late" : "muted"}">moved ${a.moved === 1 ? "once" : `${a.moved} times`}${a.moved > 1 ? ": make it smaller, or let it go" : ""}</small>` : "");
const byText = (a) => (a.by ? `<small class="${a.late ? "late" : "muted"}">by ${esc(shortDate(a.by))}</small>` : "");

function landFire() {
  const s = L.stars, act = L.season?.act;
  if (!s) return "";
  const check = `Let's do my Sunday check, ten minutes. Read ${STARS_NOTE} and ${SEASON_NOTE}. Ask what became of the act: was it done, does it move, or do I drop it? Any answer is fine, so no scores and no praise for show. Done: tick it. Moved: give it a new day and raise its "(moved N)"; from 2 on, help me make it smaller or drop it. Let go: strike it through. Then the same for the open line under "To say out loud", if there is one. Then help me choose one act for the week, from one star, small. One question at a time, and write only what I say yes to. At the end set checked in the North stars frontmatter to today and, if there is a witness, draft one line for them, never sent without my yes.`;
  const quiet = `Pause the goals for now: set quiet: true in the frontmatter of ${STARS_NOTE}, then follow what its section "When it's quiet" asks of you.`;
  return `<section class="panel land-step land-fire"><div class="ls-body"><div class="label">One fire this week${act?.star ? ` · ${esc(act.star)}` : ""}</div>
      <div class="html ls-text">${act ? act.html : `<p class="muted">Nothing lit yet.</p>`}</div>
      <p class="muted ls-foot">${act ? byText(act) + movedText(act) : ""}
        <button class="tiny" data-run="${esc(check)}">${s.check.due ? "Sunday check" : act ? "Check in" : "Choose one"}</button>
        <button class="tiny ghost" data-run="${esc(quiet)}" title="The goals step back until you say so">Pause</button></p>
      <p class="muted small lf-when">${s.check.due ? "The Sunday check is waiting: done, moved or let go." : `Next check ${esc(shortDate(s.check.on))}.`} ${s.witness ? `Witness: ${esc(s.witness)}.` : "No witness chosen yet."}</p></div></section>`;
}

function landStars() {
  const s = L.stars;
  if (!s?.stars.length) return "";
  const lit = L.season?.act?.star?.toLowerCase();
  return `<section class="panel land-stars"><h2>North stars <span class="sub"><a href="${obsidian(s.note)}">${esc(s.note)}</a></span></h2><ul class="ns-grid">${s.stars.map((x) =>
    `<li class="ns${lit === x.name.toLowerCase() ? " lit" : ""}"><div class="ns-name">${esc(x.name)}</div><p class="ns-line">${esc(x.sentence)}</p>
      ${x.now ? `<div class="html"><span class="label">Now</span>${x.now}</div>` : ""}${x.next ? `<div class="html"><span class="label">Next</span>${x.next}</div>` : ""}</li>`).join("")}</ul></section>`;
}

// Someone may be looking at the screen, so who and what stay covered until pressed.
function landAloud() {
  const s = L.stars;
  if (!s) return "";
  const a = s.aloud;
  const ask = a
    ? `Help me get ready for the open line under "To say out loud" in ${STARS_NOTE}. Ask first whether it's still true today. Then help me say it in one plain sentence, without blame, and pick the day: a calm one, not during an argument, with two nights of sleep before it if it weighs a lot. One question at a time. Send nothing.`
    : `I'm putting off a conversation. Ask me who it's with and what the one true sentence is, one question at a time. Then help me pick a calm day, not during an argument, with two nights of sleep before it if it weighs a lot. Write it as the one open box under "To say out loud" in ${STARS_NOTE} only when I say yes: - [ ] Name: the sentence (by YYYY-MM-DD). Send nothing.`;
  return `<section class="panel land-aloud"><h2>To say out loud</h2>
    ${a ? `<details><summary>One thing is waiting to be said</summary><div class="html">${a.html}</div></details><p>${byText(a)} ${movedText(a)}</p>` : `<p class="muted">Nothing here. One at a time, when you're ready.</p>`}
    <button class="tiny" data-run="${esc(ask)}">${a ? "Get ready" : "Name one"}</button></section>`;
}

// Paused: no goals, no counts, only what the note keeps for such days.
function landQuiet() {
  return `<section class="panel land-step land-quiet"><div class="ls-body"><div class="label">Paused</div>
      <p class="ls-text">The goals can wait. Nothing here is late.</p>
      <div class="html">${L.stars.quietHtml}</div>
      <p class="ls-foot"><button class="tiny" data-run="${esc(`Follow what the section "When it's quiet" in ${STARS_NOTE} asks of you.`)}">Talk</button>
        <button class="tiny ghost" data-run="${esc(`I'm ready for the goals again. Set quiet: false in the frontmatter of ${STARS_NOTE}, then ask me whether this week's act still fits or should be smaller.`)}">Bring the goals back</button></p></div></section>`;
}

// The My season note. Without a North stars note it carries the week's act itself.
function landSeason() {
  const s = L.season;
  if (!s) return "";
  const n = s.daysLeft;
  const count = n === null ? "" : `<div class="ls-count${n <= 0 ? " due" : ""}"><b>${n === 0 ? "today" : Math.abs(n)}</b><span>${n === 0 ? "it ends" : `day${Math.abs(n) === 1 ? "" : "s"} ${n > 0 ? "to go" : "since it ended"}`}</span><small>${esc(shortDate(s.until))}</small></div>`;
  const act = s.act
    ? `<div class="html">${s.act.html}</div>${s.act.by ? `<small class="${s.act.late ? "late" : "muted"}">by ${esc(shortDate(s.act.by))}</small>` : ""}`
    : `<p class="muted">Nothing chosen yet.</p>`;
  return `<section class="panel land-step land-season">
    <div class="ls-body"><div class="label">My season${s.from ? ` · ${esc(shortDate(s.from))} to ${esc(shortDate(s.until))}` : ""}</div>
      <p class="ls-text">${esc(s.sentence)}</p>
      <ol class="lm-list">${s.mine.map((x) => `<li class="html">${x}</li>`).join("")}</ol>
      ${L.stars ? "" : `<div class="lm-act"><div class="label">This week, one act</div>${act}</div>`}
      <p class="muted ls-foot"><a href="${obsidian(s.note)}">Open the note</a>
        ${L.stars ? "" : `<button class="tiny" data-run="Read my note My season (4 - Archive/practice/My season.md) with me. Ask whether this week's one act is done, yes or no. If it is, tick it and help me choose the next one, small enough for a week. Only one act, and write it only when I say so.">${s.act ? "Check in" : "Choose one"}</button>`}</p></div>
    ${count}</section>`;
}

function landStep() {
  const c = L.crossing;
  if (!c) return `<section class="panel land-step"><div class="ls-body"><div class="label">The step</div><p class="muted">No crossing yet. The first one scores the five threads and agrees one step for the next 30 days.</p>
    <button class="tiny" data-run="/homestead:the-crossing">Start the first crossing</button></div></section>`;
  const n = c.checkIn;
  const count = n === null ? "" : n > 0
    ? `<div class="ls-count"><b>${n}</b><span>day${n === 1 ? "" : "s"} to the check</span><small>${esc(shortDate(c.check))}</small></div>`
    : `<div class="ls-count due"><b>${n === 0 ? "today" : -n}</b><span>${n === 0 ? "the check is" : `day${n === -1 ? "" : "s"} past the check`}</span><small>${esc(shortDate(c.check))}</small></div>`;
  const step = (c.stepHtml || "").replace(/\s*Check \d{4}-\d{2}-\d{2},? yes or no\.?/i, "");
  return `<section class="panel land-step">
    <div class="ls-body"><div class="label">The step · ${esc(c.month)}</div>
      <div class="html ls-text">${step || `<p class="muted">No step agreed this month.</p>`}</div>
      <p class="muted ls-foot">${c.agreed ? `agreed ${esc(shortDate(c.agreed))} · ` : ""}done, yes or no?
        <button class="tiny" data-run="/homestead:the-crossing">${n !== null && n <= 0 ? "Check it" : "Crossing"}</button></p></div>
    ${count}</section>`;
}

function landThreads() {
  const c = L.crossing;
  if (!c) return "";
  const tiles = c.threads.map((t) => {
    const held = c.bottleneck && c.bottleneck.toLowerCase().startsWith(t.name.toLowerCase());
    const bar = t.score === null
      ? `<div class="lt-none">${esc(t.note || "not scored")}</div>`
      : `<div class="lt-bar" title="${t.score} of 5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < t.score ? "on" : ""}"></i>`).join("")}</div><div class="lt-score">${t.score}<span>/5</span></div>`;
    return `<li class="lt${held ? " held" : ""}"><div class="lt-name"><span class="lt-icon">${THREAD_ICON[t.name] ?? ""}</span>${esc(t.name)}</div>${bar}${held ? `<div class="lt-held">holds the rest back</div>` : ""}</li>`;
  }).join("");
  return `<section class="panel land-threads"><h2>Five threads <span class="sub"><a href="${obsidian(c.detail || c.ledger)}">${esc(c.detail || c.ledger)}</a></span></h2><ul class="lt-grid">${tiles}</ul></section>`;
}

const LAND_STATUS = { new: "not written yet", written: "ball with them", talking: "talking" };

// The Land people note. Write opens a draft in the chat; nothing goes out from here.
function landPeople() {
  const p = L.people;
  if (!p?.list.length) return "";
  const ask = (x) => `Help me write a first message to ${x.name}, from their entry in the Land people note. Read what they wrote in the group first, then draft one short message in my voice. Only a draft: ask me before anything is sent.`;
  const cards = p.list.map((x) => `<li class="lp"><div class="lp-main">
        ${x.link ? `<a class="lp-name" href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.name)}</a>` : `<span class="lp-name">${esc(x.name)}</span>`}
        <div class="lp-meta"><span class="lp-km">${esc(x.place)}</span> · ${x.draft ? "draft ready, not sent" : esc(LAND_STATUS[x.status])}</div>
        ${x.about ? `<p class="lp-about">${esc(x.about)}</p>` : ""}
        ${x.together ? `<p class="lp-about"><span class="label">Together, maybe</span> ${esc(x.together)}</p>` : ""}
        ${x.door ? `<p class="muted small">${esc(x.door)}</p>` : ""}
        ${x.draft ? `<details class="lp-draft"><summary>The draft</summary><p>${esc(x.draft)}</p></details>
        <button class="tiny" data-run="${esc(`/beeper:thread-reply ${x.name}`)}" title="Opens it in the chat, which still asks before it sends">Review and send</button>
        <button class="tiny ghost" data-copy="${esc(x.draft)}">Copy</button>` : x.status === "new" ? `<button class="tiny" data-run="${esc(ask(x))}">Write</button>` : ""}
      </div></li>`).join("");
  return `<section class="panel land-people"><h2>People for the land <span class="sub"><a href="${obsidian(p.note)}">${esc(p.note)}</a></span></h2>
    ${p.act ? `<div class="html lp-act">${p.act}</div>` : ""}<ul class="lp-list">${cards}</ul></section>`;
}

function landNear() {
  const n = L.near;
  if (!n.watch) return `<section class="panel"><h2>Near the land</h2><p class="muted">No Baldio watch note yet (projects/retro-suburbia/Baldio watch.md).</p></section>`;
  if (!n.base) return `<section class="panel"><h2>Near the land</h2><p class="muted">Set the base in <a href="${obsidian(n.watch)}">${esc(n.watch)}</a>'s frontmatter (base, base_lat, base_lng) to rank projects by distance.</p></section>`;
  const pulled = n.pulled ? ` · pulled ${esc(ago(n.pulled))}` : "";
  const cards = n.projects.map((p, i) => `<li class="lp">
      <div class="lp-rank">${i + 1}</div>
      <div class="lp-main">
        <a class="lp-name" href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.name)}</a>
        <div class="lp-meta"><span class="lp-km">~${p.km} km</span> ${esc(p.place)} · ${esc(p.type)}${p.stage ? ` · ${esc(p.stage)}` : ""}</div>
        ${p.why.length ? `<div class="lp-why">${p.why.map((w) => `<span>${esc(w)}</span>`).join("")}</div>` : ""}
        ${p.needs ? `<p class="lp-needs"><span class="label">They need</span>${esc(p.needs)}</p>` : ""}
      </div></li>`).join("");
  return `<section class="panel land-near"><h2>Near the land <span class="sub">from ${esc(n.base)} · ${n.count} projects on Baldio${pulled}</span>
      <button class="tiny" id="landRefresh" title="Pull Baldio again (at most once an hour, as Baldio asks)">Refresh</button>
      <button class="tiny" data-run="Read the five Baldio projects nearest my base on the Land screen with me: which one fits the next step, and what one small first contact could be. Short, then one question.">Ask</button></h2>
    ${n.stale ? `<p class="muted">Baldio did not answer (${esc(n.stale)}), so this is the last copy.</p>` : ""}
    ${cards ? `<ol class="lp-list">${cards}</ol>` : `<p class="muted">Baldio could not be reached yet.</p>`}
    <p class="muted small">Within 60 km of the base, ranked by nearness and by what each project says it does and needs. Notes in <a href="${obsidian(n.watch)}">${esc(n.watch)}</a>.</p></section>`;
}

function landEvents() {
  const e = L.near.events ?? [];
  if (!e.length) return "";
  return `<section class="panel land-events"><h2>Gatherings near the base <span class="sub">Baldio, within 50 km</span></h2><ul class="le-list">${e.map((x) =>
    `<li><span class="le-date${x.date ? "" : " open"}">${x.date ? esc(shortDate(x.date)) : "date tbd"}</span>
      <span class="le-what"><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a><span class="muted">${esc(x.place)} · ~${x.km} km${x.time ? ` · ${esc(x.time)}` : ""}</span></span></li>`).join("")}</ul></section>`;
}

function landBrief() {
  const b = L.brief;
  if (!b) return "";
  return `<section class="panel land-brief"><h2>Re.Rural <span class="sub"><a href="${obsidian(b.name)}">${esc(shortDate(b.date))} brief</a></span>
      <button class="tiny" data-run="/beeper:rerural-scout">Scout</button></h2>
    ${b.html ? `<details><summary>What changed since the last brief</summary><div class="html">${b.html}</div>${b.more ? `<p class="muted"><a href="${obsidian(b.name)}">More in the brief</a></p>` : ""}</details>` : `<p class="muted">The brief has no "Changed since" section.</p>`}</section>`;
}

document.addEventListener("click", async (e) => {
  const b = e.target.closest("#landRefresh");
  if (!b) return;
  b.disabled = true; b.textContent = "Refreshing…";
  await loadLand(true);
});
