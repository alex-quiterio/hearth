import { dirname, relative } from "node:path";
import { mkdir } from "node:fs/promises";
import { config } from "../config";
import { today as todayIs } from "../shared/dates";
import { sessions } from "./history";
import { lately, recordTouch, type SessionRecords } from "./session-record";

// The session record lives beside auth.json, outside the repo and the vault. Writes are chained so two
// hooks finishing at once never lose a line.

let chain: Promise<unknown> = Promise.resolve();

async function load(file: string): Promise<SessionRecords> {
  try {
    const raw = await Bun.file(file).json();
    return raw && typeof raw === "object" ? (raw as SessionRecords) : {};
  } catch {
    return {};
  }
}

/** Note that a chat wrote this vault file. Never throws: the record is a help, not a gate. */
export function noteTouched(sessionId: string, vaultRoot: string, absPath: string, file = config.sessionsFile) {
  const rel = relative(vaultRoot, absPath);
  chain = chain
    .then(async () => {
      const next = recordTouch(await load(file), sessionId, rel, todayIs());
      await mkdir(dirname(file), { recursive: true });
      await Bun.write(file, JSON.stringify(next));
    })
    .catch(() => {});
  return chain;
}

/** The "lately" lines for this turn's briefing: the last chats before this one and what each wrote. */
export async function latelyFor(current?: string, file = config.sessionsFile): Promise<string> {
  try {
    const [past, records] = await Promise.all([sessions(), load(file)]);
    return lately(past, records, current);
  } catch {
    return "";
  }
}
