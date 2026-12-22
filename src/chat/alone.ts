import { tmpdir } from "node:os";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { appendAlone } from "./run-log-repository";
import type { AloneLine } from "./usage";

// A Claude session with no tools, for Hearth's own loops (the night, the morning): text in, text out. It reads no
// settings or skills, runs from a temp folder and is not kept as a chat, so it never shows in the history.

export type Alone = { text: string; model: string | null; costUsd: number | null };

export async function thinkAlone(o: { kind: AloneLine["kind"]; system: string; prompt: string; model: string; budgetUsd: number }): Promise<Alone> {
  const at = new Date().toISOString();
  let text = "", costUsd: number | null = null, model: string | null = null, failed = "";
  for await (const m of query({
    prompt: o.prompt,
    options: {
      systemPrompt: o.system,
      tools: [],
      canUseTool: async () => ({ behavior: "deny", message: "This session has no tools." }),
      model: o.model,
      maxBudgetUsd: o.budgetUsd,
      maxTurns: 2,
      persistSession: false,
      settingSources: [],
      cwd: tmpdir(),
    },
  })) {
    if (m.type === "system" && m.subtype === "init") model = m.model;
    if (m.type === "result") {
      costUsd = m.total_cost_usd ?? null;
      // Logged here, so a run that failed after spending still counts.
      await appendAlone({ at, kind: o.kind, model, costUsd });
      if (m.subtype === "success" && !m.is_error) text = m.result;
      else failed = m.subtype;
    }
  }
  if (!text.trim()) throw new Error(`the session did not finish: ${failed || "no text"}`);
  return { text, model, costUsd };
}
