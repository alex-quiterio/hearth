import { dirname } from "node:path";
import { appendFile, mkdir } from "node:fs/promises";
import { config } from "../config";
import { iso, today } from "../shared/dates";
import { lastTotal, spentOn, type RunLine } from "./run-log";

// The run log lives beside sessions.json, outside the repo and the vault: one JSON line per turn.
// Appends are chained so two turns ending at once never interleave a line.

let chain: Promise<unknown> = Promise.resolve();

export async function lines(file = config.runsFile): Promise<RunLine[]> {
  try {
    const text = await Bun.file(file).text();
    return text.split("\n").flatMap((l) => {
      try {
        return l.trim() ? [JSON.parse(l) as RunLine] : [];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

/** The conversation's running total before this turn, or null when it has no line yet. */
export const previousTotal = async (session: string, file = config.runsFile) => lastTotal(await lines(file), session);

/** What today's turns cost so far, in dollars (the SDK's estimate). */
export const spentToday = async (file = config.runsFile) => spentOn(await lines(file), today(), (at) => iso(new Date(at)));

/** Add one turn's line. Never throws: the log is for measuring, not a gate. */
export function appendRun(line: RunLine, file = config.runsFile) {
  chain = chain
    .then(async () => {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, JSON.stringify(line) + "\n");
    })
    .catch(() => {});
  return chain;
}
