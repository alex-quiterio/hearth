import { query, type McpServerConfig, type ModelInfo, type Query, type SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { type AutoAllow } from "./permission-policy";
import { activity, summarize } from "./tool-activity";
import { hearthPrompt } from "./system-prompt";
import { newTally, runLine, tallyMessage } from "./run-log";
import { appendRun, previousTotal, spentToday } from "./run-log-repository";
import { sharedOptions, type TurnCtx } from "./harness";
import { claimSpare } from "./spare";
import { clearSignInFlag } from "./sign-in-flag-repository";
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
    const q = query({ prompt: idle, options: { cwd: config.chatDir, abortController: abort } });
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

/** How a turn that did not finish reads in the chat, or undefined when it finished. */
export function endWords(subtype: string): string | undefined {
  if (subtype === "success") return undefined;
  if (subtype === "error_max_budget_usd")
    return `This turn reached its budget (${config.budget.turnUsd} dollars) and stopped. Ask it to carry on, or raise HEARTH_TURN_BUDGET_USD.`;
  if (subtype === "error_max_turns") return "This turn took too many steps and stopped. Ask it to carry on.";
  return subtype;
}

/** One turn, streamed as chat events. autoAllow: "most" runs everything without asking except Beeper changes; "all" lets Beeper sends through too. */
export async function* chat({ message, vault, briefing = "", sandboxed = config.sandbox.enabled, mcpServers, sessionId, model, autoAllow = "off", runId = crypto.randomUUID() }: Turn): AsyncGenerator<ChatEvent> {
  // Another tab is mid-turn in this conversation: resuming it twice at once would fork it, so wait instead of stopping it.
  if (sessionId && busy.has(sessionId)) {
    yield { type: "error", message: "This conversation is still working in another tab. Wait for it to finish, or start a new conversation here." };
    return;
  }
  // Past the day's budget, no new turn starts: the log of what turns cost is the ledger.
  if (config.budget.dayUsd !== null && (await spentToday()) >= config.budget.dayUsd) {
    yield { type: "error", message: `Today's Hearth budget ($${config.budget.dayUsd}) is spent. It opens again tomorrow, or raise HEARTH_DAY_BUDGET_USD.` };
    return;
  }
  const abort = new AbortController();
  runs.set(runId, abort);
  let held = sessionId;
  if (held) busy.set(held, runId);
  const queue: ChatEvent[] = [];
  let wake: (() => void) | null = null;
  const push = (e: ChatEvent) => {
    queue.push(e);
    wake?.();
  };
  // The turn the harness's rules serve; ctx.tally is the run log's count for it, written as one line when the turn ends.
  const ctx: TurnCtx = { vault, autoAllow, sandboxed, push, tally: newTally({ run: runId, sessionId, autoAllow, briefing, message, nowMs: Date.now(), prevTotal: sessionId ? await previousTotal(sessionId) : 0 }) };
  const append = hearthPrompt(vault, briefing, undefined, sandboxed);
  const cwd = config.chatDir;

  // A new conversation starts on the prewarmed spare when there is one; a follow-up, or no spare, starts cold.
  const warm = !sessionId && config.prewarm ? await claimSpare({ prompt: message, cwd, model, append, ctx, signal: abort.signal }) : null;
  ctx.tally = { ...ctx.tally, warm: !!warm };
  // A cold start reads Claude Code's "needs sign-in" note: a stale Beeper flag there would keep this turn from trying Beeper at all.
  if (!warm && config.beeper.enabled()) await clearSignInFlag();
  const q: Query =
    warm ??
    query({
      prompt: message,
      options: {
        ...sharedOptions(vault, sandboxed, () => ctx),
        cwd,
        resume: sessionId,
        model,
        abortController: abort,
        mcpServers,
        systemPrompt: { type: "preset", preset: "claude_code", append },
      },
    });

  // Drain the SDK stream into the queue so permission prompts (raised mid-stream) interleave in order.
  const pump = (async () => {
    let end: { stopped?: boolean; error?: string } | undefined;
    try {
      for await (const m of q) {
        ctx.tally = tallyMessage(ctx.tally, m);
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
          push({ type: "done", costUsd: m.total_cost_usd, isError: m.is_error || m.subtype !== "success", result: endWords(m.subtype) });
        }
      }
    } catch (e) {
      // The SDK throws once more after an error result (a budget or step limit); that result already told the page and the log why.
      if (ctx.tally.result && !abort.signal.aborted) return;
      end = abort.signal.aborted ? { stopped: true } : { error: (e as Error).message };
      push(abort.signal.aborted ? { type: "status", text: "stopped" } : { type: "error", message: (e as Error).message });
    } finally {
      void appendRun(runLine(ctx.tally, Date.now(), end ?? (abort.signal.aborted ? { stopped: true } : undefined)));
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
