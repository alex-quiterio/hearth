import { describe, expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lastTotal, newTally, runLine, spentOn, tallyMessage } from "../src/chat/run-log";
import { previousTotal } from "../src/chat/run-log-repository";
import { sharedOptions } from "../src/chat/harness";
import { endWords } from "../src/chat/session";

const T0 = Date.parse("2030-03-01T09:00:00Z");
const finish = (t: ReturnType<typeof newTally>, total: number) => runLine(tallyMessage(t, { type: "result", subtype: "success", is_error: false, num_turns: 1, total_cost_usd: total, usage: {} }), T0);

describe("what a turn costs", () => {
  test("a new conversation's turn costs its whole total", () => {
    expect(finish(newTally({ run: "r", autoAllow: "off", briefing: "", nowMs: T0 }), 0.3).costUsd).toBe(0.3);
  });

  test("a follow-up costs its total less the conversation's previous one", () => {
    const t = newTally({ run: "r", sessionId: "s", autoAllow: "off", briefing: "", nowMs: T0, prevTotal: 1.1 });
    expect(finish(t, 1.45).costUsd).toBe(0.35);
  });

  test("a follow-up whose previous total is not known has no cost, rather than the whole history", () => {
    expect(finish(newTally({ run: "r", sessionId: "s", autoAllow: "off", briefing: "", nowMs: T0 }), 9).costUsd).toBeNull();
  });

  test("the previous total is the conversation's latest line", async () => {
    const lines = [
      { session: "a", costTotalUsd: 0.2 },
      { session: "b", costTotalUsd: 5 },
      { session: "a", costTotalUsd: 0.7 },
      { session: "a", costTotalUsd: null },
    ];
    expect(lastTotal(lines, "a")).toBe(0.7);
    expect(lastTotal(lines, "c")).toBeNull();
    const file = join(await mkdtemp(join(tmpdir(), "hearth-budget-")), "runs.jsonl");
    await writeFile(file, lines.map((l) => JSON.stringify(l)).join("\n") + "\nnot json\n");
    expect(await previousTotal("a", file)).toBe(0.7);
    expect(await previousTotal("a", join(file, "missing"))).toBeNull();
  });

  test("a day's spend sums that day's turns and skips the unknown", () => {
    const dayOf = (at: string) => at.slice(0, 10);
    const lines = [
      { at: "2030-03-01T08:00:00Z", costUsd: 0.25 },
      { at: "2030-03-01T20:00:00Z", costUsd: 1.5 },
      { at: "2030-03-01T21:00:00Z", costUsd: null },
      { at: "2030-03-02T08:00:00Z", costUsd: 4 },
    ];
    expect(spentOn(lines, "2030-03-01", dayOf)).toBe(1.75);
    expect(spentOn([], "2030-03-01", dayOf)).toBe(0);
  });
});

describe("the per-turn cap", () => {
  test("every session, cold or prewarmed, carries it", () => {
    expect(sharedOptions("/vault", false, () => null).maxBudgetUsd).toBe(5);
  });

  test("a turn that hits it says so in words", () => {
    expect(endWords("success")).toBeUndefined();
    expect(endWords("error_max_budget_usd")).toContain("reached its budget (5 dollars)");
    expect(endWords("error_max_turns")).toContain("too many steps");
    expect(endWords("error_during_execution")).toBe("error_during_execution");
  });
});
