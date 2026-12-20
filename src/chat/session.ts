import { query, type CanUseTool, type HookCallbackMatcher, type HookEvent, type McpServerConfig, type ModelInfo, type SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { opensAtFor, runsWithoutCard, type AutoAllow } from "./permission-policy";
import { frontmatterProblem, touchesDiary, vaultNoteWritten } from "./guards";
import { noteOpen, noteTouched } from "./session-record-repository";
import { toolWrites } from "./hearth-tools";
import { join } from "node:path";
import { ask } from "./permission-bridge";
import { activity, summarize } from "./tool-activity";
import { hearthPrompt } from "./system-prompt";
import { newTally, runLine, tallyEvent, tallyMessage } from "./run-log";
import { appendRun } from "./run-log-repository";
import { sandboxSettings } from "./sandbox";
import { config } from "../config";

// One Claude Code session per conversation, resumed turn by turn. It loads the user's
// settings, so every installed buchecha plugin and its skills are there as in the terminal.

export type ChatEvent =
  | { type: "session"; sessionId: string }
  | { type: "text"; delta: string }
  | { type: "tool"; name: string; summary: string }
  | { type: "permission"; id: string; tool: string; summary: string; opensAt: Exclude<AutoAllow, "off"> | null }
  | { type: "status"; text: string }
  | { type: "activity"; text: string }
  | { type: "done"; costUsd: number; isError: boolean; result?: string }
  | { type: "error"; message: string };

export type Turn = { message: string; vault: string; briefing?: string; sandboxed?: boolean; mcpServers?: Record<string, McpServerConfig>; sessionId?: string; model?: string; autoAllow?: AutoAllow; runId?: string };

// Every turn in flight, by the run id its page sent, so tabs work side by side and Stop ends only its own.
const runs = new Map<string, AbortController>();
// Conversations with a turn in flight, to the run holding them: one turn at a time per session.
const busy = new Map<string, string>();

/** Stops one run, or every run when no id is given (what a page from before run ids sends). */
export function stop(runId?: string) {
  if (runId) runs.get(runId)?.abort();
  else for (const a of runs.values()) a.abort();
}

let models: Promise<ModelInfo[]> | null = null;

/** The models Claude Code offers this account, asked once from an idle session that never sends a turn. */
export function listModels(): Promise<ModelInfo[]> {
  models ??= (async () => {
    const abort = new AbortController();
    const idle = (async function* (): AsyncGenerator<SDKUserMessage> {
      await new Promise((r) => abort.signal.addEventListener("abort", r));
    })();
    const q = query({ prompt: idle, options: { cwd: process.cwd(), abortController: abort } });
    try {
      return await q.supportedModels();
    } finally {
      abort.abort();
    }
  })().catch((e) => {
    models = null;
    throw e;
  });
  return models;
}

/** One turn, streamed as chat events. autoAllow: "most" runs everything without asking except Beeper changes; "all" lets Beeper sends through too. */
export async function* chat({ message, vault, briefing = "", sandboxed = config.sandbox.enabled, mcpServers, sessionId, model, autoAllow = "off", runId = crypto.randomUUID() }: Turn): AsyncGenerator<ChatEvent> {
  // Another tab is mid-turn in this conversation: resuming it twice at once would fork it, so wait instead of stopping it.
  if (sessionId && busy.has(sessionId)) {
    yield { type: "error", message: "This conversation is still working in another tab. Wait for it to finish, or start a new conversation here." };
    return;
  }
  const abort = new AbortController();
  runs.set(runId, abort);
  let held = sessionId;
  if (held) busy.set(held, runId);
  const queue: ChatEvent[] = [];
  let wake: (() => void) | null = null;
  // The run log's tally for this turn: counts and names only, written as one line when the turn ends.
  let tally = newTally({ run: runId, sessionId, autoAllow, briefing, nowMs: Date.now() });
  const push = (e: ChatEvent) => {
    queue.push(e);
    wake?.();
  };

  const canUseTool: CanUseTool = async (tool, input, { signal }) => {
    if (runsWithoutCard(tool, input, autoAllow, vault, sandboxed)) return { behavior: "allow", updatedInput: input };
    const id = crypto.randomUUID();
    push({ type: "permission", id, tool, summary: summarize(tool, input), opensAt: opensAtFor(tool, input, sandboxed) });
    tally = tallyEvent(tally, "card-asked");
    const r = await ask(id, signal);
    tally = tallyEvent(tally, r.behavior === "allow" ? "card-allowed" : "card-denied");
    return r.behavior === "allow" ? { ...r, updatedInput: input } : r;
  };

  // The harness's own rules. Before a tool runs: a call that could reach the diary (names it, its folder, or searches all of home) goes to the card even when
  // Claude Code's settings would allow it unasked (python3 - is allowed there). After a vault note is
  // written: its frontmatter must still parse, or Claude hears why at once and fixes it in the same turn.
  const hooks: Partial<Record<HookEvent, HookCallbackMatcher[]>> = {
    PreToolUse: [
      {
        hooks: [
          async (h) => {
            if (h.hook_event_name !== "PreToolUse" || !touchesDiary(h.tool_input, h.tool_name)) return {};
            tally = tallyEvent(tally, "guard-diary");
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
            if (h.hook_event_name !== "PostToolUse") return {};
            const path = vaultNoteWritten(h.tool_name, h.tool_input, vault);
            const file = path && Bun.file(path);
            if (!file || !(await file.exists())) return {};
            void noteTouched(h.session_id, vault, path);
            const problem = frontmatterProblem(await file.text());
            if (problem) tally = tallyEvent(tally, "guard-frontmatter");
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
            if (h.hook_event_name !== "PostToolUse") return {};
            const wrote = toolWrites(h.tool_name, h.tool_response);
            if (wrote) void noteTouched(h.session_id, vault, join(vault, wrote));
            if (h.tool_name === "mcp__hearth__hearth_left_open") void noteOpen(h.session_id, String((h.tool_input as { open?: unknown })?.open ?? ""));
            return {};
          },
        ],
      },
    ],
  };

  const q = query({
    prompt: message,
    options: {
      cwd: process.cwd(),
      resume: sessionId,
      model,
      abortController: abort,
      includePartialMessages: true,
      permissionMode: "default",
      canUseTool,
      hooks,
      mcpServers,
      disallowedTools: ["AskUserQuestion", "EnterPlanMode", "ExitPlanMode"],
      ...(sandboxed ? { sandbox: sandboxSettings({ vault, diaryDir: config.sandbox.diaryDir, writable: [config.attachDir] }) } : {}),
      systemPrompt: { type: "preset", preset: "claude_code", append: hearthPrompt(vault, briefing, undefined, sandboxed) },
    },
  });

  // Drain the SDK stream into the queue so permission prompts (raised mid-stream) interleave in order.
  const pump = (async () => {
    let end: { stopped?: boolean; error?: string } | undefined;
    try {
      for await (const m of q) {
        tally = tallyMessage(tally, m);
        if (m.type === "system" && m.subtype === "init") {
          if (!held) busy.set((held = m.session_id), runId);
          push({ type: "session", sessionId: m.session_id });
        } else if (m.type === "stream_event") {
          const ev = m.event as any;
          if (m.parent_tool_use_id) continue;
          if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") push({ type: "text", delta: ev.delta.text });
          else if (ev.type === "message_start") push({ type: "activity", text: "Thinking" });
          else if (ev.type === "content_block_start") {
            const b = ev.content_block;
            if (b?.type === "thinking") push({ type: "activity", text: "Thinking" });
            else if (b?.type === "text") push({ type: "activity", text: "Writing" });
            else if (b?.type === "tool_use") push({ type: "activity", text: "Choosing a step" });
          }
        } else if (m.type === "assistant") {
          for (const b of m.message.content as any[])
            if (b.type === "tool_use") {
              push({ type: "tool", name: b.name, summary: summarize(b.name, b.input ?? {}) });
              push({ type: "activity", text: activity(b.name, b.input ?? {}) });
            }
        } else if (m.type === "result") {
          push({ type: "done", costUsd: m.total_cost_usd, isError: m.is_error, result: m.subtype === "success" ? undefined : m.subtype });
        }
      }
    } catch (e) {
      end = abort.signal.aborted ? { stopped: true } : { error: (e as Error).message };
      push(abort.signal.aborted ? { type: "status", text: "stopped" } : { type: "error", message: (e as Error).message });
    } finally {
      void appendRun(runLine(tally, Date.now(), end ?? (abort.signal.aborted ? { stopped: true } : undefined)));
      push({ type: "status", text: "__end__" });
    }
  })();

  try {
    while (true) {
      if (!queue.length) await new Promise<void>((r) => (wake = r));
      wake = null;
      while (queue.length) {
        const e = queue.shift()!;
        if (e.type === "status" && e.text === "__end__") {
          await pump;
          return;
        }
        yield e;
      }
    }
  } finally {
    runs.delete(runId);
    if (held && busy.get(held) === runId) busy.delete(held);
  }
}
