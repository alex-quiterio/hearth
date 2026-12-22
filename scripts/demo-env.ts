import { mkdirSync } from "node:fs";
import { join } from "node:path";

// Everything a demo Hearth needs to stay off Alex's own: the fixture's folder layout, and every state file and the
// chats' folder (where Claude Code files them) inside one throwaway folder. Used by `bun run demo` and the eval.
export function demoEnv(vault: string, state: string, port: number): Record<string, string> {
  const chats = join(state, "chats");
  mkdirSync(chats, { recursive: true });
  return {
    HEARTH_VAULT: vault,
    HEARTH_PORT: String(port),
    HEARTH_KIN_DIR: "4 - Archive/kin",
    HEARTH_CONVERSATIONS_DIR: "4 - Archive/conversations",
    HEARTH_PRACTICE_DIR: "4 - Archive/practice",
    HEARTH_PROJECTS_DIR: "4 - Archive/projects",
    HEARTH_ROUGH_DIR: "1 - Rough Notes",
    HEARTH_CHAT_DIR: chats,
    HEARTH_AUTH_FILE: join(state, "auth.json"),
    HEARTH_SET_ASIDE_FILE: join(state, "aside.json"),
    HEARTH_SESSIONS_FILE: join(state, "sessions.json"),
    HEARTH_RUNS_FILE: join(state, "runs.jsonl"),
    HEARTH_ALONE_FILE: join(state, "alone.jsonl"),
    HEARTH_TURNS_DIR: join(state, "turns"),
    HEARTH_PRESENCE_FILE: join(state, "presence.json"),
    HEARTH_DREAM_DIR: join(state, "dreams"),
    HEARTH_MORNING_DIR: join(state, "mornings"),
    HEARTH_BEEPER: "off",
    HEARTH_NUDGE: "off",
    HEARTH_DREAM: "off",
    HEARTH_MORNING: "off",
  };
}

/** Delete the chats a demo filed, so its folder leaves nothing behind in Claude Code's projects. */
export async function forgetDemoChats(state: string) {
  const { listSessions, deleteSession } = await import("@anthropic-ai/claude-agent-sdk");
  const dir = join(state, "chats");
  for (const s of await listSessions({ dir, limit: 1000 }).catch(() => [])) await deleteSession(s.sessionId, { dir }).catch(() => {});
  // Claude Code's folder for it, named after the path: removed only when nothing but empty folders is left.
  const { readdir, realpath, rm } = await import("node:fs/promises");
  const { homedir } = await import("node:os");
  const project = join(homedir(), ".claude/projects", (await realpath(dir).catch(() => dir)).replace(/[^a-zA-Z0-9]/g, "-"));
  const entries = await readdir(project, { recursive: true, withFileTypes: true }).catch(() => null);
  if (entries && entries.every((e) => e.isDirectory())) await rm(project, { recursive: true, force: true });
}
