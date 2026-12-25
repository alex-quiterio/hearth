import { sectionText, type Note } from "../shared/note";
import { dateOf, type IsoDate } from "../shared/dates";

// The Season review: a few questions answered every few months. The note keeps the questions and, under `## Rounds`,
// one `### YYYY-MM-DD` block per round, with "· open" after the date while it is unfinished.
// Only dates leave this file: what was answered stays in the note.

const EVERY_MONTHS = 3;

export type SeasonReview = {
  /** open: a round is begun and not finished. due: time for one. resting: nothing to do until `next`. */
  state: "open" | "due" | "resting";
  /** When the open round began. */
  began: IsoDate | null;
  /** The last finished round. */
  last: IsoDate | null;
  /** When the next one comes round, counted from the last finished. */
  next: IsoDate | null;
  everyMonths: number;
};

/** The same day n months on, or that month's last day when it is shorter. */
export function addMonths(date: IsoDate, n: number): IsoDate {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** Where the review stands today, or null when there is no note. */
export function seasonReview(note: Note | null, today: IsoDate): SeasonReview | null {
  if (!note) return null;
  const every = Number(note.frontmatter.every_months);
  const everyMonths = Number.isInteger(every) && every > 0 ? every : EVERY_MONTHS;
  const rounds = [...sectionText(note, /^rounds/i).matchAll(/^### (\d{4}-\d{2}-\d{2})(.*)$/gm)]
    .map((m) => ({ date: dateOf(m[1])!, open: /·\s*open\s*$/i.test(m[2]!) }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const began = rounds.find((r) => r.open)?.date ?? null;
  const last = rounds.find((r) => !r.open)?.date ?? null;
  const next = last && addMonths(last, everyMonths);
  return { state: began ? "open" : next && next > today ? "resting" : "due", began, last, next, everyMonths };
}
