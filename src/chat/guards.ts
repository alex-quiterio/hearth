import { resolve, sep } from "node:path";
import { parseNote } from "../shared/note";

// Rules the harness keeps, so they hold even when the model forgets them. Pure: no IO.

/** The diary databases (`~/Documents/obsidian-diary-<year>.db`). Reading them needs Alex's consent every time. */
const DIARY = /obsidian-diary/i;

/** Whether a tool call names the diary anywhere in its input: a path, a glob, a shell or python line. */
export const touchesDiary = (input: unknown): boolean => {
  try {
    return DIARY.test(JSON.stringify(input ?? ""));
  } catch {
    return false;
  }
};

const WRITES = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

/** The vault note a tool just wrote, as an absolute path, or null when it wrote something else. */
export function vaultNoteWritten(tool: string, input: unknown, vault: string): string | null {
  if (!WRITES.has(tool) || !input || typeof input !== "object") return null;
  const file = (input as Record<string, unknown>).file_path;
  if (typeof file !== "string" || !/\.md$/i.test(file)) return null;
  const root = resolve(vault), path = resolve(file);
  return path.startsWith(root + sep) ? path : null;
}

/** What is wrong with a note's frontmatter, in a sentence the model can act on, or null when it is fine. */
export function frontmatterProblem(text: string): string | null {
  if (!/^---\r?\n/.test(text)) return null;
  if (!/^---\r?\n[\s\S]*?\r?\n---(\r?\n|$)/.test(text)) return "its frontmatter opens with --- but never closes with a --- line";
  const error = parseNote(text.replace(/\r\n/g, "\n"), 0).frontmatter._error;
  return typeof error === "string" ? error : null;
}
