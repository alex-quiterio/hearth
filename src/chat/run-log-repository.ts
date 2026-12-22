import { dirname } from "node:path";
import { appendFile, mkdir } from "node:fs/promises";
import { config } from "../config";
import { iso, today } from "../shared/dates";
import { lastTotal, spentOn, type RunLine } from "./run-log";
import { usage, type AloneLine } from "./usage";

// The run log lives beside sessions.json, outside the repo and the vault: one JSON line per turn.
// Appends are chained so two turns ending at once never interleave a line.

let chain: Promise<unknown> = Promise.resolve();

async function jsonLines<T>(file: string): Promise<T[]> {
  try {
    const text = await Bun.file(file).text();
    return text.split("\n").flatMap((l) => {
      try {
        return l.trim() ? [JSON.parse(l) as T] : [];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export const lines = (file = config.runsFile) => jsonLines<RunLine>(file);

/** The conversation's running total before this turn, or null when it has no line yet. */
export const previousTotal = async (session: string, file = config.runsFile) => lastTotal(await lines(file), session);

const localDay = (at: string) => iso(new Date(at));

/** What today's turns cost so far, in dollars (the SDK's estimate). */
export const spentToday = async (file = config.runsFile) => spentOn(await lines(file), today(), localDay);

/** The Usage panel's numbers, read from the logs when asked. */
export async function usageNow(session: string | null, files = { runs: config.runsFile, alone: config.aloneFile }) {
  const [runs, alone] = await Promise.all([lines(files.runs), jsonLines<AloneLine>(files.alone)]);
  return usage({ runs, alone, session, today: today(), dayUsd: config.budget.dayUsd, dayOf: localDay });
}

function appendLine(line: object, file: string) {
  chain = chain
    .then(async () => {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, JSON.stringify(line) + "\n");
    })
    .catch(() => {});
  return chain;
}

/** Add one turn's line. Never throws: the log is for measuring, not a gate. */
export const appendRun = (line: RunLine, file = config.runsFile) => appendLine(line, file);

/** Add one line for a run of the night or the morning. Never throws either. */
export const appendAlone = (line: AloneLine, file = config.aloneFile) => appendLine(line, file);
