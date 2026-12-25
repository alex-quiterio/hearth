// Hearth page script, part "fold": panels that fold to their heading. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- folding panels ---------- */

// A screen opens calm: only what today asks for is open, the rest is a heading to press. What you open or fold holds
// through redraws and reloads of this browser tab (sessionStorage); a new tab starts calm again.
const FOLD_OPEN = new Set(["Now", "Season review", "Before the day", "Today", "The step", "North stars", "To say out loud", "Land", "Who I talk to"]);
let folds = {};
try { folds = JSON.parse(sessionStorage.getItem("hearth.folds")) ?? {}; } catch {}

// The heading's own words, without its counts and buttons, name the panel within its screen.
const foldName = (head) => [...head.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.data).join(" ").trim();
function setFold(panel, head, open) {
  panel.classList.toggle("folded", !open);
  $(".fold", head).setAttribute("aria-expanded", String(open));
}
/** Give every panel with a heading of its own a fold. Panels already done are left alone, so it can run after any redraw. */
function foldPanels() {
  for (const panel of document.querySelectorAll("#main section.panel")) {
    const head = $(":scope > h2, :scope.mini > h3", panel);
    if (!head || head.classList.contains("fold-head")) continue;
    const name = foldName(head);
    head.classList.add("fold-head");
    head.dataset.fold = `${panel.closest("[id$=Screen]")?.id ?? ""}:${name}`;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "fold";
    b.setAttribute("aria-label", name);
    head.append(b);
    setFold(panel, head, folds[head.dataset.fold] ?? FOLD_OPEN.has(name));
  }
}
document.addEventListener("click", (e) => {
  const head = e.target.closest(".fold-head");
  // The heading's other buttons and links keep their own work.
  if (!head || e.target.closest("a, button:not(.fold)")) return;
  const open = head.parentElement.classList.contains("folded");
  folds[head.dataset.fold] = open;
  setFold(head.parentElement, head, open);
  try { sessionStorage.setItem("hearth.folds", JSON.stringify(folds)); } catch {}
});
// Land, Talk and single panels redraw on their own: fold them before the browser paints.
new MutationObserver(foldPanels).observe($("#main"), { childList: true, subtree: true });
