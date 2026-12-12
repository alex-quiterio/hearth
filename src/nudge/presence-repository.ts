// When the page was last visited and last nudged: two timestamps in a file beside auth.json, outside the repo and the vault.
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { config } from "../config";
import type { Presence } from "./nudge";

const WRITE_EVERY = 60_000;

export function presenceStore(file = config.nudge.presenceFile) {
  let state: Presence | null = null;
  let wrote = 0;

  async function read(): Promise<Presence> {
    if (state) return state;
    try {
      const raw = (await Bun.file(file).json()) as Partial<Presence>;
      state = { lastVisit: typeof raw.lastVisit === "number" ? raw.lastVisit : null, lastNudge: typeof raw.lastNudge === "string" ? raw.lastNudge : null };
    } catch {
      state = { lastVisit: null, lastNudge: null };
    }
    return state;
  }
  async function save() {
    wrote = Date.now();
    await mkdir(join(file, ".."), { recursive: true });
    await Bun.write(file, JSON.stringify(state));
  }

  return {
    read,
    /** Stamp a visit; returns when the one before it was, or null for the first ever. */
    async visit(now = Date.now()): Promise<number | null> {
      const p = await read();
      const before = p.lastVisit;
      p.lastVisit = now;
      // The page asks every minute or so while open: no need to write each time.
      if (before == null || now - wrote > WRITE_EVERY) await save().catch(() => {});
      return before;
    },
    async nudged(day: string) {
      (await read()).lastNudge = day;
      await save().catch(() => {});
    },
  };
}

export type PresenceStore = ReturnType<typeof presenceStore>;
