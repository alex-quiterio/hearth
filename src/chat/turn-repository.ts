import { appendFile, mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { config } from "../config";

// Each turn's events as they stream, one small JSON-lines file per run, outside the repo and the vault.
// A page that reloads reads them back; after a server restart they are what had arrived. Dropped once seen.

export type TurnStore = {
  add(runId: string, event: object): Promise<void>;
  read(runId: string): Promise<object[] | null>;
  drop(runId: string): Promise<void>;
};

/** Run ids come from the page: letters, digits and dashes only, so one can never name a path. */
export const validRunId = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9-]{1,64}$/.test(id);

export function fileTurnStore(dir = config.turnsDir): TurnStore {
  // Writes for one run go out in order: each waits for the one before it.
  const chains = new Map<string, Promise<void>>();
  const file = (id: string) => {
    if (!validRunId(id)) throw new Error(`bad run id: ${id}`);
    return join(dir, `${id}.jsonl`);
  };
  return {
    add(runId, event) {
      const next = (chains.get(runId) ?? mkdir(dir, { recursive: true }).then(() => {}))
        .then(() => appendFile(file(runId), JSON.stringify(event) + "\n"))
        .catch(() => {});
      chains.set(runId, next);
      return next;
    },
    async read(runId) {
      if (!validRunId(runId)) return null;
      await chains.get(runId);
      const raw = await readFile(file(runId), "utf8").catch(() => null);
      if (raw === null) return null;
      const out: object[] = [];
      for (const line of raw.split("\n")) {
        if (!line.trim()) continue;
        try {
          out.push(JSON.parse(line));
        } catch {
          // A line cut off by a crash mid-write: everything before it still stands.
        }
      }
      return out;
    },
    async drop(runId) {
      if (!validRunId(runId)) return;
      await chains.get(runId);
      chains.delete(runId);
      await rm(file(runId), { force: true });
    },
  };
}

/** Removes turn files nobody came back for. */
export async function sweepTurns(dir = config.turnsDir, maxAgeMs = 2 * 86400_000, now = Date.now()) {
  const names = await readdir(dir).catch(() => [] as string[]);
  for (const n of names) {
    if (!n.endsWith(".jsonl")) continue;
    const p = join(dir, n);
    const s = await stat(p).catch(() => null);
    if (s && now - s.mtimeMs > maxAgeMs) await rm(p, { force: true });
  }
}
