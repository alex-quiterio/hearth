// Hearth page script, part "talk": the Talk screen, live from Beeper. Served with the other parts as one /app.js (src/http/app-script.ts).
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

