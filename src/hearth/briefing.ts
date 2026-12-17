import type { IsoDate } from "../shared/dates";
import { dateOf } from "../shared/dates";
import type { HearthConfig } from "./hearth-config";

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
};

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
export function briefing({ home, principles, hearth, today }: BriefingSources): string {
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

  return parts.length ? `# Before Alex speaks\n\n${parts.join("\n\n")}` : "";
}
