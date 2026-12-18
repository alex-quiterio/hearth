// Hearth page script, part "practice": the thinking skills and their practice modes. Served with the other parts as one /app.js (src/http/app-script.ts).
// The emergent-practice modes, shown under that skill in the main menu.
const PRACTICE_MODES = [
  ["cast", "cast a spell"], ["write a spell", "write a spell"], ["sit", "sit"], ["feel", "feel"],
  ["woes", "woes check-in"], ["the future", "write the future"], ["circle", "circle"], ["inventory", "inventory"],
];
const SKILL_MODES = { "/thinking:emergent-practice": PRACTICE_MODES };

const roman = (n) => [[50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]].reduce((out, [v, r]) => { while (n >= v) { out += r; n -= v; } return out; }, "");
function thinkingSection() {
  const t = S.thinking;
  if (!t) return "";
  const today = new Date().toISOString().slice(0, 10);
  const woes = (t.woes ?? []).map((w) => `<button class="chip" title="${esc(w.rhythm || "woe")}" data-run="/thinking:emergent-practice woes check-in with ${esc(w.name)}">${esc(w.name)}${w.rhythm ? ` <span class="muted">${esc(w.rhythm)}</span>` : ""}</button>`).join("");
  // Who is a woe is private: under the veil only the count shows, and the names are not in the page at all.
  const woeCount = (t.woes ?? []).length;
  const woesVeiled = S.config.innerVeiled && !unveiled.woes;
  const woesRow = !woes ? "" : woesVeiled
    ? `<div class="label">Woes</div><button class="woe-seal" data-unveil="woes" title="Break the seal to read"><span class="seal" aria-hidden="true">${woeCount}</span><span>${woeCount === 1 ? "one woe" : `${woeCount} woes`}, sealed<small>touch to break the seal</small></span></button>`
    : `<div class="label">Woes ${S.config.innerVeiled ? `<button class="tiny ghost" data-veil="woes">seal again</button>` : ""}</div><div class="chips">${woes}</div>`;
  const exp = t.experiments.map((e) => {
    const due = e.listenOn && e.listenOn <= today;
    return `<li><a href="${noteLink(e.name)}" target="_blank" rel="noopener" title="Open in a new window">${esc(e.name.replace(/^Emergent /, ""))}</a>
      ${e.listenOn ? `<span class="${due ? "badge" : "muted"}">listen ${due ? "now" : `on ${esc(e.listenOn)}`}</span>` : ""}
      ${due ? `<button class="tiny" data-run="/thinking:emergent listen back on ${esc(e.name)}">Listen back</button>` : ""}</li>`;
  }).join("");
  // No start button here: the menu already holds emergent practice and every mode of it.
  if (!t.exists && !woes) return `<section class="panel thinking"><h2>Practice</h2>
    <p class="muted">Nothing kept yet. The first practice starts the log and the spellbook; every mode is in the menu.</p></section>`;
  return `<section class="panel thinking"><h2>Practice</h2>
    <div class="inner-cols">
      <div>
        ${t.practices ? `<div class="label">Practices held</div><div class="html">${t.practices}</div>` : ""}
        ${t.recent ? `<div class="label">Lately</div><div class="html">${t.recent}</div>` : ""}
      </div>
      <div>
        ${woesRow}
        ${exp ? `<div class="label">Experiments</div><ul>${exp}</ul>` : ""}
      </div>
    </div></section>`;
}

