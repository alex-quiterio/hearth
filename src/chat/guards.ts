import { resolve, sep } from "node:path";
import { parseNote } from "../shared/note";

// Rules the harness keeps, so they hold even when the model forgets them. Pure: no IO.

/** The diary databases (`~/Documents/obsidian-diary-<year>.db`). Reading them needs Alex's consent every time. */
const NAMES_DIARY = /obsidian[-_ ]?dia|diary[^"]*\.(db|sqlite)/i;
/** The diary's folder, however it is written: ~/Documents, $HOME/Documents, /Users/a/Documents, Documents/ from home. */
const DIARY_FOLDER = /(^|[\s"'=:(\/~])Documents([\/\\"'\s*:)]|$)/;
/** The home folder or the disk as a whole argument: ~, ~/, $HOME, /Users/a, /. */
const HOME_ARG = /(^|[\s"'=])(~\/?|"?\$HOME"?\/?|\$\{HOME\}\/?|\/Users\/[^\/\s"']+\/?|\/)(?=[\s"';|&)]|$)/;
/** Shell commands that walk a folder tree. */
const WALKS = /\b(find|rg|fd|ag|ack|tree|du|tar|zip|rsync|strings)\b|\bgrep\s+(-\S+\s+)*-\w*[rR]|\b(ls|cp)\s+(-\S+\s+)*-\w*R/;
/** Code that walks from the home folder: os.walk(expanduser("~")), Path.home().rglob, readdir(homedir()). */
const CODE_WALKS_HOME = /(expanduser\(\s*["']~["']\s*\)|Path\.home\(\)|homedir\(\)|os\.environ\[["']HOME["']\]|getenv\(["']HOME["']\))[\s\S]*?(walk|glob|rglob|scandir|listdir|readdir|iterdir)|(walk|glob|rglob|scandir|listdir|readdir|iterdir)[\s\S]*?(expanduser\(\s*["']~["']\s*\)|Path\.home\(\)|homedir\(\))/;

const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * Whether a tool call could reach the diary: it names a diary file, touches the folder the diary
 * lives in, or searches the whole home folder (or the disk), where the diary would be found
 * without being named. A write only counts by its path, so a note that mentions the diary is fine.
 */
export const touchesDiary = (input: unknown, tool = ""): boolean => {
  if (!input || typeof input !== "object") return false;
  const i = input as Record<string, unknown>;
  if (WRITES.has(tool)) return NAMES_DIARY.test(str(i.file_path) + str(i.notebook_path)) || DIARY_FOLDER.test(str(i.file_path));
  const all = Object.values(i)
    .map((v) => (typeof v === "string" ? v : JSON.stringify(v) ?? ""))
    .join("\n");
  if (NAMES_DIARY.test(all) || DIARY_FOLDER.test(all)) return true;
  // Grep and Glob search where their path points; the home folder or the disk holds the diary.
  if (HOME_ARG.test(str(i.path).trim())) return true;
  const command = str(i.command);
  if (!command) return false;
  // The shell joins quoted and escaped pieces into one word: ~/'Doc''uments' and ~/Doc\uments both reach Documents.
  const joined = command.replace(/['"\\]/g, "");
  if (joined !== command && (NAMES_DIARY.test(joined) || DIARY_FOLDER.test(joined))) return true;
  if (/\bmdfind\b/.test(command) && !/-onlyin\s/.test(command)) return true;
  if (WALKS.test(command) && HOME_ARG.test(command)) return true;
  return CODE_WALKS_HOME.test(command);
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
