import type { IsoDate } from "../shared/dates";

// Hearth's own record of what each chat changed in the vault: which notes, on which day. The harness
// keeps it (a hook on every vault write), not the model, so the next chat knows what moved lately.
// Only note paths and dates, never their content. Pure: records in, records out.

export type SessionRecord = { touched: string[]; last: IsoDate };
export type SessionRecords = Record<string, SessionRecord>;

const KEEP = 60;

/** The records with one note added to one session, the oldest sessions dropped past KEEP. */
export function recordTouch(records: SessionRecords, id: string, rel: string, today: IsoDate): SessionRecords {
  const prev = records[id];
  const touched = prev?.touched.includes(rel) ? prev.touched : [...(prev?.touched ?? []), rel];
  const next = { ...records, [id]: { touched, last: today } };
  const ids = Object.keys(next).sort((a, b) => next[b]!.last.localeCompare(next[a]!.last));
  return Object.fromEntries(ids.slice(0, KEEP).map((k) => [k, next[k]!]));
}

export type PastSession = { id: string; title: string; lastModified: number };

const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const name = (rel: string) => rel.split("/").pop()!.replace(/\.md$/, "");

/** The last few chats before this one, newest first, each with the notes it wrote. Markdown, or "" when there are none. */
export function lately(sessions: PastSession[], records: SessionRecords, current?: string, count = 5): string {
  const lines = sessions
    .filter((s) => s.id !== current)
    .slice(0, count)
    .map((s) => {
      const wrote = records[s.id]?.touched.map(name) ?? [];
      return `- ${day(s.lastModified)} · ${short(s.title.replace(/\s+/g, " ").trim(), 80)}${wrote.length ? ` · wrote: ${wrote.join(", ")}` : ""}`;
    });
  return lines.length ? lines.join("\n") : "";
}
