import type { IsoDate } from "../shared/dates";
import { dateOf } from "../shared/dates";
import type { HearthConfig } from "./hearth-config";
import { sectionText, type Note } from "../shared/note";

// What the chat pane knows before Alex says a word: the vault's own instructions, their
// principles, and what Hearth says is alive today. Rebuilt every turn, so an edit in Obsidian
// reaches the very next message.

export type BriefingSources = {
  /** The vault's CLAUDE.md, as written. */
  home: string | null;
  /** The principles note's body, without frontmatter. */
  principles: string | null;
  hearth: Pick<HearthConfig, "exists" | "pinned" | "watch" | "now">;
  today: IsoDate;
  /** The latest crossing's agreed step, from crossingStep. */
  crossing?: CrossingStep | null;
  /** The last chats and what each wrote, from Hearth's session record. */
  lately?: string;
  /** Today's first few people, from Hearth's own ranking (garden/today.ts todayLines). */
  reach?: string;
};

export type CrossingStep = { note: string; step: string; check: IsoDate | null };

/** The step a crossing note agreed for the next 30 days, and when it is checked; null when the note has none. */
export function crossingStep(name: string, note: Note | null): CrossingStep | null {
  const step = sectionText(note, /^step for/i).trim();
  if (!step) return null;
  return { note: name, step: step.length > 700 ? `${step.slice(0, 699).trimEnd()}…` : step, check: dateOf(note?.frontmatter.check) };
}

const line = (head: string, why?: unknown, until?: unknown) => {
  const by = dateOf(until);
  return `- ${head}${typeof why === "string" && why.trim() ? `: ${why.trim()}` : ""}${by ? ` (until ${by})` : ""}`;
};

/** Still open today: no end date, or an end date not yet past. */
const open = (until: unknown, today: IsoDate) => {
  const by = dateOf(until);
  return !by || by >= today;
};

/** The briefing as markdown, or "" when the vault has none of it. */
export function briefing({ home, principles, hearth, today, crossing, lately, reach }: BriefingSources): string {
  const parts: string[] = [];
  if (home?.trim()) parts.push(`## The vault's own instructions (its CLAUDE.md)\n\n${home.trim()}`);
  if (principles?.trim()) parts.push(`## Alex's principles\n\n${principles.trim()}`);

  if (hearth.exists) {
    const named = (e: { name?: unknown }) => typeof e?.name === "string" && e.name.trim();
    const pinned = hearth.pinned.filter(named).map((p) => line(p.name, p.why));
    const watch = hearth.watch.filter((w) => named(w) && open(w.until, today)).map((w) => line(w.name, w.why, w.until));
    const now = hearth.now.filter((n) => typeof n?.what === "string" && open(n.until, today)).map((n) => line(n.what, n.why, n.until));
    const alive = [
      pinned.length && `Pinned, held close:\n${pinned.join("\n")}`,
      watch.length && `Watched, someone with a ball in play:\n${watch.join("\n")}`,
      now.length && `Now, on the inner side:\n${now.join("\n")}`,
    ].filter(Boolean);
    if (alive.length)
      parts.push(
        `## What Hearth says is alive today (${today})\n\nFrom the frontmatter of the Hearth note. It may be a few days behind; what Alex says now wins.\n\n${alive.join("\n\n")}`,
      );
  }

  if (reach?.trim())
    parts.push(
      `## Today, by Hearth's own ranking (the page's Today list)\n\nWho is most worth reaching today and why, from replies waiting, birthdays, this week's tending, drafts, watch dates and silences. Alex may have set some aside on the page. Offer one, never the list, and only when it fits.\n\n${reach.trim()}`,
    );
  if (crossing)
    parts.push(`## The crossing's step (from [[${crossing.note}]]${crossing.check ? `, checked ${crossing.check}` : ""})\n\n${crossing.step}`);
  if (lately?.trim())
    parts.push(`## Lately in this chat (Hearth's own record: the last conversations, the notes each wrote and what each left open)\n\n${lately.trim()}`);

  return parts.length ? `# Before Alex speaks\n\n${parts.join("\n\n")}` : "";
}
