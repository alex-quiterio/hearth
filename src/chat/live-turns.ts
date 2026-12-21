import type { ChatEvent } from "./session";
import type { TurnStore } from "./turn-repository";

// A turn runs to its end whether or not a page is listening. Its events are kept, numbered, in memory and in the
// turn store, so a page that reloads mid-reply asks for them again and sees the rest. After a server restart only
// the store is left: the page gets what had arrived, then "interrupted".

export type TurnEvent =
  | ChatEvent
  /** The message that started the turn, first in every turn, for a page that comes back to it. */
  | { type: "turn"; message: string }
  /** An Allow/Deny card was answered, from this page or another. */
  | { type: "answered"; id: string; allow: boolean }
  /** The server stopped before the turn finished. Only ever sent, never kept. */
  | { type: "interrupted" }
  /** The last event of every turn. */
  | { type: "end" };

export type Stamped = TurnEvent & { n: number; at: number };
/** What a follower reads: kept events, and "live" once it has caught up with the turn (not numbered, not kept). */
export type Followed = Stamped | { type: "live" };

type Live = { events: Stamped[]; ended: boolean; wake: Set<() => void> };

/** How long a finished turn stays in memory for a page that reloads just as it ends. */
export const KEEP_MS = 10 * 60_000;

export function liveTurns(store: TurnStore, now = () => Date.now()) {
  const live = new Map<string, Live>();
  const cardRun = new Map<string, string>();

  const record = (runId: string, t: Live, e: TurnEvent) => {
    const s = { ...e, n: t.events.length, at: now() } as Stamped;
    t.events.push(s);
    if (e.type === "permission") cardRun.set(e.id, runId);
    void store.add(runId, s);
    for (const w of t.wake) w();
  };

  return {
    has: (runId: string) => live.has(runId),

    /** Runs a turn in the background, keeping every event it yields. */
    start(runId: string, message: string, events: AsyncIterable<ChatEvent>) {
      const t: Live = { events: [], ended: false, wake: new Set() };
      live.set(runId, t);
      record(runId, t, { type: "turn", message });
      void (async () => {
        try {
          for await (const e of events) record(runId, t, e);
        } catch (e) {
          record(runId, t, { type: "error", message: (e as Error).message });
        } finally {
          record(runId, t, { type: "end" });
          t.ended = true;
          for (const w of t.wake) w();
          for (const e of t.events) if (e.type === "permission") cardRun.delete(e.id);
          const timer = setTimeout(() => live.delete(runId), KEEP_MS);
          (timer as { unref?: () => void }).unref?.();
        }
      })();
    },

    /** Notes on the turn that a card was answered, so a page coming back shows it answered. */
    answered(id: string, allow: boolean) {
      const runId = cardRun.get(id);
      const t = runId && live.get(runId);
      if (t && !t.ended) record(runId, t, { type: "answered", id, allow });
    },

    /** A turn's events from n = from on, then the live ones until it ends. Null when the turn is unknown here and in the store.
     *  A follower that reads to the end has seen the turn, so its file is dropped. */
    async follow(runId: string, from = 0): Promise<AsyncGenerator<Followed> | null> {
      const t = live.get(runId);
      if (t) return followLive(t, from, () => store.drop(runId));
      const kept = (await store.read(runId)) as Stamped[] | null;
      if (!kept) return null;
      return (async function* () {
        for (const e of kept) if (e.n >= from) yield e;
        yield { type: "live" };
        if (kept.at(-1)?.type !== "end") {
          // A turn whose last word (done, or an error) was kept had finished; only its tidying was cut off.
          const finished = kept.some((e) => e.type === "done" || e.type === "error");
          let n = (kept.at(-1)?.n ?? -1) + 1;
          if (!finished) yield { type: "interrupted", n: n++, at: now() };
          yield { type: "end", n, at: now() };
        }
        await store.drop(runId);
      })();
    },
  };
}

async function* followLive(t: Live, from: number, seen: () => Promise<void>): AsyncGenerator<Followed> {
  let i = Math.max(0, from);
  let caughtUp = false;
  while (true) {
    while (i < t.events.length) yield t.events[i++]!;
    if (t.ended) break;
    if (!caughtUp) {
      caughtUp = true;
      yield { type: "live" };
      continue;
    }
    await new Promise<void>((r) => {
      const w = () => (t.wake.delete(w), r());
      t.wake.add(w);
    });
  }
  if (!caughtUp) yield { type: "live" };
  await seen();
}
