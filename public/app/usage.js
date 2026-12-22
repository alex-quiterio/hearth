// Hearth page script, part "usage": what Hearth's own use comes to, shown only when asked. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- usage: read when the panel opens, never before ---------- */

const usd = (n) => (n > 0 && n < 0.01 ? "under $0.01" : `$${n.toFixed(2)}`);
const usageDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString([], { day: "numeric", month: "short" });

function usagePanel(u) {
  const rows = [
    ["This chat", u.chat === null ? "nothing yet" : usd(u.chat)],
    ["Today", usd(u.today)],
    ["Last 7 days", usd(u.week)],
    ["This month", usd(u.month)],
    ...(u.monthAlone ? [["of it, nights and mornings", usd(u.monthAlone)]] : []),
    ...(u.limit ? [["Day limit for chats", `${usd(u.limit.spent)} of ${usd(u.limit.dayUsd)}`]] : []),
  ];
  const list = (xs) => `<dl class="usage-list">${xs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const heavy = (u.heaviest ?? []).map((h) => [h.title ?? "A deleted conversation", usd(h.costUsd)]);
  return `${list(rows)}${heavy.length ? `<h3>Heaviest chats, last 7 days</h3>${list(heavy)}` : ""}
    <p class="muted">An estimate of how heavy the use was, not a bill: Hearth runs on your Claude login. A reply still being written is not in it yet.${u.since ? ` Counted since ${esc(usageDay(u.since))}.` : ""}</p>`;
}

async function openUsage() {
  $("#menu").close();
  $("#usageBody").innerHTML = `<p class="muted">Reading the log…</p>`;
  $("#usage").showModal();
  try {
    const res = await fetch(`/api/usage${sessionId ? `?session=${encodeURIComponent(sessionId)}` : ""}`);
    if (!res.ok) throw new Error(res.status === 404 ? "this server predates it, restart Hearth" : res.status);
    $("#usageBody").innerHTML = usagePanel(await res.json());
  } catch (e) {
    $("#usageBody").innerHTML = `<p class="muted">Usage did not load: ${esc(e.message)}.</p>`;
  }
}
$("#usageOpen").onclick = openUsage;
$("#usage").addEventListener("click", (e) => { if (e.target === $("#usage")) $("#usage").close(); });

