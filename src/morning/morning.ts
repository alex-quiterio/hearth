import type { IsoDate } from "../shared/dates";
import { sameName } from "../shared/names";

// Hearth's morning: once a day it takes what Hearth already knows (Today's ranking, promises coming due, watches
// ending, drafts waiting, last night's proposals) and the tail of each person's conversation note, and writes a
// short prep note: why each one today, and a first line Alex could send, in their voice. A draft only: the
// morning session has no tools, sends nothing and writes nothing but its note. Pure: inputs in, prompt and note out.

export type MorningPerson = {
  name: string;
  ring: string;
  /** Hearth's reasons, from the Today ranking. */
  why: string[];
  /** The end of their conversation note, if there is one: the latest thread, so the draft continues it. */
  thread: string | null;
};

export type MorningInputs = {
  day: IsoDate;
  people: MorningPerson[];
  /** The briefing's promise lines, late and soonest due first. */
  promises: string[];
  /** Watches ending within a few days: "name · why · until". */
  watch: string[];
  drafts: string[];
  /** Last night's open proposals, as the briefing shows them. */
  proposals: string;
};

/** How much of each conversation note the morning reads, from its end. */
export const THREAD_ROOM = 2500;
export const MORNING_PEOPLE = 3;

/** The end of a note, cut at a line so the first line is whole. */
export function tail(text: string, room = THREAD_ROOM): string {
  const t = text.trim();
  if (t.length <= room) return t;
  const cut = t.slice(-room);
  const nl = cut.indexOf("\n");
  return nl >= 0 && nl < room / 2 ? cut.slice(nl + 1) : cut;
}

/** Nothing worth a morning: no one to reach, nothing due, nothing waiting. */
export const quietMorning = (i: MorningInputs) => !i.people.length && !i.promises.length && !i.watch.length && !i.drafts.length;

export const MORNING_SYSTEM = `You are Hearth's morning. Before Alex's day starts you prepare a short page from what Hearth already knows: who is most worth reaching today and why, promises coming due, watches ending, drafts waiting. You cannot act: you have no tools, you send nothing, and nothing you write goes anywhere until Alex chooses to. Alex uses they/them.

Return only the page's body in markdown, exactly these sections, leaving out any with nothing in it:

## Today
At most ${MORNING_PEOPLE} people, Hearth's order unless a promise due today should come first. For each:
### Name
One line on why today, in plain words, from Hearth's reasons and the thread.
> A first line Alex could send, in their voice: short, warm, specific to the thread, in the language the thread is written in. Never a question Alex already asked and got no answer to. If the thread shows a draft already waiting, say so instead of writing a new one.

## Promises
One line for each promise late or due within two days, and what keeping it would take today.

## Also
At most two lines: a watch ending, a draft waiting, or one of last night's proposals worth a word today.

Rules:
- Use only what is given. Never invent a detail, a date or a feeling.
- Quote the thread at most a few words at a time. Nothing from the diary, ever.
- Keep the whole page under 250 words. A quiet morning is a short page.`;

/** The morning's material, for the session's prompt. */
export function morningPrompt(i: MorningInputs): string {
  const people = i.people.map((p) => `### ${p.name} (${p.ring})\nHearth's reasons: ${p.why.join("; ") || "none given"}\n\n${p.thread ? `The end of their conversation note:\n\n${p.thread}` : "(no conversation note)"}`);
  return [
    `# ${i.day}`,
    `## Today, by Hearth's ranking\n\n${people.join("\n\n") || "(no one)"}`,
    `## Promises still open\n\n${i.promises.join("\n") || "(none)"}`,
    `## Watches ending soon\n\n${i.watch.join("\n") || "(none)"}`,
    `## Drafts waiting\n\n${i.drafts.join("\n") || "(none)"}`,
    `## Last night's proposals\n\n${i.proposals.trim() || "(none)"}`,
    "Write this morning's page now.",
  ].join("\n\n");
}

/** The note Hearth keeps. */
export function morningNote(i: { day: IsoDate; body: string; model: string | null; people: number }): string {
  const body = i.body.trim().replace(/^---\n[\s\S]*?\n---\n?/, "");
  return `---\ntype: [hearth-morning]\nday: ${i.day}\npeople: ${i.people}\nmodel: ${i.model ?? "default"}\n---\n# Hearth morning · ${i.day}\n\n${body}\n\n> Prepared by Hearth before the day from its own ranking and the conversation notes. Drafts only: nothing was sent.\n`;
}

/**
 * The page without the cards of anyone set aside since it was written (`aside` holds names as sameName gives them).
 * The file itself is never edited, so bringing someone back shows their card again.
 */
export function morningWithout(note: string, aside: Set<string>): string {
  if (!aside.size) return note;
  const end = "(?=^### |^## |^> Prepared by Hearth|(?![\\s\\S]))";
  const kept = note.replace(new RegExp(`^### (.+)\\n[\\s\\S]*?${end}`, "gm"), (block, name: string) => (aside.has(sameName(name)) ? "" : block));
  return kept.replace(/^## Today[ \t]*\n\s*(?=^## |^> Prepared by Hearth|(?![\s\S]))/m, "");
}

/**
 * The page with the first line taken out for anyone Alex has already written to that day (`after`, by the page's
 * names), and a word on when, so a chat reads the thread instead of starting from a spent line. The file is never edited.
 */
export function morningSpent(note: string, after: Record<string, { sentAt: number | null }>): string {
  return note.replace(/^### (.+)\n[\s\S]*?(?=^### |^## |^> Prepared by Hearth|(?![\s\S]))/gm, (block, name: string) => {
    const at = after[name.trim()]?.sentAt;
    if (!at) return block;
    const d = new Date(at);
    const hhmm = [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");
    const kept = block.split("\n").filter((l) => !/^>/.test(l)).join("\n").trimEnd();
    return `${kept}\n(Alex already wrote to them today at ${hhmm}, so this morning's first line is spent. Read the thread before drafting.)\n\n`;
  });
}

/** The briefing's view of this morning's page: its body without the frontmatter, title or footer. */
export function morningBriefing(note: string | null): string {
  if (!note) return "";
  return note
    .replace(/^---\n[\s\S]*?\n---\n?/, "")
    .replace(/^# Hearth morning.*\n/m, "")
    .replace(/\n> Prepared by Hearth[\s\S]*$/, "")
    .trim();
}

export type MorningPage = { people: { name: string; why: string; draft: string }[]; promises: string[]; also: string[] };

/** The page as the dashboard shows it: each person's why and first line, then the promise and other lines. */
export function parseMorning(note: string): MorningPage {
  const body = morningBriefing(note);
  const section = (name: string) => body.match(new RegExp(`^## ${name}\\s*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m"))?.[1] ?? "";
  const bullets = (s: string) => s.split("\n").map((l) => l.replace(/^\s*[-*]\s+/, "").trim()).filter(Boolean);
  const people = section("Today")
    .split(/^### /m)
    .slice(1)
    .map((block) => {
      const [head, ...rest] = block.split("\n");
      const draft = rest.filter((l) => /^>\s?/.test(l)).map((l) => l.replace(/^>\s?/, "")).join(" ").trim();
      const why = rest.filter((l) => l.trim() && !/^>/.test(l)).join(" ").trim();
      return { name: head!.trim(), why, draft };
    });
  return { people, promises: bullets(section("Promises")), also: bullets(section("Also")) };
}
