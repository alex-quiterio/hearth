// Hearth page script, part "spellbook": the spellbook tome. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- the spellbook: a tome across the whole page ---------- */

// One spell opens each day on its own; the index on the left page turns to any other.
let spellOpen = null;
// The book stays shut until Alex opens it, and stays as he left it.
let bookOpen = localStorage.getItem("spellbookOpen") === "1";
function spellbookSection() {
  const book = S.thinking?.spellbook ?? [];
  if (!book.length) return "";
  const n = book.length;
  if (!bookOpen) return `<section class="panel tome-panel shut" id="spellbook">
    <header class="tome-head">
      <span class="tome-orn" aria-hidden="true">❦</span>
      <div><h2>Spellbook</h2><p class="tome-sub">${n} spells kept, the book is shut</p>
        <button class="cast" data-book="open"><span class="cast-star" aria-hidden="true">✦</span> Open the book</button></div>
      <span class="tome-orn flip" aria-hidden="true">❦</span>
    </header></section>`;
  const at = ((spellOpen ?? S.thinking.spellOfDay ?? 0) % n + n) % n;
  const s = book[at];
  const index = book.map((x, i) => `<li><button class="tome-entry" data-spell="${i}" ${i === at ? `aria-current="true"` : ""}>
      <span class="tome-n">${roman(i + 1)}</span><span class="tome-name">${esc(x.name)}</span></button></li>`).join("");
  let k = 0; // each line rises a breath after the one before
  const verse = s.verse.map((st) => `<p class="stanza">${st.map((l) => `<span class="line" style="--i:${k++}">${esc(l)}</span>`).join("")}</p>`).join("");
  return `<section class="panel tome-panel" id="spellbook">
    <header class="tome-head">
      <span class="tome-orn" aria-hidden="true">❦</span>
      <div><h2>Spellbook</h2><p class="tome-sub">${n} spells kept · ${spellOpen == null ? "today's spell lies open" : "turned to by hand"} · said aloud, slowly, breathing between lines</p>
        <button class="tiny ghost" data-book="shut">shut the book</button></div>
      <span class="tome-orn flip" aria-hidden="true">❦</span>
    </header>
    <div class="tome">
      <nav class="tome-left" aria-label="Spells"><ol>${index}</ol></nav>
      <article class="tome-right" tabindex="-1" aria-live="polite">
        <div class="sigil" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="38" stroke-dasharray="2 5"/><path d="M50 8 L86 71 L14 71 Z M50 92 L14 29 L86 29 Z"/></svg></div>
        <div class="spell-kicker">Spell ${roman(at + 1)}${spellOpen == null && at === S.thinking.spellOfDay ? " · for today" : ""}</div>
        <h3 class="spell-title">${esc(s.name)}</h3>
        ${s.for ? `<p class="spell-for"><span>for</span> ${esc(s.for)}</p>` : ""}
        <div class="incantation">${verse}</div>
        <div class="spell-foot">
          <button class="cast" data-cast="${esc(s.name)}"><span class="cast-star" aria-hidden="true">✦</span> Cast it</button>
          <div class="turn">
            <button class="turn-btn" data-dir="-1" data-spell="${(at - 1 + n) % n}" title="The spell before" aria-label="The spell before"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg></button>
            <button class="turn-btn" data-dir="1" data-spell="${(at + 1) % n}" title="The next spell" aria-label="The next spell"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button>
          </div>
        </div>
        ${s.ritual ? `<details class="ritual"><summary>The ritual around it</summary><div class="html">${s.ritual}</div></details>` : ""}
        ${s.origin ? `<div class="spell-origin html">${s.origin}</div>` : ""}
      </article>
    </div></section>`;
}
// On a phone the index is a ribbon that slides sideways; keep the open spell in the middle of it.
function settleTome() {
  const ribbon = $("#spellbook .tome-left");
  const here = ribbon?.querySelector("[aria-current]");
  if (!here || ribbon.scrollWidth <= ribbon.clientWidth) return;
  ribbon.scrollLeft = here.offsetLeft - (ribbon.clientWidth - here.offsetWidth) / 2;
}
// Turning a page: `dir` says which way it falls, so the new one slides in from that side.
function turnTo(i, dir = 0) {
  spellOpen = i;
  $("#spellbook").outerHTML = spellbookSection();
  const page = $("#spellbook .tome-right");
  if (dir) page.dataset.turn = dir > 0 ? "next" : "back";
  page.focus?.({ preventScroll: true });
  settleTome();
}
document.addEventListener("click", (e) => {
  const lid = e.target.closest("[data-book]");
  if (lid) {
    bookOpen = lid.dataset.book === "open";
    localStorage.setItem("spellbookOpen", bookOpen ? "1" : "0");
    $("#spellbook").outerHTML = spellbookSection();
    settleTome();
    return;
  }
  const turn = e.target.closest("[data-spell]");
  if (turn) {
    const at = $("#spellbook [aria-current]")?.dataset.spell;
    turnTo(+turn.dataset.spell, turn.dataset.dir ? +turn.dataset.dir : at == null ? 0 : +turn.dataset.spell - +at);
    return;
  }
  // Casting lights the verse line by line, then hands the spell to the practice.
  const cast = e.target.closest("[data-cast]");
  if (!cast) return;
  const page = cast.closest(".tome-right");
  const run = () => startNew(`/thinking:emergent-practice cast my spell "${cast.dataset.cast}"`);
  if (page.classList.contains("casting")) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return run();
  page.classList.add("casting");
  const lines = page.querySelectorAll(".line").length;
  setTimeout(run, Math.min(2400, 500 + lines * 120));
});
// A swipe across the open page turns it, like a real leaf: left for the next spell, right for the one before.
let leafStart = null;
document.addEventListener("touchstart", (e) => {
  const page = e.target.closest("#spellbook .tome-right");
  leafStart = page && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
document.addEventListener("touchend", (e) => {
  if (!leafStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - leafStart.x, dy = t.clientY - leafStart.y;
  leafStart = null;
  if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
  const n = S.thinking?.spellbook?.length ?? 0;
  const at = +($("#spellbook [aria-current]")?.dataset.spell ?? 0);
  if (n > 1) turnTo(((at + (dx < 0 ? 1 : -1)) % n + n) % n, dx < 0 ? 1 : -1);
}, { passive: true });

