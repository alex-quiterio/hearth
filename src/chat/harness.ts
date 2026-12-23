import type { CanUseTool, HookCallbackMatcher, HookEvent, Options } from "@anthropic-ai/claude-agent-sdk";
import { join } from "node:path";
import { config } from "../config";
import { frontmatterProblem, touchesDiary, vaultNoteWritten } from "./guards";
import { toolWrites } from "./hearth-tools";
import { ask } from "./permission-bridge";
import { opensAtFor, runsWithoutCard, type AutoAllow } from "./permission-policy";
import { tallyEvent, type Tally } from "./run-log";
import { sandboxSettings } from "./sandbox";
import { noteOpen, noteTouched } from "./session-record-repository";
import { summarize } from "./tool-activity";
import type { ChatEvent } from "./session";

// The harness's own rules, built once around "the turn running now". A cold query hands them its own turn;
// a prewarmed spare is built before any turn exists and is handed one when it is claimed.

/** What the rules need from the turn they serve. tally is replaced as events are counted. */
export type TurnCtx = {
  vault: string;
  autoAllow: AutoAllow;
  sandboxed: boolean;
  push: (e: ChatEvent) => void;
  tally: Tally;
};

// codegraph (.mcp.json) is for coding sessions in this repo; chats run from the same folder and have no use for it.
export const DISALLOWED = ["AskUserQuestion", "EnterPlanMode", "ExitPlanMode", "mcp__codegraph"];

/** canUseTool and hooks for whichever turn get() returns. With no turn (a spare not yet claimed), tools are refused. */
export function harness(get: () => TurnCtx | null): { canUseTool: CanUseTool; hooks: Partial<Record<HookEvent, HookCallbackMatcher[]>> } {
  const canUseTool: CanUseTool = async (tool, input, { signal }) => {
    const c = get();
    if (!c) return { behavior: "deny", message: "No Hearth turn is running." };
    if (runsWithoutCard(tool, input, c.autoAllow, c.vault, c.sandboxed)) return { behavior: "allow", updatedInput: input };
    const id = crypto.randomUUID();
    c.push({ type: "permission", id, tool, summary: summarize(tool, input), opensAt: opensAtFor(tool, input, c.sandboxed) });
    c.tally = tallyEvent(c.tally, "card-asked");
    const r = await ask(id, signal);
    c.tally = tallyEvent(c.tally, r.behavior === "allow" ? "card-allowed" : "card-denied");
    return r.behavior === "allow" ? { ...r, updatedInput: input } : r;
  };

  // Before a tool runs: a call that could reach the diary (names it, its folder, or searches all of home) goes to the card even when
  // Claude Code's settings would allow it unasked (python3 - is allowed there). After a vault note is
  // written: its frontmatter must still parse, or Claude hears why at once and fixes it in the same turn.
  const hooks: Partial<Record<HookEvent, HookCallbackMatcher[]>> = {
    PreToolUse: [
      {
        hooks: [
          async (h) => {
            if (h.hook_event_name !== "PreToolUse" || !touchesDiary(h.tool_input, h.tool_name)) return {};
            const c = get();
            if (c) c.tally = tallyEvent(c.tally, "guard-diary");
            return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "The diary is read only with Alex's consent, every time." } };
          },
        ],
      },
    ],
    PostToolUse: [
      {
        matcher: "Edit|Write|MultiEdit",
        hooks: [
          async (h) => {
            const c = get();
            if (h.hook_event_name !== "PostToolUse" || !c) return {};
            const path = vaultNoteWritten(h.tool_name, h.tool_input, c.vault);
            const file = path && Bun.file(path);
            if (!file || !(await file.exists())) return {};
            void noteTouched(h.session_id, c.vault, path);
            const problem = frontmatterProblem(await file.text());
            if (problem) c.tally = tallyEvent(c.tally, "guard-frontmatter");
            return problem
              ? { decision: "block", reason: `${path} no longer parses, so Hearth cannot read it: ${problem}. Fix the frontmatter now (a value must not start with a quote unless the whole value is quoted), then check it parses.` }
              : {};
          },
        ],
      },
      {
        // Hearth's own tools write too; the record should show it like any note write.
        matcher: "mcp__hearth__.*",
        hooks: [
          async (h) => {
            const c = get();
            if (h.hook_event_name !== "PostToolUse" || !c) return {};
            const wrote = toolWrites(h.tool_name, h.tool_response);
            if (wrote) void noteTouched(h.session_id, c.vault, join(c.vault, wrote));
            if (h.tool_name === "mcp__hearth__hearth_left_open") void noteOpen(h.session_id, String((h.tool_input as { open?: unknown })?.open ?? ""));
            return {};
          },
        ],
      },
    ],
  };
  return { canUseTool, hooks };
}

/** The options every Hearth session shares, cold or prewarmed: the same rules, tools and walls. */
export const sharedOptions = (vault: string, sandboxed: boolean, get: () => TurnCtx | null): Options => ({
  includePartialMessages: true,
  permissionMode: "default",
  // A turn that runs away (a loop of tool calls, a huge read) stops here instead of spending the week's usage.
  ...(config.budget.turnUsd > 0 ? { maxBudgetUsd: config.budget.turnUsd } : {}),
  disallowedTools: DISALLOWED,
  ...harness(get),
  ...(sandboxed ? { sandbox: sandboxSettings({ vault, diaryDir: config.sandbox.diaryDir, writable: [config.attachDir] }) } : {}),
});
