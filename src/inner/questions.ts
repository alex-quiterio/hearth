import { sections, type Note } from "../shared/note";
import type { IsoDate } from "../shared/dates";

// The open questions in Own psychology: the list items under the sections where the work
// leaves what it has not answered. The Inner screen carries one a day, so none of them is
// written down and then never met again.

export const QUESTION_SECTIONS = [/^open questions/i, /^what is still open/i, /^questions? raised/i];

/** text is markdown; from is the section's heading, without its date or aside. */
export type OpenQuestion = { text: string; from: string };

const ITEM = /^(?:[-*]|\d+\.)\s+/;

/** Every open question, in the order the note keeps them. A list item runs until the next one, a heading or a blank line. */
export function openQuestions(note: Note | null): OpenQuestion[] {
  if (!note) return [];
  const out: OpenQuestion[] = [];
  for (const s of sections(note.body)) {
    if (!QUESTION_SECTIONS.some((q) => q.test(s.heading))) continue;
    const from = s.heading.replace(/\s*[·(:—].*$/, "").trim();
    let item: string[] | null = null;
    const close = () => {
      if (item) out.push({ text: item.join("\n").trim(), from });
      item = null;
    };
    for (const line of s.text.split("\n")) {
      if (ITEM.test(line)) {
        close();
        item = [line.replace(ITEM, "")];
      } else if (!line.trim() || /^#/.test(line)) close();
      else item?.push(line.trim());
    }
    close();
  }
  return out.filter((q) => q.text);
}

/**
 * The question for a day: the same one all day, the next one tomorrow, round and round,
 * so each comes back once every as-many days as there are questions.
 */
export function questionFor(questions: OpenQuestion[], today: IsoDate): (OpenQuestion & { of: number }) | null {
  if (!questions.length) return null;
  const dayNumber = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  return { ...questions[dayNumber % questions.length]!, of: questions.length };
}
