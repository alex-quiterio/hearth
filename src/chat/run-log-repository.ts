import { dirname } from "node:path";
import { appendFile, mkdir } from "node:fs/promises";
import { config } from "../config";
import type { RunLine } from "./run-log";

// The run log lives beside sessions.json, outside the repo and the vault: one JSON line per turn.
// Appends are chained so two turns ending at once never interleave a line.

let chain: Promise<unknown> = Promise.resolve();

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
