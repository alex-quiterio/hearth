// Hearth page script, part "render": render(), the one entry point that redraws the screens. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- render ---------- */

function render() {
  const y = window.scrollY;
  const { config, kin } = S;
  const d = new Date(G.today + "T12:00");
  $("#today").textContent = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });


  $("#actions").innerHTML = config.actions
    .map((a, i) => (/^\/kin:hearth\b/i.test(a.prompt.trim()) ? `<button class="power" data-action="${i}" title="${esc(a.hint ?? a.prompt)}" aria-label="${esc(a.label)}">${icon("refresh")}</button>` : ""))
    .join("");
  if ($("#menu").open) renderMenu();

  const notices = [];
  if (!config.exists) notices.push(`No <code>${esc(config.path)}</code> yet, so the hearth runs on defaults.`);
  if (config.error) notices.push(`Hearth.md: ${esc(config.error)}`);
  if (config.notOnMap?.length) notices.push(`Hearth.md: not on the Kin map: ${config.notOnMap.map(esc).join(", ")}`);
  if (!kin.exists) notices.push(`No Kin map yet. Run <code>/kin:map</code> to draw the first one.`);
  $("#notices").innerHTML = notices.map((n) => `<div class="notice">${n}</div>`).join("");

  $("#garden").innerHTML = gardenSvg();
  $("#legend").innerHTML = legend();

  // Inner work and practice live on the Inner screen; the kin screen keeps the rest, in config order.
  const byPanel = { focus: frostSection, "weak-points": weatherSection, rings: bedsSection };
  // An empty jar hides everything that asks something of you (this week's tending, Focus, Drafts waiting, Weak points):
  // nothing on the screen should ask for what isn't there.
  const empty = capacity() === "none";
  const rest = config.panels.filter((p) => byPanel[p] && !(empty && (p === "focus" || p === "weak-points"))).map((p) => byPanel[p]());
  $("#sections").innerHTML = [empty ? "" : nightSection(), todaySection(), cameSection(), kinEmberSection(), empty ? "" : wateringSection(), forecastSection("kin"), empty ? "" : draftsSection(), birthdaysSection(), ...rest, journalSection()].join("");
  $("#innerScreen").innerHTML = innerScreen();
  settleTome();
  showScreen();
  window.foldPanels?.(); // before the scroll goes back, so the page has its real height
  loadRhythms(); // once: Today and the sheets read who is around from it
  window.scrollTo(0, y);
}

