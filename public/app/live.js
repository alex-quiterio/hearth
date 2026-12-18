// Hearth page script, part "live": the event stream and catching up after time away. Served with the other parts as one /app.js (src/http/app-script.ts).
function listen() {
  const es = (events = new EventSource("/api/events"));
  let timer;
  let opened = false;
  // After a server restart the stream reconnects: reload in case we missed changes.
  es.onopen = () => { if (opened) load(); opened = true; };
  // The stream dropped: check the server, so a dead one leads to the next server rather than waiting.
  es.onerror = () => { clearTimeout(timer); timer = setTimeout(load, 1000); };
  es.onmessage = (m) => {
    try {
      const type = JSON.parse(m.data).type;
      if (type === "vault") { clearTimeout(timer); timer = setTimeout(() => { watered.clear(); load(); }, 300); }
      // A kin person wrote on Beeper, or Alex wrote to one: the garden, Today and Talk catch up by themselves.
      else if (type === "beeper") { clearTimeout(timer); timer = setTimeout(() => { load(); if (screen() === "talk") fetchTalk(); }, 300); }
    } catch {}
  };
}

/* Stay current without a refresh: catch up when the tab comes back after a while away (a sleeping
   laptop or a backgrounded phone misses events), and when the day turns over while the page is open. */
const STALE_MS = 60_000;
let awayAt = 0;
let shownDay = new Date().toDateString();
function catchUp() {
  if (document.hidden) { awayAt = Date.now(); return; }
  const day = new Date().toDateString();
  if (day !== shownDay || (awayAt && Date.now() - awayAt > STALE_MS)) load();
  shownDay = day;
  awayAt = 0;
}
document.addEventListener("visibilitychange", catchUp);

/* Back after two days or more (the server counts visits across every browser): the dashboard's own note is
   stale too, so /kin:hearth starts by itself. With a conversation in the panel it asks first instead of replacing it. */
function refreshAfterAway(days) {
  if (running || proposal) return;
  const prompt = S.config.actions.find((a) => /hearth/i.test(a.prompt))?.prompt ?? "/kin:hearth";
  toast(`${days} days away: catching the hearth up.`);
  if (hasThread()) startNew(prompt);
  else { openChat(); send(prompt); }
}
setInterval(() => !document.hidden && catchUp(), 60_000);

