import { daysBetween, firstDate, isoWeek, type IsoDate } from "../shared/dates";
import { sameName } from "../shared/names";

// The Tending log: kin:tend's weekly blocks, `## YYYY-Www · YYYY-MM-DD`, each with a few entries
//   - **Carrying · [[Rui Teste]]** (🌳). Gesture: Sunday lunch. Outcome: went, 2026-10-07.
// and "Tended" lines Hearth adds when someone is marked tended between runs, and "Held" lines when
// someone held Alex: the other direction of care, said by Alex in the chat.

export type TendingEntry = { kind: string; name: string; line: number; text: string; gesture: string; outcome: string };
export type TendingBlock = { heading: string; date: IsoDate; start: number; end: number; intro: string; entries: TendingEntry[] };

const ENTRY = /^- \*\*([^·*]+?) · (?:\[\[)?([^\]*]+?)(?:\]\])?\*\*(.*)$/;

export function parseTending(text: string): TendingBlock[] {
  const lines = text.split("\n");
  const blocks: TendingBlock[] = [];
  let cur: TendingBlock | null = null;
  lines.forEach((l, i) => {
    const h = l.match(/^## (.+)$/);
    if (h) {
      if (cur) cur.end = i;
      const date = h[1]!.match(/(\d{4}-\d{2}-\d{2})/);
      cur = date ? { heading: h[1]!.trim(), date: date[1]!, start: i, end: lines.length, intro: "", entries: [] } : null;
      if (cur) blocks.push(cur);
      return;
    }
    if (!cur) return;
    const e = l.match(ENTRY);
    if (e) {
      const rest = e[3]!;
      cur.entries.push({
        kind: e[1]!.trim(),
        name: e[2]!.trim().normalize("NFC"),
        line: i,
        text: l.slice(2),
        gesture: rest.match(/Gesture:\s*(.*?)(?:\s*Outcome:|$)/)?.[1]?.trim() ?? "",
        outcome: rest.match(/Outcome:\s*(.*)$/)?.[1]?.trim() ?? (e[1]!.trim() === "Tended" ? "tended" : e[1]!.trim() === "Held" ? "held" : ""),
      });
    } else if (!cur.entries.length && l.trim()) cur.intro += l + "\n";
  });
  return blocks;
}

/** "Tended" and "Held" lines are Hearth's own; any other entry is one of kin:tend's planned gestures. */
export const isPlanned = (e: TendingEntry) => e.kind !== "Tended" && e.kind !== "Held";

/** Someone holding Alex: a Held line. Contact too, so it waters the plant, but care that came to Alex. */
export const isHeld = (e: TendingEntry) => e.kind === "Held";

/** This week's block: the latest dated within the last 6 days. kin:tend puts new blocks on top, so go by date, not position. */
export const currentBlock = (blocks: TendingBlock[], today: IsoDate) =>
  blocks
    .filter((b) => daysBetween(b.date, today) >= 0 && daysBetween(b.date, today) <= 6)
    .reduce<TendingBlock | null>((best, b) => (!best || b.date > best.date ? b : best), null);

/** When an entry counts as water: its outcome's own date if it has one, else its block's. Null while it has no outcome. */
export function tendedOn(e: TendingEntry, b: TendingBlock): IsoDate | null {
  if (!e.outcome) return null;
  return firstDate(e.outcome) ?? (e.kind === "Tended" || e.kind === "Held" ? firstDate(e.text) : null) ?? b.date;
}

/** One line of the log as it reads on screen: when, what kind, who, and what happened, without the markdown scaffolding. */
export type LogLine = { date: IsoDate; kind: string; name: string; note: string; gesture: string; outcome: string; fromHearth: boolean };
export type LogWeek = { heading: string; date: IsoDate; intro: string; lines: LogLine[] };

/** The whole log as a log: weeks newest first (kin:tend writes them in any order), each week's lines newest first. */
export function asLog(blocks: TendingBlock[]): LogWeek[] {
  return [...blocks]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((b) => ({
      heading: b.heading,
      date: b.date,
      intro: b.intro.trim(),
      lines: b.entries
        .map((e, i) => {
          const rest = e.text.replace(/^\*\*[^*]+\*\*\s*/, "");
          const fromHearth = (e.kind === "Tended" || e.kind === "Held") && /from Hearth\./.test(rest);
          const note = rest
            .replace(/Gesture:.*$/, "")
            .replace(/Outcome:.*$/, "")
            .replace(fromHearth ? /^\d{4}-\d{2}-\d{2},?\s*from Hearth\.\s*/ : /^$/, "")
            .trim();
          return { i, line: { date: tendedOn(e, b) ?? b.date, kind: e.kind, name: e.name, note, gesture: e.gesture, outcome: e.kind === "Tended" || e.kind === "Held" ? "" : e.outcome, fromHearth } };
        })
        .sort((x, y) => (x.line.date < y.line.date ? 1 : x.line.date > y.line.date ? -1 : y.i - x.i))
        .map((x) => x.line),
    }));
}

export const emptyLog = (today: IsoDate) =>
  `---\ntags: [kin]\ntype:\n  - tending-log\nupdated: ${today}\n---\n# Tending log\n\nThree people a week, one gesture each. Next week's run fills in the outcome. See [[Kin map]].\n`;

/**
 * The log with someone marked tended today: their empty Outcome in this week's block filled,
 * or else a "Tended" line added (in this week's block, or a small new one). A filled outcome is never overwritten.
 */
export function recordTended(text: string, who: { name: string; linked: boolean }, note: string, today: IsoDate): string {
  const clean = note.replace(/\s+/g, " ").trim().slice(0, 200);
  const outcome = `tended ${today}${clean ? `, ${clean}` : ""}.`;
  const lines = text.split("\n");
  const week = currentBlock(parseTending(text), today);
  const entry = week?.entries.find((e) => sameName(e.name) === sameName(who.name) && isPlanned(e));

  if (entry && !entry.outcome) {
    lines[entry.line] = lines[entry.line]!.replace(/Outcome:\s*$/, `Outcome: ${outcome}`);
    if (lines[entry.line]!.endsWith(entry.text)) lines[entry.line] += ` Outcome: ${outcome}`;
  } else {
    const name = who.linked ? `[[${who.name}]]` : who.name;
    addLine(lines, week, `- **Tended · ${name}** ${today}, from Hearth.${clean ? ` ${clean}` : ""}`, today);
  }
  return finish(lines, today);
}

/** The log with a "Held" line added: someone held Alex today, in Alex's own few words. Never touches another line. */
export function recordHeld(text: string, who: { name: string; linked: boolean }, note: string, today: IsoDate): string {
  const clean = note.replace(/\s+/g, " ").trim().slice(0, 200);
  const lines = text.split("\n");
  const name = who.linked ? `[[${who.name}]]` : who.name;
  addLine(lines, currentBlock(parseTending(text), today), `- **Held · ${name}** ${today}, from Hearth.${clean ? ` ${clean}` : ""}`, today);
  return finish(lines, today);
}

/** One of Hearth's own lines, at the end of this week's block, or in a small new block when there is none. */
function addLine(lines: string[], week: TendingBlock | null, line: string, today: IsoDate) {
  if (week) {
    let at = week.end;
    while (at > week.start && !lines[at - 1]!.trim()) at--;
    lines.splice(at, 0, line);
  } else {
    while (lines.length && !lines.at(-1)!.trim()) lines.pop();
    lines.push("", `## ${isoWeek(today)} · ${today}`, "", "Tended from Hearth, between tending runs.", "", line);
  }
}

const finish = (lines: string[], today: IsoDate) => {
  const out = lines.join("\n").replace(/^updated: .*$/m, `updated: ${today}`);
  return out.endsWith("\n") ? out : out + "\n";
};

/** Every time someone held Alex, newest first: who, when, and Alex's few words. */
export function heldMoments(blocks: TendingBlock[]): { name: string; date: IsoDate; note: string }[] {
  return asLog(blocks)
    .flatMap((w) => w.lines.filter((l) => l.kind === "Held").map((l) => ({ name: l.name, date: l.date, note: l.note })))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
