import { describe, expect, test } from "bun:test";
import { harness, sharedOptions, type TurnCtx } from "../src/chat/harness";
import { newTally } from "../src/chat/run-log";

const ctx = (): TurnCtx => ({ vault: "/vault", autoAllow: "off", sandboxed: false, push: () => {}, tally: newTally({ run: "r", autoAllow: "off", briefing: "", nowMs: 0 }) });
const opts = { signal: new AbortController().signal, toolUseID: "t" } as any;

describe("the harness a cold query and a prewarmed spare share", () => {
  test("with no turn bound (a spare not yet claimed), every tool is refused", async () => {
    const { canUseTool } = harness(() => null);
    expect((await canUseTool("Read", { file_path: "/vault/a.md" }, opts))?.behavior).toBe("deny");
  });

  test("a bound turn decides by its own settings, and the turn can change under the same rules", async () => {
    let current: TurnCtx | null = null;
    const { canUseTool } = harness(() => current);
    current = ctx();
    expect((await canUseTool("Read", { file_path: "/vault/a.md" }, opts))?.behavior).toBe("allow");
    current = { ...ctx(), vault: "/other" };
    expect((await canUseTool("Write", { file_path: "/other/b.md" }, opts))?.behavior).toBe("allow");
  });

  test("a diary guard firing is counted on the turn it happened in", async () => {
    const c = ctx();
    const { hooks } = harness(() => c);
    const out: any = await hooks.PreToolUse![0]!.hooks[0]!({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "cat ~/'Doc''uments'/x.db" } } as any, "t", opts);
    expect(out.hookSpecificOutput.permissionDecision).toBe("ask");
    expect(c.tally.guards.diary).toBe(1);
  });

  test("shared options carry the rules, the disallowed tools, and the sandbox only when it is on", () => {
    const off = sharedOptions("/vault", false, () => null);
    expect(off.disallowedTools).toContain("AskUserQuestion");
    expect(off.includePartialMessages).toBe(true);
    expect(off.sandbox).toBeUndefined();
    expect(typeof off.canUseTool).toBe("function");
    expect(sharedOptions("/vault", true, () => null).sandbox?.enabled).toBe(true);
  });
});
