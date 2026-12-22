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
  hearth: Pick<HearthConfig, "exists" | "pinned" | "watch" | "now"> & Partial<Pick<HearthConfig, "promises">>;
  today: IsoDate;
  /** The latest crossing's agreed step, from crossingStep. */
  crossing?: CrossingStep | null;
  /** The last chats and what each wrote, from Hearth's session record. */
  lately?: string;
  /** Today's first few people, from Hearth's own ranking (garden/today.ts todayLines). */
  reach?: string;
  /** The recent dreams' open proposals, from dreamLines. */
  dreamed?: string;
  /** This morning's prep page, from morningBriefing. */
  morning?: string;
  /** Who holds Alex, as Hearth reads it now (kin/holders.ts holderLines). */
  held?: string;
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

/** How far off a due date is, in words: "due today", "due in 3 days (27 Dec)", "2 days late (27 Dec)". */
export function dueWords(due: IsoDate, today: IsoDate): string {
  const n = Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
  const on = new Date(`${due}T12:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  if (n === 0) return "due today";
  if (n > 0) return `due ${n === 1 ? "tomorrow" : `in ${n} days`} (${on})`;
  return `${-n === 1 ? "a day" : `${-n} days`} late (${on})`;
}

/** Every open promise, soonest due first, late ones marked. Closed ones are gone from the list, so all of these are open. */
export function promiseLines(promises: { what?: unknown; to?: unknown; due?: unknown; why?: unknown }[], today: IsoDate): string[] {
  return promises
    .filter((p) => typeof p?.what === "string" && p.what.trim())
    .map((p) => ({ p, due: dateOf(p.due) }))
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))
    .map(({ p, due }) => {
      const to = typeof p.to === "string" && p.to.trim() ? ` (to ${p.to.trim()})` : "";
      const why = typeof p.why === "string" && p.why.trim() ? `: ${p.why.trim()}` : "";
      return `- ${(p.what as string).trim()}${to}, ${due ? dueWords(due, today) : "no date yet"}${why}`;
    });
}

/** The briefing as markdown, or "" when the vault has none of it. */
export function briefing({ home, principles, hearth, today, crossing, lately, reach, held, dreamed, morning }: BriefingSources): string {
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

  const promises = hearth.exists ? promiseLines(hearth.promises ?? [], today) : [];
  if (promises.length)
    parts.push(
      `## Promises still open (Hearth's promises list)\n\nAgreements Alex made, soonest due first. Each closes only when kept or let go out loud with whoever it was made to; a late one is brought up gently, never dropped quietly.\n\n${promises.join("\n")}`,
    );

  if (reach?.trim())
    parts.push(
      `## Today, by Hearth's own ranking (the page's Today list)\n\nWho is most worth reaching today and why, from replies waiting, birthdays, this week's tending, drafts, watch dates and silences. Alex may have set some aside on the page. Offer one, never the list, and only when it fits.\n\n${reach.trim()}`,
    );
  if (held?.trim())
    parts.push(
      `## Who holds Alex (Hearth's own reading, recomputed every message)\n\nThe other direction of care: who held Alex lately, by Alex's word, and who reached for them first. It moves as things happen, so it is never a fixed list. Use it when something is heavy or when Alex asks who to reach; never recite it, and never tell anyone they are on it.\n\n${held.trim()}`,
    );
  if (crossing)
    parts.push(`## The crossing's step (from [[${crossing.note}]]${crossing.check ? `, checked ${crossing.check}` : ""})\n\n${crossing.step}`);
  if (lately?.trim())
    parts.push(`## Lately in this chat (Hearth's own record: the last conversations, the notes each wrote and what each left open)\n\n${lately.trim()}`);

  if (morning?.trim())
    parts.push(
      `## This morning's page (Hearth's prep before the day, drafts only)\n\nWho Hearth suggested today and a first line for each, in Alex's voice. Hearth sent none of it. If Alex brings one of them up, start from this, unless it says Alex already wrote to them today: then read the thread first; never send a line without Alex's yes on the card.\n\n${morning.trim()}`,
    );
  if (dreamed?.trim())
    parts.push(
      `## Proposals from Hearth's night (nothing here is done)\n\nOvernight Hearth read the day's chats and proposed these, each with its evidence. Bring one up only when it fits what Alex is doing, one at a time, never as a list. Apply one only after Alex says yes, with the tool it needs; a principle is Alex's own to write in their principles note, so offer the words. Once Alex takes or declines one, tick it with hearth_dream_settle.\n\n${dreamed.trim()}`,
    );
  return parts.length ? `# Before Alex speaks\n\n${parts.join("\n\n")}` : "";
}
