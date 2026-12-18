// Hearth page script, part "garden": the garden SVG: beds, plants, clearings, threads, the fire. Served with the other parts as one /app.js (src/http/app-script.ts).
/* ---------- the garden svg ---------- */

const BEDS = { core: [70, 140], close: [140, 220], warm: [220, 290], new: [290, 350], drifting: [350, 398] };
const SIZE = { core: 1.35, close: 1.05, warm: 0.9, new: 0.75, drifting: 0.8 };

function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return (h >>> 0) / 4294967295;
}

let gardenShown = false;
function gardenSvg() {
  const C = 400;
  let beds = "";
  RING_ORDER.forEach((k, i) => {
    const [a, b] = BEDS[k];
    beds += `<circle class="bed bed-${k}" cx="${C}" cy="${C}" r="${(a + b) / 2}" stroke-width="${b - a - 4}"/>`;
    beds += `<text class="bed-label" x="${C}" y="${C - (a + b) / 2 + 4}" text-anchor="middle">${RING_NAME[k]}</text>`;
  });
  // fallen leaves drift in the outer bed
  let fallen = "";
  for (let i = 0; i < 18; i++) {
    const t = (i / 18) * Math.PI * 2 + 0.3, r = 360 + hash("leaf" + i) * 30;
    // the outer group places the leaf; the inner path rocks in the wind on its own clock
    fallen += `<g transform="translate(${C + r * Math.cos(t)} ${C + r * Math.sin(t)}) rotate(${hash("r" + i) * 360})"><path class="fallen" d="M0 0 C 4 -3, 8 -3, 11 0 C 8 3, 4 3, 0 0Z"
      style="animation-duration:${(7 + hash("fd" + i) * 6).toFixed(1)}s;animation-delay:-${(hash("fl" + i) * 8).toFixed(1)}s"/></g>`;
  }
  let plants = "";
  const at = {};
  const anchors = groupAnchors();
  for (const k of RING_ORDER) {
    const list = G.plants.filter((p) => p.ring === k);
    const [a, b] = BEDS[k];
    const gap = 0.42; // keep the top of each bed free for its label
    const span = Math.PI * 2 - gap;
    const { seats, step } = seatsFor(list, (a + b) / 2 + 8, anchors, k === "core" ? 96 : 66); // trees need more room than stems
    list.forEach((p) => {
      const t = seats.get(p.name) + (hash(p.name) - 0.5) * step * 0.35;
      const r = (a + b) / 2 + 8 + (hash(p.name + "r") - 0.5) * (b - a) * 0.25;
      at[p.name] = { t, r };
      plants += plantSvg(p, C + r * Math.cos(t), C + r * Math.sin(t));
    });
  }
  // The rings fill in from the fire outward the first time the map appears, not on every refresh.
  const arriving = !gardenShown;
  gardenShown = true;
  return `<svg viewBox="0 0 800 800" class="${capacity() === "none" ? "resting" : ""}${arriving ? " arriving" : ""}" role="group" aria-label="Kin map: the rings around the hearth">
    <defs><radialGradient id="glow"><stop offset="0" stop-color="var(--amber)" stop-opacity=".45"/><stop offset="1" stop-color="var(--amber)" stop-opacity="0"/></radialGradient></defs>
    ${beds}${fallen}
    <circle cx="400" cy="400" r="78" fill="url(#glow)" class="glow"/>
    ${fire()}
    ${threadsSvg(at)}
    ${plants}
  </svg>`;
}

/* People who have each other sit together: each circle or pair gets a direction from the fire,
   and its members take the seats nearest to it in their own ring. Everyone else keeps the map's order. */
function groupAnchors() {
  const mesh = G.mesh ?? { circles: [], pairs: [] };
  const groups = [...mesh.circles.map((c) => c.members), ...mesh.pairs];
  // Groups that share someone face the same way, so a person in two of them keeps all their people near.
  const sets = [];
  for (const members of groups) {
    const joined = new Set(members);
    for (let i = sets.length - 1; i >= 0; i--)
      if ([...sets[i]].some((n) => joined.has(n))) sets.splice(i, 1)[0].forEach((n) => joined.add(n));
    sets.push(joined);
  }
  const of = new Map();
  sets.forEach((members, i) => {
    const angle = -Math.PI / 2 + 0.21 + ((Math.PI * 2 - 0.42) * (i + 0.5)) / sets.length;
    for (const n of members) of.set(n, angle);
  });
  return of;
}
function seatsFor(list, r, anchors, width) {
  const gap = 0.42, start = -Math.PI / 2 + gap / 2, span = Math.PI * 2 - gap; // the top of each bed stays free for its label
  const step = span / Math.max(list.length, 1), tight = Math.min(step, width / r);
  const seats = new Map();
  // Each group present in this bed is a block of close seats centred on its direction.
  const blocks = new Map();
  for (const p of list) if (anchors.has(p.name)) blocks.set(anchors.get(p.name), [...(blocks.get(anchors.get(p.name)) ?? []), p]);
  const taken = [];
  for (const [angle, members] of blocks) {
    const half = ((members.length - 1) * tight) / 2;
    const mid = Math.min(Math.max(angle - start, half + tight / 2), span - half - tight / 2);
    members.forEach((p, i) => seats.set(p.name, start + mid - half + i * tight));
    taken.push([mid - half - tight, mid + half + tight]);
  }
  // Everyone else spreads evenly over what is left of the bed, in the map's order.
  const free = [];
  let from = 0;
  for (const [a, b] of taken.sort((x, y) => x[0] - y[0])) {
    if (a > from) free.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < span) free.push([from, span]);
  const rest = list.filter((p) => !seats.has(p.name));
  const room = free.reduce((n, [a, b]) => n + b - a, 0);
  rest.forEach((p, i) => {
    let u = ((i + 0.5) * room) / rest.length;
    const seg = free.find(([a, b]) => (u <= b - a ? true : ((u -= b - a), false))) ?? [0, 0];
    seats.set(p.name, start + (room > 0 ? seg[0] + u : step * (i + 0.5)));
  });
  return { seats, step: Math.min(tight, room > 0 && rest.length ? room / rest.length : tight) };
}

/* The threads between people: who has whom besides you. They run along the ground like roots,
   bending round the fire with the beds, never across it. */
const TAU = Math.PI * 2;
// One strand from a to b ({t, r} around the fire), the short way round unless told to go forward.
function strand(a, b, lift, forward) {
  let d = (((b.t - a.t) % TAU) + TAU) % TAU;
  if (!forward && d > Math.PI) d -= TAU;
  const n = Math.max(2, Math.ceil(Math.abs(d) / 0.1));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, t = a.t + d * u, r = a.r + (b.r - a.r) * u + lift * Math.sin(Math.PI * u);
    pts.push(`${(400 + r * Math.cos(t)).toFixed(1)} ${(400 + r * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join("L")}`;
}
let THREADS = [];
// Each circle or pair is a clearing: one soft pool of light on the ground that holds its people,
// a small circle of their own inside the rings.
function threadsSvg(at) {
  const mesh = G.mesh ?? { circles: [], pairs: [] };
  THREADS = [];
  const groups = [...mesh.circles.map((c) => ({ members: c.members, title: c.name })), ...mesh.pairs.map((m) => ({ members: m, title: "" }))];
  const out = groups.map((g) => {
    const m = g.members.filter((n) => at[n]);
    if (m.length < 2) return "";
    // Along each bed through the people in it, starting after the widest gap, then one short bridge from bed to bed.
    const xy = (n) => [at[n].r * Math.cos(at[n].t), at[n].r * Math.sin(at[n].t)];
    const far = (a, b) => Math.hypot(xy(a)[0] - xy(b)[0], xy(a)[1] - xy(b)[1]);
    let d = "", bridges = "";
    const done = [];
    for (const ring of RING_ORDER) {
      const here = m.filter((n) => plantOf(n)?.ring === ring).sort((x, y) => at[x].t - at[y].t);
      if (!here.length) continue;
      const gap = (i) => (((at[here[(i + 1) % here.length]].t - at[here[i]].t) % TAU) + TAU) % TAU;
      let widest = 0;
      here.forEach((_, i) => { if (gap(i) > gap(widest)) widest = i; });
      const order = here.map((_, i) => here[(widest + 1 + i) % here.length]);
      for (let i = 0; i + 1 < order.length; i++) d += strand(at[order[i]], at[order[i + 1]], 0, true);
      if (done.length) {
        const [a, b] = here.flatMap((x) => done.map((y) => [x, y])).reduce((best, pair) => (far(...pair) < far(...best) ? pair : best));
        bridges += strand(at[a], at[b], 0);
      }
      if (order.length === 1) d += strand(at[order[0]], at[order[0]], 0); // someone alone in their bed still gets a pool of their own
      done.push(...here);
    }
    const wide = m.some((n) => plantOf(n)?.ring === "core") ? 118 : 80;
    THREADS.push(m);
    // A bridge between beds is a narrow path, so it does not swallow whoever sits in between.
    const bridge = bridges ? `<path class="thread" data-thread="${THREADS.length - 1}" stroke-width="22" d="${bridges}"/>` : "";
    return `${bridge}<path class="thread" data-thread="${THREADS.length - 1}" stroke-width="${wide}" d="${d}"><title>${esc(`${g.title ? `${g.title}: ` : ""}${listNames(m)}`)}</title></path>`;
  });
  return `<g class="threads" aria-hidden="true" transform="translate(0 -14)">${out.join("")}</g>`;
}
const listNames = (names) => {
  const f = names.map(firstName);
  return f.length < 3 ? f.join(" and ") : `${f.slice(0, -1).join(", ")} and ${f.at(-1)}`;
};
// "Rui and Inês · climbing; Tom": who else holds someone, circle by circle, then the pairs.
function heldText(p) {
  const groups = new Map();
  for (const h of p.heldBy ?? []) groups.set(h.circle ?? "", [...(groups.get(h.circle ?? "") ?? []), h.name]);
  return [...groups].map(([c, names]) => `${listNames(names)}${c ? ` · ${c}` : ""}`).join("; ");
}
// Light the threads of the plant under the pointer, and the people at their other ends.
function lightThreads(name) {
  const svg = $("#garden svg");
  if (!svg) return;
  const lit = new Set();
  svg.querySelectorAll(".thread").forEach((el) => {
    const m = THREADS[+el.dataset.thread] ?? [];
    const on = !!name && m.includes(name);
    el.classList.toggle("lit", on);
    if (on) m.forEach((n) => lit.add(n));
  });
  svg.classList.toggle("threading", lit.size > 0);
  svg.querySelectorAll(".plant").forEach((el) => el.classList.toggle("held", lit.has(el.dataset.plant) && el.dataset.plant !== name));
}

function fire() {
  return `<g class="fire" transform="translate(400 414)" aria-hidden="true">
    <rect x="-26" y="2" width="52" height="9" rx="4.5" class="log" transform="rotate(12)"/>
    <rect x="-26" y="2" width="52" height="9" rx="4.5" class="log" transform="rotate(-12)"/>
    <path class="flame f1" d="M0 4 C -18 -4, -16 -26, -2 -44 C -2 -30, 10 -28, 8 -14 C 14 -20, 16 -10, 16 -4 C 14 2, 8 4, 0 4Z"/>
    <path class="flame f2" d="M0 4 C -10 0, -10 -16, 0 -28 C 2 -18, 9 -14, 8 -4 C 6 2, 3 4, 0 4Z"/>
    <path class="flame f3" d="M0 4 C -5 2, -5 -6, 0 -14 C 2 -8, 5 -5, 4 0 C 3 3, 1 4, 0 4Z"/>
    ${sparks()}
  </g>`;
}
// A few sparks lift off the fire and fade, each on its own clock so they never rise together.
function sparks() {
  let out = "";
  for (let i = 0; i < 7; i++) {
    const x = (hash("spark" + i) - 0.5) * 22, dx = (hash("sdx" + i) - 0.5) * 30;
    out += `<circle class="spark" cx="${x.toFixed(1)}" cy="-18" r="${(1 + hash("sr" + i) * 1.2).toFixed(2)}"
      style="--dx:${dx.toFixed(1)}px;animation-duration:${(3.2 + hash("sd" + i) * 2.6).toFixed(2)}s;animation-delay:-${(hash("sl" + i) * 5).toFixed(2)}s"/>`;
  }
  return out;
}

const LEAF = "M0 0 C 5 -4, 11 -4, 15 0 C 11 4, 5 4, 0 0Z";

function plantSvg(p, x, y) {
  const s = SIZE[p.ring] ?? 1;
  // With an empty jar the garden rests: no plant droops or yellows to point at someone owed.
  const th = capacity() === "none" && ["thirsty", "wilting"].includes(p.thirst) ? "ok" : p.thirst || "unknown";
  const droop = th === "wilting" ? 1 : th === "thirsty" ? 0.45 : 0;
  let body = "";
  if (th === "unknown") {
    body = `<ellipse class="seed" cx="0" cy="-3" rx="5" ry="3.6"/><path class="stem" d="M0 -5 C 0 -9, 1 -11, 0 -13"/><path class="leaf" d="${LEAF}" transform="translate(0 -12) rotate(-60) scale(.5)"/>`;
  } else if (p.ring === "new") {
    body = `<path class="stem" d="M0 0 C 0 -6, 0 -10, 0 -15"/>
      <path class="leaf" d="${LEAF}" transform="translate(0 -14) rotate(${-150 + droop * 60}) scale(.8)"/>
      <path class="leaf" d="${LEAF}" transform="translate(0 -14) rotate(${-30 - droop * 60}) scale(.8)"/>`;
  } else if (p.ring === "core") {
    // a small tree: trunk and a round crown that thins with thirst
    const n = th === "wilting" ? 2 : th === "thirsty" ? 3 : 4;
    const blobs = [[0, -34, 13], [-11, -27, 10], [11, -27, 10], [0, -22, 9]].slice(0, n);
    body = `<path class="trunk" d="M-2 0 L-1.5 -22 L1.5 -22 L2 0Z"/>${blobs.map(([cx, cy, r]) => `<circle class="leaf" cx="${cx}" cy="${cy + droop * 4}" r="${r}"/>`).join("")}`;
  } else {
    const bend = droop * 10;
    const top = `${bend} -28`;
    body = `<path class="stem" d="M0 0 C 0 -10, ${bend * 0.3} -20, ${top}"/>`;
    const leaves = th === "wilting" ? [[-9, 1], [-17, -1]] : [[-9, 1], [-15, -1], [-21, 1], [-25, -1]].slice(0, th === "thirsty" ? 3 : 4);
    for (const [ly, side] of leaves) {
      const ang = side > 0 ? -25 + droop * 70 : -155 - droop * 70;
      body += `<path class="leaf" d="${LEAF}" transform="translate(${(bend * -ly) / 28} ${ly}) rotate(${ang})"/>`;
    }
    if (p.ring === "warm" && th !== "wilting") body += `<circle class="bloom" cx="${bend}" cy="-30" r="4.5"/><circle class="bloom-heart" cx="${bend}" cy="-30" r="1.8"/>`;
    if (th === "wilting") body += `<path class="leaf fallen-own" d="${LEAF}" transform="translate(6 2) rotate(10) scale(.8)"/>`;
  }

  const until = p.watch ? daysUntil(p.watch.until) : null;
  const marks = [
    p.place ? `<rect class="place place-${p.place}" x="-10" y="3" width="20" height="3" rx="1.5"/>` : "",
    p.pinned != null ? `<ellipse class="stone" cx="-13" cy="1" rx="5" ry="3.5"/>` : "",
    p.watch ? `<g class="flag ${until != null && until <= 7 ? "near" : ""}" transform="translate(12 0)"><path d="M0 0 V-16"/><path class="ribbon" d="M0 -16 L8 -13 L0 -10Z"/></g>` : "",
    p.thisWeek ? drop(p) : "",
    p.nextBirthday && p.nextBirthday.in <= SOON ? candle() : "",
  ].join("");

  const bday = p.nextBirthday && p.nextBirthday.in <= SOON ? `, birthday ${birthdayWhen(p.nextBirthday.in)}` : "";
  const label = `${p.name}, ${RING_NAME[p.ring]}, ${sinceText(p)}${p.thisWeek ? ", in this week's tending" : ""}${bday}`;
  return `<g class="plant t-${th} ring-${p.ring}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" tabindex="0" role="button" data-plant="${esc(p.name)}" aria-label="${esc(label)}">
    <circle class="hit" r="${24 * s}" cy="${-12 * s}"/>
    <ellipse class="soil" cx="0" cy="2" rx="${11 * s}" ry="${3 * s}"/>
    <g class="sway" style="animation-delay:${(-hash(p.name) * 6).toFixed(2)}s"><g transform="scale(${s})">${body}</g></g>
    ${marks}
    <circle class="ripple" r="6" cy="-6"/>
    <text class="plabel" y="${18}" text-anchor="middle">${esc(firstName(p.name))}</text>
  </g>`;
}

function drop(p) {
  const done = G.thisWeek.find((t) => t.name === p.name)?.done;
  return `<path class="drop ${done ? "done" : ""}" d="M0 -6 C 3 -2, 4 1, 0 4 C -4 1, -3 -2, 0 -6Z" transform="translate(-14 -24) scale(1.2)"/>`;
}

const CANDLE = `<rect class="candle" x="-1.5" y="-6" width="3" height="7" rx="1"/><path class="candle-flame" d="M0 -11 C 2 -8.5, 2 -7, 0 -6.5 C -2 -7, -2 -8.5, 0 -11Z"/>`;
const candle = () => `<g class="bday" transform="translate(14 -20)">${CANDLE}</g>`;

function legend() {
  const sw = (cls, label) => `<span class="lg"><svg viewBox="-12 -24 24 30" width="18" height="22" aria-hidden="true"><g class="plant t-${cls} ring-close"><g transform="scale(.75)">${
    cls === "unknown" ? `<ellipse class="seed" cx="0" cy="-3" rx="5" ry="3.6"/>` :
    `<path class="stem" d="M0 0 C 0 -10, 0 -20, ${cls === "wilting" ? 10 : cls === "thirsty" ? 4 : 0} -28"/><path class="leaf" d="${LEAF}" transform="translate(0 -15) rotate(${cls === "wilting" ? 40 : cls === "thirsty" ? 10 : -25})"/><path class="leaf" d="${LEAF}" transform="translate(0 -9) rotate(${cls === "wilting" ? 140 : cls === "thirsty" ? 170 : -155})"/>`
  }</g></g></svg>${label}</span>`;
  const places = Object.entries(PLACE).map(([k, v]) => `<span class="lg"><i class="pm place-${k}"></i>${v}</span>`).join("");
  return `<div class="lg-row"><span class="lg-title">Since contact</span>${sw("fresh", "in touch recently")}${sw("ok", "due")}${sw("thirsty", "overdue")}${sw("wilting", "long overdue")}${sw("unknown", "no record")}</div>
    <div class="lg-row"><span class="lg-title">Marks</span>
      <span class="lg"><svg viewBox="-6 -7 12 12" width="12" height="12" aria-hidden="true"><path class="drop" d="M0 -6 C 3 -2, 4 1, 0 4 C -4 1, -3 -2, 0 -6Z"/></svg>this week's tending</span>
      <span class="lg"><svg viewBox="-6 -5 12 10" width="12" height="10" aria-hidden="true"><ellipse class="stone" rx="5" ry="3.5"/></svg>pinned</span>
      <span class="lg"><svg viewBox="-2 -18 12 20" width="10" height="16" aria-hidden="true"><g class="flag"><path d="M0 0 V-16"/><path class="ribbon" d="M0 -16 L8 -13 L0 -10Z"/></g></svg>watching</span>
      <span class="lg"><svg viewBox="-4 -12 8 14" width="8" height="14" aria-hidden="true"><g class="bday">${CANDLE}</g></svg>birthday within ${SOON} days</span>
      ${G.mesh?.held ? `<span class="lg"><svg viewBox="0 0 20 8" width="20" height="8" aria-hidden="true"><path class="thread lg-thread" stroke-width="7" d="M4 4 H16"/></svg>they have each other</span>` : ""}
    </div>
    <div class="lg-row"><span class="lg-title">Place</span>${places}</div>`;
}

