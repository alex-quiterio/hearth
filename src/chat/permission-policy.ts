import { resolve, sep } from "node:path";
import { touchesDiary } from "./guards";

// What Claude may do without the Allow/Deny card. Pure policy: no state, no IO.
// Reads, skills, plain `obsidian` CLI calls, look-only shell commands and vault note writes run without asking.
// Any other shell command asks unless Auto-allow is all the way on: a script can build a path the diary guard cannot see.
// Any Beeper call that changes anything asks, every time, unless Auto-allow is all the way on and it's a send.
// Anything that names the diary asks, every time, whatever Auto-allow says.

/** The page's Auto-allow: off, "most" (everything but Beeper changes), or "all" (Beeper sends too). */
export type AutoAllow = "off" | "most" | "all";
const RANK: Record<AutoAllow, number> = { off: 0, most: 1, all: 2 };

/** What a page sends for Auto-allow; true is what a page from before the "most" mode sends for on. */
export const autoAllowOf = (raw: unknown): AutoAllow => (raw === true || raw === "all" ? "all" : raw === "most" ? "most" : "off");

const READ_ONLY = new Set(["Read", "Glob", "Grep", "Skill", "ToolSearch", "WebSearch", "WebFetch", "TodoWrite", "Agent", "Task"]);
const BEEPER = "mcp__beeper__";
// Hearth.s own tools: they check every change before writing it, like a vault note write, so they run unasked.
const HEARTH = "mcp__hearth__";
const BEEPER_WRITE = /send|edit|delete|archive|mark|react|set_|create|update|remind|pin|mute/i;

/** The least Auto-allow that lets a tool run without the card: "most" for anything off Beeper, "all" for a
 *  Beeper send or a shell command that is not look-only, null for other Beeper changes, which always ask. */
export function opensAt(tool: string): Exclude<AutoAllow, "off"> | null {
  // Code in a shell command can assemble any path at run time, so no pattern can tell what it reaches.
  if (tool === "Bash") return "all";
  const name = tool.startsWith(BEEPER) ? tool.slice(BEEPER.length) : "";
  if (!name || !BEEPER_WRITE.test(name)) return "most";
  return /^send/i.test(name) ? "all" : null;
}

export const covers = (mode: AutoAllow, opens: AutoAllow | null) => !!opens && mode !== "off" && RANK[mode] >= RANK[opens];

// Shell commands that only look. Read is already free for any path, so these add no reach.
const LOOK = new Set(["cat", "head", "tail", "grep", "rg", "ls", "find", "wc", "date", "echo", "sort", "cut", "stat", "file", "pwd"]);

/** A command split on ; && || | and newlines outside quotes, or null if it substitutes ($, `) or redirects. */
export function shellParts(cmd: string): string[] | null {
  const plain = cmd.replace(/\s\d?>\s*(&1|\/dev\/null)/g, " ");
  const parts: string[] = [];
  let cur = "", q = "";
  for (let i = 0; i < plain.length; i++) {
    const c = plain[i]!;
    if (q) {
      if (c === q) q = "";
      else if (q === '"' && (c === "$" || c === "`")) return null;
      else if (q === '"' && c === "\\") { cur += c + (plain[++i] ?? ""); continue; }
      cur += c;
    } else if (c === "'" || c === '"') { q = c; cur += c; }
    else if (c === "$" || c === "`" || c === ">" || c === "<" || c === "(") return null;
    else if (c === ";" || c === "|" || c === "&" || c === "\n") { if (cur.trim()) parts.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  if (q) return null;
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

/** A glob the shell expands outside the vault: ~/D*, /Users/*, ../Doc?ments. Inside the vault, or relative and going nowhere up, it stays. */
function globEscapes(part: string, vault?: string): boolean {
  const root = vault ? resolve(vault) + sep : null;
  return part.split(/\s+/).some((w) => {
    const word = w.replace(/^['"]|['"]$/g, "");
    if (!/[*?[{]/.test(word)) return false;
    if (word.startsWith("~") || word.split("/").includes("..")) return true;
    return word.startsWith("/") && !(root && resolve(word.replace(/[*?[{].*$/, "")).concat(sep).startsWith(root) && !word.includes("/."));
  });
}

/** obsidian CLI subcommands that read or write notes and run no code: these may run unasked. */
const OBSIDIAN_SAFE = new Set(
  ("read create append prepend file files folder folders search search:context tags tag properties property:read property:set " +
    "property:remove links backlinks outline daily daily:read daily:append daily:prepend daily:path vault vaults version wordcount " +
    "tasks task aliases orphans deadends unresolved bookmarks bookmark recents history:list history:read diff random:read " +
    "templates template:read bases base:query base:views help").split(" "),
);
/** obsidian CLI subcommands that run code in the app, outside any sandbox: these always ask. */
const OBSIDIAN_CODE = /^(eval|devtools|dev:.*|command|plugin:.*|plugins:restrict|theme:install|template:insert)$/;

/** The obsidian subcommand of one shell part (the first word after obsidian that is not a key=value option), or null when the part is not obsidian. */
export function obsidianSubcommand(part: string): string | null {
  const words = part.trim().split(/\s+/);
  if (words[0] !== "obsidian") return null;
  return words.slice(1).find((w) => !w.includes("=")) ?? "";
}

/** A shell command that asks the Obsidian app to run code: obsidian eval, a dev tool, a plugin, an arbitrary command. */
export function runsObsidianCode(command: string): boolean {
  const parts = shellParts(command) ?? command.split(/[;&|\n]+/);
  return parts.some((p) => {
    const sub = obsidianSubcommand(p);
    return sub !== null && OBSIDIAN_CODE.test(sub);
  });
}

function partAllowed(part: string, vault?: string): boolean {
  const word = part.split(/\s+/)[0] ?? "";
  if (globEscapes(part, vault)) return false;
  if (word === "obsidian") return OBSIDIAN_SAFE.has(obsidianSubcommand(part) ?? "");
  if (word === "find") return !/\s-(exec|execdir|ok|okdir|delete|fprint|fprintf|fls)\b/.test(part);
  if (word === "sort") return !/\s(-o|--output)\b/.test(part);
  if (word === "rg") return !/\s--pre\b/.test(part);
  return LOOK.has(word);
}

/** Pre-approve what the skills do all day: read, look around, and write notes in the vault
 *  (through the Obsidian CLI or straight to the file). Ask for the rest. */
export function autoAllowed(tool: string, input: Record<string, unknown>, vault?: string): boolean {
  if (READ_ONLY.has(tool) || tool.startsWith(HEARTH)) return true;
  if (tool === "Bash") {
    const parts = shellParts(String(input.command ?? ""));
    return !!parts?.length && parts.every((p) => partAllowed(p, vault));
  }
  if ((tool === "Edit" || tool === "Write") && vault && typeof input.file_path === "string") {
    const root = resolve(vault), path = resolve(input.file_path);
    return path.startsWith(root + sep) && !path.slice(root.length).split(sep).some((s) => s.startsWith("."));
  }
  if (tool.startsWith(BEEPER)) return !BEEPER_WRITE.test(tool.slice(BEEPER.length));
  return false;
}

const asksAppForCode = (tool: string, input: unknown) =>
  tool === "Bash" && !!input && typeof input === "object" && runsObsidianCode(String((input as Record<string, unknown>).command ?? ""));

/** A shell command asking to run outside the OS sandbox, where the diary folder is readable. */
export const leavesSandbox = (tool: string, input: unknown) =>
  tool === "Bash" && !!input && typeof input === "object" && (input as Record<string, unknown>).dangerouslyDisableSandbox === true;

/** The least Auto-allow for this exact call. One that names the diary, or leaves the sandbox, opens at none, so the page
 *  never clicks Allow for it. With the sandbox on, a shell command that stays inside opens at "most": the OS keeps it out of the diary. */
export const opensAtFor = (tool: string, input: unknown, sandboxed = false): Exclude<AutoAllow, "off"> | null => {
  if (touchesDiary(input, tool) || asksAppForCode(tool, input)) return null;
  if (sandboxed && tool === "Bash") return leavesSandbox(tool, input) ? null : "most";
  return opensAt(tool);
};

/** The whole decision: run now, or show the card. sandboxed: Hearth runs Bash in the OS sandbox (HEARTH_SANDBOX=on). */
export const runsWithoutCard = (tool: string, input: Record<string, unknown>, mode: AutoAllow, vault: string, sandboxed = false) => {
  if (touchesDiary(input, tool)) return false;
  // The Obsidian app runs outside every wall: code sent to it (obsidian eval, plugins) is Alex's call, every time.
  if (asksAppForCode(tool, input)) return false;
  // Leaving the sandbox is the one way a command reaches the diary folder: Alex decides, every time.
  if (sandboxed && leavesSandbox(tool, input)) return false;
  return covers(mode, opensAtFor(tool, input, sandboxed)) || autoAllowed(tool, input, vault);
};
