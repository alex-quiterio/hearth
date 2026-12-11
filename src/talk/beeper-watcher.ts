import { statSync } from "node:fs";
import { BEEPER_DB, BeeperIndex, beeperOn } from "./beeper-index";

// Adapter: tell the page when Beeper has something new about kin, so it never needs a refresh.
// Beeper writes its index all day (syncs, receipts, other chats), so a changed file is only a
// reason to look, and a new message row only a reason to look closer: listeners hear about it
// when the pulse, a string of what matters, is different.

export type BeeperChanged = (at: number) => void;

/** When the index or its write-ahead log was last written; 0 when neither is there. */
const touched = (file: string) =>
  Math.max(0, ...[file, `${file}-wal`].map((f) => {
    try {
      return statSync(f).mtimeMs;
    } catch {
      return 0;
    }
  }));

/** The newest message row in the index. */
function newestRow(file: string) {
  const ix = BeeperIndex.open(file);
  try {
    return ix.newest();
  } finally {
    ix.close();
  }
}

export function watchBeeper(
  pulse: () => Promise<string>,
  { pollMs = 10_000, file = BEEPER_DB, on = () => beeperOn(file), newest = () => newestRow(file) } = {},
) {
  const listeners = new Set<BeeperChanged>();
  let seenAt = 0;
  let seenRow: number | null = null;
  let seen: string | null = null;
  let busy = false;

  const check = async () => {
    if (busy || !on()) return;
    const at = touched(file);
    if (at === seenAt) return;
    busy = true;
    try {
      const row = newest();
      if (row === seenRow) {
        seenAt = at;
        return;
      }
      const now = await pulse();
      seenAt = at;
      seenRow = row;
      // The first reading is where things stand, not news.
      if (seen !== null && now !== seen) listeners.forEach((l) => l(Date.now()));
      seen = now;
    } catch {
      // The index was mid-write or changed shape: look again next time.
    } finally {
      busy = false;
    }
  };
  check();
  const timer = setInterval(check, pollMs);

  return {
    subscribe(l: BeeperChanged) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    stop: () => clearInterval(timer),
  };
}
