import { dirname, relative } from "node:path";
import { mkdir } from "node:fs/promises";
import { config } from "../config";
import { today as todayIs } from "../shared/dates";
import { sessions } from "./history";
import { lately, recordOpen, recordTouch, type SessionRecords } from "./session-record";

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

function update(file: string, change: (r: SessionRecords) => SessionRecords) {
  chain = chain
    .then(async () => {
      const next = change(await load(file));
      await mkdir(dirname(file), { recursive: true });
      await Bun.write(file, JSON.stringify(next));
    })
    .catch(() => {});
  return chain;
}

/** Note that a chat wrote this vault file. Never throws: the record is a help, not a gate. */
export const noteTouched = (sessionId: string, vaultRoot: string, absPath: string, file = config.sessionsFile) =>
  update(file, (r) => recordTouch(r, sessionId, relative(vaultRoot, absPath), todayIs()));

/** Keep the line a chat leaves for the next one (hearth_left_open), or clear it. */
export const noteOpen = (sessionId: string, open: string, file = config.sessionsFile) =>
  update(file, (r) => recordOpen(r, sessionId, open, todayIs()));

/** The "lately" lines for this turn's briefing: the last chats before this one and what each wrote. */
export async function latelyFor(current?: string, file = config.sessionsFile): Promise<string> {
  try {
    const [past, records] = await Promise.all([sessions(), load(file)]);
    return lately(past, records, current);
  } catch {
    return "";
  }
}
