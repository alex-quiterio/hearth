// Hearth page script, part "forecast": the forecast and the small Kin and Inner sections around it. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- the forecast: the dated things ahead, day by day ---------- */

const WEATHER = { clear: ["☀️", "clear"], fair: ["🌤️", "one thing"], cloudy: ["⛅", "two things"], stormy: ["🌧️", "a full day"] };
const EVENT_GLYPH = { birthday: "🎂", watch: "⚑", now: "✦", listen: "👂", promise: "🤝" };
const MOON_GLYPH = { "new moon": "🌑", "full moon": "🌕" };
let forecastPick = null; // the day opened in the forecast; null for the first day with something on it

function forecastPrompt(f, scope) {
  const line = (date, e) => `- ${date} · ${e.what}${e.why ? ` (${e.why})` : ""}`;
  const ahead = f.days.flatMap((d) => [...d.events.map((e) => line(d.date, e)), ...(d.moon ? [`- ${d.date} · ${d.moon}`] : [])]);
  const carried = f.carried.map((e) => line(e.date, e));
  const about = scope === "kin" ? "the people: birthdays, who I'm watching and promises made to people, from the kin map and Hearth.md" : "inner work: the Now list, promises to myself, experiments to listen back to, and the moon, from Hearth.md and Rough Notes";
  return `Here is my Hearth forecast for ${f.today} to ${f.last}, ${about}:\n${ahead.join("\n") || "- nothing dated"}${
    carried.length ? `\n\nPassed but still in Hearth.md:\n${carried.join("\n")}` : ""
  }\n\n${scope === "kin" ? "Read the next two weeks of people with me: who to prepare something for now, which days are crowded, and which passed dates to close or move." : "Read the next two weeks of inner work with me: what to make room for, which dates to keep and which to let go."} Short, then ask me one question. Don't write anything to the vault unless I ask.`;
}

function forecastEvent(e, date) {
  const plant = e.name && plantOf(e.name);
  const who = plant ? `<button class="linkish name" data-sheet="${esc(e.name)}">${EVENT_GLYPH[e.kind]} ${esc(e.what)}</button>` : `<span class="name">${EVENT_GLYPH[e.kind]} ${esc(e.what)}</span>`;
  const op = e.kind === "birthday"
    ? `<button class="tiny" data-run="/beeper:thread-reply ${esc(e.name)} — their birthday is ${esc(date)}">Write</button>`
    : e.kind === "promise" ? `<button class="tiny" data-run="${esc(`I want to look at my promise \"${e.what}\" (due ${date}): was it kept, does it need moving out loud, or is it still on track?`)}">Tend</button>`
    : e.run ? `<button class="tiny" data-run="${esc(e.run)}">Begin</button>` : "";
  return `<li class="fc-${e.kind}">${who}${op ? `<span class="ops">${op}</span>` : ""}${e.why ? `<div class="why muted">${esc(e.why)}</div>` : ""}</li>`;
}

// Each screen forecasts its own world: Kin the people (birthdays, watch dates), Inner the inner work (Now, listen backs, the moon).
const FORECAST_KINDS = { kin: ["birthday", "watch", "promise"], inner: ["now", "listen", "promise"] };
// A promise to someone belongs to the people, one Alex made to themselves to the inner work.
const inScope = (e, scope) => FORECAST_KINDS[scope].includes(e.kind) && (e.kind !== "promise" || !!e.name === (scope === "kin"));
const weatherFor = (n) => (n === 0 ? "clear" : n === 1 ? "fair" : n === 2 ? "cloudy" : "stormy");
function forecastSection(scope = "kin") {
  const all = S.forecast;
  if (!all) return "";
  const days = all.days.map((d) => {
    const events = d.events.filter((e) => inScope(e, scope)), moon = scope === "inner" ? d.moon : null;
    return { ...d, events, moon, weather: weatherFor(events.length) };
  });
  const f = { ...all, days, carried: all.carried.filter((e) => inScope(e, scope)) };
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
    note ? `<div class="inner-note"><div class="label">${esc(title)}${note.updated ? ` · ${esc(day(note.updated))}` : ""}</div>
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

