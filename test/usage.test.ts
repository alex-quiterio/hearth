import { describe, expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { usage, type AloneLine } from "../src/chat/usage";
import { appendAlone, usageNow } from "../src/chat/run-log-repository";

const dayOf = (at: string) => at.slice(0, 10);
const run = (at: string, session: string, costUsd: number | null, costTotalUsd: number | null) => ({ at, session, costUsd, costTotalUsd });
const runs = [
  run("2030-02-27T09:00:00Z", "a", 1, 1),
  run("2030-03-01T09:00:00Z", "a", 2, 3),
  run("2030-03-05T09:00:00Z", "b", 0.5, 0.5),
  run("2030-03-05T10:00:00Z", "b", null, null),
];
const alone: AloneLine[] = [
  { at: "2030-02-26T04:30:00Z", kind: "night", model: "m", costUsd: 8 },
  { at: "2030-03-05T04:30:00Z", kind: "night", model: "m", costUsd: 0.25 },
  { at: "2030-03-05T08:30:00Z", kind: "morning", model: "m", costUsd: null },
];
const base = { runs, alone, session: "b", today: "2030-03-05", dayUsd: null, dayOf };

describe("the Usage panel's numbers", () => {
  test("today, seven days and the month, with the night and morning in them", () => {
    const u = usage(base);
    expect(u.today).toBe(0.75);
    expect(u.week).toBe(3.75); // 27 Feb is the seventh day back; 26 Feb is outside
    expect(u.month).toBe(2.75);
    expect(u.monthAlone).toBe(0.25);
    expect(u.since).toBe("2030-02-26");
  });

  test("this chat is its running total, whenever its turns were", () => {
    expect(usage({ ...base, session: "a" }).chat).toBe(3);
    expect(usage(base).chat).toBe(0.5);
    expect(usage({ ...base, session: null }).chat).toBeNull();
    expect(usage({ ...base, session: "new" }).chat).toBeNull();
  });

  test("the heaviest chats of the seven days, by what they spent inside them, three at most", () => {
    expect(usage(base).heaviest).toEqual([{ session: "a", costUsd: 3 }, { session: "b", costUsd: 0.5 }]);
    const more = [...runs, run("2030-02-20T09:00:00Z", "old", 50, 50), run("2030-03-04T09:00:00Z", "c", 9, 9), run("2030-03-04T09:00:00Z", "d", 1, 1)];
    expect(usage({ ...base, runs: more }).heaviest.map((h) => h.session)).toEqual(["c", "a", "d"]);
  });

  test("the day limit counts chat turns only, as the limit itself does", () => {
    expect(usage(base).limit).toBeNull();
    expect(usage({ ...base, dayUsd: 10 }).limit).toEqual({ dayUsd: 10, spent: 0.5 });
  });

  test("an empty log is zeros", () => {
    expect(usage({ ...base, runs: [], alone: [] })).toEqual({ chat: null, today: 0, week: 0, heaviest: [], month: 0, monthAlone: 0, since: null, limit: null });
  });

  test("a loop's run is written to its own file and read back", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-usage-"));
    const files = { runs: join(dir, "runs.jsonl"), alone: join(dir, "alone.jsonl") };
    await appendAlone({ at: new Date().toISOString(), kind: "morning", model: "m", costUsd: 0.4 }, files.alone);
    const u = await usageNow(null, files);
    expect(u.today).toBe(0.4);
    expect(await Bun.file(files.runs).exists()).toBe(false);
  });
});
