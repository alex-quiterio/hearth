import { firstDate, type IsoDate } from "../shared/dates";
import { headedSections, sectionText, type Note } from "../shared/note";

// thinking:emergent-practice keeps a log (`## Practices` held, `## Log` newest first) and a spellbook
// (one `## ` per spell). thinking:emergent leaves experiments in Rough Notes, each with a listen date.

/** The practices held, as markdown. The woes check-in is left out: the Woes row already shows it, veiled. */
export const practicesHeld = (log: Note | null) =>
  sectionText(log, /^practices/i)
    .split(/\n(?=- )/)
    .filter((item) => !/^- \**woes\b/i.test(item.trim()))
    .join("\n")
    .trim();

/** Log entries, newest first: either `### ` blocks or top-level list items. */
export function practiceEntries(log: Note | null): string[] {
  const text = sectionText(log, /^log/i);
  return /^### /m.test(text)
    ? text.split(/^(?=### )/m).filter((b) => b.trim().startsWith("###"))
    : text.split(/\n(?=- )/).filter((b) => b.trim().startsWith("- "));
}

/** The day each entry was practised (its first date), once each. */
export const practiceDays = (entries: string[]) => [...new Set(entries.map(firstDate).filter((d): d is IsoDate => !!d))];

/** `- YYYY-MM-DD · what` lines in the log. */
export function datedPractices(log: Note | null): { date: IsoDate; title: string }[] {
  const out: { date: IsoDate; title: string }[] = [];
  for (const line of sectionText(log, /^log/i).split("\n")) {
    const m = line.match(/^- (\d{4}-\d{2}-\d{2})\s*·?\s*(.+)$/);
    if (m) out.push({ date: m[1]!, title: m[2]!.trim() });
  }
  return out;
}

export type Spell = { name: string; text: string; date: IsoDate | null };

export const spellbook = (spells: Note | null): Spell[] =>
  headedSections(spells).map((s) => ({ name: s.heading, text: s.text, date: firstDate(s.text) }));

/**
 * A spell laid out for reading: where it came from (the `Kept …`/`Written …` line), what it is for
 * (the `For:` line), the verse as stanzas of lines, and any ritual kept under `### ` after it.
 */
export type SpellPage = { name: string; origin: string; for: string; verse: string[][]; ritual: string; date: IsoDate | null };

export function spellPage(s: Spell): SpellPage {
  const [head = "", ...rest] = s.text.split(/^(?=### )/m);
  let origin = "";
  let purpose = "";
  const stanzas: string[][] = [[]];
  for (const raw of head.split("\n")) {
    const line = raw.trim();
    if (!origin && /^(kept|written)\b/i.test(line)) origin = line;
    else if (!purpose && /^for:/i.test(line)) purpose = line.replace(/^for:\s*/i, "");
    else if (!line) stanzas.at(-1)!.length && stanzas.push([]);
    else stanzas.at(-1)!.push(line);
  }
  return { name: s.name, origin, for: purpose, verse: stanzas.filter((st) => st.length), ritual: rest.join("").trim(), date: s.date };
}

/** The spell for a day: the same one all day, a different one the next. */
export const spellOfDay = (count: number, today: IsoDate) =>
  count ? Math.floor(Date.parse(today) / 86_400_000) % count : -1;

export type Experiment ={ name: string; listenOn: IsoDate | null; mtime: number };

export const EXPERIMENT_FILE = /^Emergent .+\.md$/;

export const listenOn = (text: string): IsoDate | null => text.match(/Listen[^\n]*?\b(\d{4}-\d{2}-\d{2})\b/i)?.[1] ?? null;

/** Soonest listen date first; undated last, newest first. */
export const byListenDate = (xs: Experiment[]) =>
  [...xs].sort((a, b) => (a.listenOn ?? "9999").localeCompare(b.listenOn ?? "9999") || b.mtime - a.mtime);
