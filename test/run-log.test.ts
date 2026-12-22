import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fingerprint, newTally, runLine, tallyEvent, tallyMessage, toolKey } from "../src/chat/run-log";
import { appendRun } from "../src/chat/run-log-repository";

// Invented words only: nothing here comes from the vault.
const SECRET = "Marisol said the kiln cracked again";
const T0 = Date.parse("2030-03-01T09:00:00Z");

const turn = () => {
  let t = newTally({ run: "r1", autoAllow: "most", briefing: `# Before Alex speaks\n\n${SECRET}`, nowMs: T0 });
  t = tallyMessage(t, { type: "system", subtype: "init", session_id: "s1", model: "claude-opus-5-5" });
  t = tallyMessage(t, {
    type: "assistant",
    message: {
      content: [
        { type: "text", text: SECRET },
        { type: "tool_use", name: "Skill", input: { skill: "kin:tend", args: SECRET } },
        { type: "tool_use", name: "Edit", input: { file_path: "/v/notes/Kiln.md", new_string: SECRET } },
        { type: "tool_use", name: "Edit", input: { file_path: "/v/notes/Kiln.md", new_string: "x" } },
      ],
    },
  });
  // A subagent's call is not the main loop.
  t = tallyMessage(t, { type: "assistant", parent_tool_use_id: "p", message: { content: [{ type: "tool_use", name: "Grep", input: {} }] } });
  t = tallyEvent(t, "card-asked");
  t = tallyEvent(t, "card-denied");
  t = tallyEvent(t, "guard-frontmatter");
  t = tallyMessage(t, {
    type: "result",
    subtype: "success",
    is_error: false,
    num_turns: 3,
    total_cost_usd: 0.42,
    ttft_ms: 1800,
    result: SECRET,
    usage: { input_tokens: 120, output_tokens: 900, cache_read_input_tokens: 30000, cache_creation_input_tokens: 2500 },
  });
  return t;
};

describe("the run log", () => {
  test("a turn becomes one line of counts, names and ids", () => {
    const line = runLine(turn(), T0 + 12_000);
    expect(line).toMatchObject({
      at: "2030-03-01T09:00:00.000Z",
      session: "s1",
      run: "r1",
      model: "claude-opus-5-5",
      resumed: false,
      autoAllow: "most",
      ms: 12_000,
      ttftMs: 1800,
      steps: 3,
      costTotalUsd: 0.42,
      tokens: { input: 120, output: 900, cacheRead: 30000, cacheWrite: 2500 },
      tools: { "Skill:kin:tend": 1, Edit: 2 },
      cards: { asked: 1, allowed: 0, denied: 1 },
      guards: { diary: 0, frontmatter: 1 },
      outcome: "success",
    });
    expect(line.error).toBeUndefined();
    expect(line.warm).toBe(false);
  });

  test("never carries the words: not the message, the briefing, tool inputs or paths", () => {
    const text = JSON.stringify(runLine(turn(), T0 + 1));
    for (const leak of ["Marisol", "kiln", "Kiln", "/v/notes", "Before Alex"]) expect(text).not.toContain(leak);
  });

  test("the briefing is a size and a fingerprint, which changes when the briefing does", () => {
    const a = newTally({ run: "r", autoAllow: "off", briefing: "today: 2030-03-01", nowMs: T0 });
    const b = newTally({ run: "r", autoAllow: "off", briefing: "today: 2030-03-02", nowMs: T0 });
    expect(a.briefing.chars).toBe(17);
    expect(a.briefing.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(a.briefing.hash).not.toBe(b.briefing.hash);
    expect(fingerprint("same")).toBe(fingerprint("same"));
  });

  test("a follow-up is marked resumed and keeps the session it was given", () => {
    let t = newTally({ run: "r2", sessionId: "s9", autoAllow: "off", briefing: "", nowMs: T0 });
    t = tallyMessage(t, { type: "system", subtype: "init", session_id: "s9", model: "m" });
    expect(runLine(t, T0).resumed).toBe(true);
    expect(runLine(t, T0).session).toBe("s9");
  });

  test("a stop, a thrown error, and an error result each say how the turn ended", () => {
    const t = newTally({ run: "r", autoAllow: "off", briefing: "", nowMs: T0 });
    expect(runLine(t, T0, { stopped: true }).outcome).toBe("stopped");
    const thrown = runLine(t, T0, { error: "overloaded_error: " + "x".repeat(400) });
    expect(thrown.outcome).toBe("error");
    expect(thrown.error!.length).toBe(120);
    const failed = tallyMessage(t, { type: "result", subtype: "error_max_turns", is_error: true, num_turns: 50, total_cost_usd: 1, usage: {}, errors: ["max turns reached"] });
    expect(runLine(failed, T0)).toMatchObject({ outcome: "error_max_turns", error: "max turns reached", steps: 50, tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } });
    expect(runLine(t, T0).outcome).toBe("error");
    expect(runLine(t, T0).costTotalUsd).toBeNull();
  });

  test("a skill is counted by name only when the name looks like one", () => {
    expect(toolKey("Skill", { skill: "inner-work:mirror" })).toBe("Skill:inner-work:mirror");
    expect(toolKey("Skill", { skill: "write a letter to my sister" })).toBe("Skill");
    expect(toolKey("Read", { file_path: "/x" })).toBe("Read");
  });

  test("a skill started with a slash command is counted once, by name only, and only when the session lists it", () => {
    const init = { type: "system", subtype: "init", session_id: "s1", model: "m", skills: ["kin:tend"], slash_commands: ["kin:tend", "compact"] };
    const start = (message: string) => tallyMessage(newTally({ run: "r", autoAllow: "off", briefing: "", nowMs: T0, message }), init);
    const line = runLine(tallyMessage(start(`/kin:tend ${SECRET}`), init), T0);
    expect(line.tools).toEqual({ "Slash:kin:tend": 1 });
    expect(JSON.stringify(line)).not.toContain("Marisol");
    for (const other of ["/compact", "/marisol", "/kin:tend/notes", "about /kin:tend", SECRET]) expect(start(other).tools).toEqual({});
    expect(JSON.stringify(runLine(start("/marisol"), T0))).not.toContain("marisol");
  });

  test("lines are appended, one per turn, and two at once never interleave", async () => {
    const file = join(await mkdtemp(join(tmpdir(), "hearth-runs-")), "deep", "runs.jsonl");
    const a = runLine(turn(), T0 + 5), b = { ...a, run: "r2" };
    await Promise.all([appendRun(a, file), appendRun(b, file)]);
    const lines = (await readFile(file, "utf8")).trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.map((l) => l.run)).toEqual(["r1", "r2"]);
  });
});
