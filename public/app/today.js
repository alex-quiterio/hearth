// Hearth page script, part "today": the week's cards, Today, the capacity jar, birthdays and drafts. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- sections ---------- */

const kindChip = (k) => `<span class="kind kind-${esc(String(k).toLowerCase())}">${esc(k)}</span>`;

// What a Write button asks for: this week's gesture while it is still to do, and a plain reply once it is done.
const writeTo = (name, w) => `/beeper:thread-reply ${name}${w?.gesture && !w.done ? ` — gesture: ${w.gesture}` : ""}`;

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
        <button class="tiny" data-run="${esc(writeTo(t.name, t))}">Write</button>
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
// The ranking itself is the server's (S.today, src/garden/today.ts), the same list the chat reads. The page
// only adds what the browser alone knows: who is around on Beeper right now (+15), and what was just tended or
// set aside here before the vault catches up.
function todayQueue() {
  const now = Date.now(), hidden = new Set(notToday());
  const recent = new Map((S.drafts ?? []).toReversed().map((d) => [d.name, d])); // newest wins
  const out = [];
  for (const pick of S.today ?? []) {
    const p = plantOf(pick.name);
    if (!p || p.name !== pick.name || hidden.has(p.name) || watered.has(p.name)) continue;
    const r = rhythmOf(p.name);
    const around = r && (now - r.lastReceived < 15 * 60_000 || (r.lift >= 1.5 && r.n >= 20));
    const w = G.thisWeek.find((t) => t.name === p.name && !t.done);
    out.push({ p, why: pick.why, score: pick.score + (around ? 15 : 0), around, rhythm: r, draft: recent.get(p.name), gesture: w?.gesture });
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

