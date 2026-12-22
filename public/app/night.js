// Hearth page script, part "night": "Before the day", this morning's page and the night's proposals (src/app/night.ts). Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- before the day ---------- */

// The morning's first lines are drafts: Write hands one to beeper:thread-reply, which still asks before any send.
// Once Alex has written to them that day the line is spent, so the card offers a plain Reply instead.
// A proposal is taken through the chat (it applies the change, then ticks it); declining ticks it here.
// The notes are markdown, so their bold and code read as such (inline, part "core"); a draft stays as it would be sent.
function nightSection() {
  const n = S.night;
  if (!n || (!n.morning && !n.nights.length)) return "";
  const onMap = (name) => !!plantOf(name);
  const hhmm = (ms) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  // After Write: what went out on Beeper today, what came back, and an offer to mark them tended. Never marked on its own.
  const after = (p) => {
    const a = n.morning?.after?.[p.name];
    if (!a?.sentAt) return "";
    // The garden already counts a Beeper send as contact; "tended" here means recorded (Tending log, a thread, or marked here).
    const plant = plantOf(p.name);
    const tended = plant?.lastTended === G.today && plant.lastTendedFrom !== "beeper";
    return `<div class="after">
        <p class="after-line muted">Sent at ${hhmm(a.sentAt)}${tended ? " · tended today" : ""}${a.replies.length ? "" : " · no reply yet"}</p>
        ${a.replies.map((r) => `<blockquote class="reply"><span class="muted">${hhmm(r.at)}</span> ${esc(r.text)}</blockquote>`).join("")}
        ${onMap(p.name) && !tended ? `<button class="water tiny" data-water="${esc(p.name)}">Mark tended</button>` : ""}
      </div>`;
  };
  const sent = (p) => !!n.morning?.after?.[p.name]?.sentAt;
  const write = (p) => `/beeper:thread-reply ${p.name}${p.draft && !sent(p) ? ` — start from this morning's first line: "${p.draft}"` : ""}`;
  const person = (p) => `<article class="wcard morning-card${sent(p) ? " is-sent" : ""}">
      <div class="whead">${onMap(p.name) ? `<button class="linkish name" data-sheet="${esc(p.name)}">${esc(p.name)}</button>` : `<strong class="name">${esc(p.name)}</strong>`}</div>
      ${p.why ? `<p class="gesture">${inline(esc(p.why))}</p>` : ""}
      ${p.draft ? `<blockquote class="first-line">${esc(p.draft)}</blockquote>` : ""}
      ${after(p)}
      <div class="ops">
        <button class="tiny" data-run="${esc(write(p))}">${sent(p) ? "Reply" : "Write"}</button>
        ${p.draft && !sent(p) ? `<button class="tiny ghost" data-copy="${esc(p.draft)}">Copy</button>` : ""}
      </div>
    </article>`;
  const m = n.morning;
  const morning = m
    ? `<h3 class="wgroup">This morning</h3>
       ${m.people.length ? `<div class="wgrid">${m.people.map(person).join("")}</div>` : ""}
       ${[...m.promises, ...m.also].length ? `<ul class="night-lines">${[...m.promises, ...m.also].map((l) => `<li>${inline(esc(l))}</li>`).join("")}</ul>` : ""}`
    : "";
  const mark = { taken: "✓ taken", declined: "✕ declined" };
  const proposal = (day) => (p) => `<li class="night-proposal is-${p.state}">
      <div class="what">${p.kind ? kindChip(p.kind) : ""} <span class="change">${inline(esc(p.change))}</span>
        ${p.evidence ? `<div class="evidence muted">${inline(esc(p.evidence))}</div>` : ""}</div>
      ${p.state === "open"
        ? `<span class="ops">
            <button class="tiny" data-run="${esc(`Hearth's night of ${day} proposed this (${p.kind || "change"}): "${p.change}". Evidence: ${p.evidence || "none given"}. Let's look at it together. If I agree, apply it with the right tool, then tick it taken with hearth_dream_settle.`)}">Take</button>
            <button class="tiny ghost" data-decline="${esc(day)}" data-line="${p.line}">Decline</button>
          </span>`
        : `<span class="settled">${mark[p.state]}</span>`}
    </li>`;
  const nights = n.nights
    .map((d) => `<h3 class="wgroup">From the night of ${esc(new Date(d.day + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" }))}</h3>
      ${d.noticed.length ? `<details class="noticed"><summary class="muted">What Hearth noticed</summary><ul>${d.noticed.map((l) => `<li>${inline(esc(l))}</li>`).join("")}</ul></details>` : ""}
      <ul class="night-proposals">${d.proposals.map(proposal(d.day)).join("")}</ul>`)
    .join("");
  return `<section class="panel night"><h2>Before the day <span class="sub">drafts and proposals, nothing done until you say</span></h2>${morning}${nights}</section>`;
}

document.addEventListener("click", async (e) => {
  const copy = e.target.closest("[data-copy]");
  if (copy) {
    await navigator.clipboard.writeText(copy.dataset.copy).then(() => toast("Copied"), () => toast("Could not copy"));
    return;
  }
  const decline = e.target.closest("[data-decline]");
  if (!decline) return;
  decline.disabled = true;
  try {
    const r = await (await fetch("/api/night/settle", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ day: decline.dataset.decline, line: +decline.dataset.line, taken: false }) })).json();
    if (!r.ok) throw new Error(r.error || "not saved");
  } catch (err) {
    toast(`Could not decline it: ${err.message}`);
  }
  load();
});
