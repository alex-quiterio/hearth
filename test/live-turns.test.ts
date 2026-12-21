import { describe, expect, test } from "bun:test";
import { mkdtemp, readdir, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { liveTurns, type Followed } from "../src/chat/live-turns";
import type { ChatEvent } from "../src/chat/session";
import { fileTurnStore, sweepTurns, validRunId, type TurnStore } from "../src/chat/turn-repository";

// Invented words only.

function memoryStore(): TurnStore & { files: Map<string, object[]> } {
  const files = new Map<string, object[]>();
  return {
    files,
    async add(id, e) { files.set(id, [...(files.get(id) ?? []), e]); },
    async read(id) { return files.get(id) ?? null; },
    async drop(id) { files.delete(id); },
  };
}

/** A turn the test drives by hand: push events, then end it. */
function handTurn() {
  const queue: ChatEvent[] = [];
  let wake: (() => void) | null = null;
  let over = false;
  return {
    push(e: ChatEvent) { queue.push(e); wake?.(); },
    end() { over = true; wake?.(); },
    async *events(): AsyncGenerator<ChatEvent> {
      while (true) {
        while (queue.length) yield queue.shift()!;
        if (over) return;
        await new Promise<void>((r) => (wake = r));
        wake = null;
      }
    },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 5));
async function all(g: AsyncGenerator<Followed> | null) {
  const out: Followed[] = [];
  for await (const e of g!) out.push(e);
  return out;
}
const kinds = (es: Followed[]) => es.map((e) => e.type);

describe("live turns", () => {
  test("a page that leaves mid-reply and comes back gets every event, then the rest", async () => {
    const store = memoryStore();
    const turns = liveTurns(store);
    const t = handTurn();
    turns.start("r1", "how is the bread starter", t.events());
    t.push({ type: "session", sessionId: "s1" });
    t.push({ type: "text", delta: "It rose " });
    await tick();

    // The first page reads a little and goes away.
    const first = (await turns.follow("r1"))!;
    expect((await first.next()).value).toMatchObject({ type: "turn", message: "how is the bread starter", n: 0 });
    await first.return(undefined);

    // The reloaded page follows from the start while the turn goes on.
    const back = all(await turns.follow("r1"));
    await tick();
    t.push({ type: "text", delta: "overnight." });
    t.push({ type: "done", costUsd: 0.01, isError: false });
    t.end();
    const got = await back;
    expect(kinds(got)).toEqual(["turn", "session", "text", "live", "text", "done", "end"]);
    expect(got.filter((e) => e.type === "text").map((e) => (e as { delta: string }).delta).join("")).toBe("It rose overnight.");
    // Read to the end: seen, so the file is gone.
    expect(store.files.has("r1")).toBe(false);
  });

  test("from skips what the page already has", async () => {
    const turns = liveTurns(memoryStore());
    const t = handTurn();
    turns.start("r2", "hi", t.events());
    t.push({ type: "text", delta: "a" });
    t.push({ type: "text", delta: "b" });
    t.end();
    await tick();
    const got = await all(await turns.follow("r2", 2));
    expect(got.map((e) => ("n" in e ? e.n : "live"))).toEqual([2, 3, "live"]);
  });

  test("an answered card is noted on its turn", async () => {
    const turns = liveTurns(memoryStore());
    const t = handTurn();
    turns.start("r3", "send it", t.events());
    t.push({ type: "permission", id: "c1", tool: "send_message", summary: "to Oskar", opensAt: null });
    await tick();
    turns.answered("c1", false);
    turns.answered("unknown", true);
    t.end();
    await tick();
    const got = await all(await turns.follow("r3"));
    expect(got.find((e) => e.type === "answered")).toMatchObject({ id: "c1", allow: false });
    expect(got.filter((e) => e.type === "answered")).toHaveLength(1);
  });

  test("after a restart, the kept events come back with interrupted", async () => {
    const store = memoryStore();
    const t = handTurn();
    liveTurns(store).start("r4", "plan the walk", t.events());
    t.push({ type: "text", delta: "Start at the" });
    await tick();
    // A new server: nothing in memory, only the store.
    const fresh = liveTurns(store);
    const got = await all(await fresh.follow("r4"));
    expect(kinds(got)).toEqual(["turn", "text", "live", "interrupted", "end"]);
    expect(store.files.has("r4")).toBe(false);
    expect(await fresh.follow("r4")).toBeNull();
  });

  test("a turn that finished before the restart is not interrupted", async () => {
    const store = memoryStore();
    const t = handTurn();
    liveTurns(store).start("r5", "x", t.events());
    t.push({ type: "done", costUsd: 0, isError: false });
    t.end();
    await tick();
    expect(kinds(await all(await liveTurns(store).follow("r5")))).toEqual(["turn", "done", "end", "live"]);
  });

  test("a turn whose done was kept but not its end is finished, not interrupted", async () => {
    const store = memoryStore();
    store.files.set("r7", [{ type: "turn", message: "x", n: 0, at: 1 }, { type: "done", costUsd: 0, isError: false, n: 1, at: 2 }]);
    expect(kinds(await all(await liveTurns(store).follow("r7")))).toEqual(["turn", "done", "live", "end"]);
  });

  test("a turn that throws still ends", async () => {
    const turns = liveTurns(memoryStore());
    turns.start("r6", "x", (async function* (): AsyncGenerator<ChatEvent> { throw new Error("kiln offline"); })());
    await tick();
    const got = await all(await turns.follow("r6"));
    expect(got.find((e) => e.type === "error")).toMatchObject({ message: "kiln offline" });
    expect(got.at(-2)?.type).toBe("end");
  });
});

describe("turn files", () => {
  test("kept in order, read back, dropped; a torn last line is skipped", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-turns-"));
    const store = fileTurnStore(dir);
    await Promise.all([1, 2, 3].map((n) => store.add("abc-1", { n })));
    await writeFile(join(dir, "abc-2.jsonl"), '{"n":0}\n{"n":1');
    expect(await store.read("abc-1")).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
    expect(await store.read("abc-2")).toEqual([{ n: 0 }]);
    await store.drop("abc-1");
    expect(await store.read("abc-1")).toBeNull();
  });

  test("a run id can never name a path", async () => {
    expect(validRunId("../../etc/passwd")).toBe(false);
    expect(validRunId("a/b")).toBe(false);
    expect(validRunId("lz3k9-4f2a")).toBe(true);
    expect(await fileTurnStore(await mkdtemp(join(tmpdir(), "hearth-turns-"))).read("../x")).toBeNull();
  });

  test("old files are swept", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-turns-"));
    await writeFile(join(dir, "old.jsonl"), "{}\n");
    await writeFile(join(dir, "new.jsonl"), "{}\n");
    const old = new Date(Date.now() - 3 * 86400_000);
    await utimes(join(dir, "old.jsonl"), old, old);
    await sweepTurns(dir);
    expect(await readdir(dir)).toEqual(["new.jsonl"]);
  });
});
