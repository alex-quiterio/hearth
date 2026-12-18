import { daysBetween, type IsoDate } from "../shared/dates";
import { sameName } from "../shared/names";

// Who holds Alex: the other direction of care, read fresh from what has happened, never stored.
// Three signals, newest weighing most: the times Alex said someone held them (Held lines in the
// Tending log), who reached for Alex first on Beeper, and how close the Kin map says they are.
// It is a reading, not a verdict: recomputed every time, so it moves as the events do. Pure.

export type HeldMoment = { name: string; date: IsoDate; note: string };
export type CameFirst = { name: string; month: number; season: number; last: number };
export type Holder = { name: string; score: number; why: string[] };

const DAY_MS = 86_400_000;
/** Half-life, in days, of a time someone held Alex: after six weeks it counts half. */
const HALF_LIFE = 42;
const RING_WEIGHT: Record<string, number> = { core: 15, close: 10, warm: 3 };

const ago = (n: number) => (n <= 0 ? "today" : n === 1 ? "yesterday" : n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} weeks ago` : `${Math.round(n / 30)} months ago`);
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

export function whoHolds({
  people,
  held,
  cameFirst,
  today,
  now,
}: {
  people: { name: string; ring: string }[];
  held: HeldMoment[];
  cameFirst: CameFirst[];
  today: IsoDate;
  now: number;
}): Holder[] {
  const out: Holder[] = [];
  for (const p of people) {
    const mine = held.filter((h) => sameName(h.name) === sameName(p.name) && h.date <= today);
    const first = cameFirst.find((c) => sameName(c.name) === sameName(p.name));
    let score = 0;
    const why: string[] = [];
    if (mine.length) {
      score += mine.reduce((s, h) => s + 40 * 0.5 ** (daysBetween(h.date, today) / HALF_LIFE), 0);
      const last = mine.reduce((a, b) => (a.date > b.date ? a : b));
      why.push(`held you ${ago(daysBetween(last.date, today))}${last.note ? ` (${last.note})` : ""}${mine.length > 1 ? `, ${times(mine.length)} in all` : ""}`);
    }
    if (first && first.season) {
      score += Math.min(30, first.month * 6 + (first.season - first.month) * 2);
      why.push(
        first.month
          ? `reached for you first ${times(first.month)} this month`
          : `reached for you first ${times(first.season)} this season, last ${ago(Math.floor((now - first.last) / DAY_MS))}`,
      );
    }
    // Closeness alone does not make a holder: it only weighs for someone something already points to.
    if (!why.length) continue;
    score += RING_WEIGHT[p.ring] ?? 0;
    out.push({ name: p.name, score: Math.round(score), why });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** How long since anyone was recorded holding Alex: null when never. */
export const daysSinceHeld = (held: HeldMoment[], today: IsoDate) => {
  const past = held.filter((h) => h.date <= today);
  return past.length ? daysBetween(past.reduce((a, b) => (a.date > b.date ? a : b)).date, today) : null;
};

/** The briefing's lines: the first few holders, and one quiet line when nobody has held Alex for a while. */
export function holderLines(holders: Holder[], held: HeldMoment[], today: IsoDate, count = 3): string {
  const lines = holders.slice(0, count).map((h) => `- ${h.name}: ${h.why.join("; ")}`);
  const since = daysSinceHeld(held, today);
  if (since == null) lines.push("- Nobody recorded as holding Alex yet: the record starts when Alex names someone.");
  else if (since >= 21) lines.push(`- Nobody recorded as holding Alex for ${since} days.`);
  return lines.join("\n");
}
