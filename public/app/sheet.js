// Hearth page script, part "sheet": the person sheet, the garden tooltip and the page's clicks. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- person sheet ---------- */

function openSheet(name) {
  const p = plantOf(name);
  const w = G.thisWeek.find((t) => t.name === name);
  const n = esc(name);
  if (!p) { toast(`${name} is not in the kin map.`); return; }
  $("#sheet").innerHTML = `<form method="dialog" class="sheet-close"><button class="ghost" aria-label="Close">✕</button></form>
    <h2>${p.linked ? `<a href="${obsidianLink(p.name)}">${n}</a>` : n}</h2>
    ${p.bond ? `<p class="bond">${esc(p.bond)}</p>` : ""}
    ${p.dish?.length ? `<p class="dish" title="What this bond holds, from the dish: line in the Kin map">${p.dish.map((d) => `<span>${esc(d)}</span>`).join("")}</p>` : ""}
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

