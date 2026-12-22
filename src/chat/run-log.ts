// One line per chat turn, so the harness can be measured: which model, how long, what it cost,
// how much of the prompt came from the cache, which tools ran, what was asked, denied or blocked.
// Never message text, tool inputs, note content or names: only counts, tool names, skill names and ids.
// Pure: the tally is built from SDK messages and harness events, and turned into a line at the end.

export type Outcome = "success" | "stopped" | "error" | (string & {});

export type RunLine = {
  /** ISO time the turn started. */
  at: string;
  session: string | null;
  run: string;
  model: string | null;
  /** A follow-up in an existing conversation. */
  resumed: boolean;
  /** Started on a prewarmed spare process instead of a cold one. */
  warm: boolean;
  autoAllow: string;
  ms: number;
  /** Time to the first token, as the SDK measured it; null when it did not say. */
  ttftMs: number | null;
  /** Model round-trips inside this turn. */
  steps: number;
  /** The SDK's running total for the whole conversation, not this turn. */
  costTotalUsd: number | null;
  /** This turn's own cost: the running total less the conversation's previous one. Null when the previous one is not known. */
  costUsd: number | null;
  /** This turn's main loop, in tokens. */
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  /** Size and fingerprint of this turn's briefing: a changed hash between two turns of one session means the system prompt changed. */
  briefing: { chars: number; hash: string };
  /** Tool calls by name; a skill Claude opened counts as "Skill:<name>", one Alex started with a slash command as "Slash:<name>". */
  tools: Record<string, number>;
  cards: { asked: number; allowed: number; denied: number };
  /** PreToolUse asks for the diary, PostToolUse blocks for a vault note that no longer parses. */
  guards: { diary: number; frontmatter: number };
  outcome: Outcome;
  /** The error's kind or first words, at most 120 characters. */
  error?: string;
};

export type Tally = {
  at: string;
  startMs: number;
  run: string;
  session: string | null;
  resumed: boolean;
  warm: boolean;
  autoAllow: string;
  briefing: { chars: number; hash: string };
  model: string | null;
  tools: Record<string, number>;
  /** The command the message starts with, until the session's skill list says whether it is a skill. Never logged itself. */
  slash: string | null;
  cards: { asked: number; allowed: number; denied: number };
  guards: { diary: number; frontmatter: number };
  /** The conversation's running total before this turn, from its last line; null for a follow-up whose last line is not known. */
  prevTotal: number | null;
  result: null | {
    subtype: string;
    isError: boolean;
    steps: number;
    costTotalUsd: number;
    ttftMs: number | null;
    tokens: RunLine["tokens"];
    errors: string[];
  };
};

/** A short, stable fingerprint (FNV-1a, 32 bits): enough to tell two briefings apart, useless for reading one back. */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** The name of the slash command a message starts with, or null. Only the name, never the words after it. */
export const slashName = (message: string): string | null => message.match(/^\s*\/([\w:.-]{1,80})(?=\s|$)/)?.[1] ?? null;

export function newTally(o: { run: string; sessionId?: string; autoAllow: string; briefing: string; nowMs: number; prevTotal?: number | null; message?: string }): Tally {
  return {
    at: new Date(o.nowMs).toISOString(),
    startMs: o.nowMs,
    run: o.run,
    session: o.sessionId ?? null,
    resumed: !!o.sessionId,
    warm: false,
    autoAllow: o.autoAllow,
    briefing: { chars: o.briefing.length, hash: fingerprint(o.briefing) },
    model: null,
    tools: {},
    slash: slashName(o.message ?? ""),
    cards: { asked: 0, allowed: 0, denied: 0 },
    guards: { diary: 0, frontmatter: 0 },
    // A new conversation starts from nothing.
    prevTotal: o.sessionId ? (o.prevTotal ?? null) : 0,
    result: null,
  };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** The name a tool call is counted under: its tool name, or Skill:<skill> for a skill. */
export function toolKey(name: string, input: unknown): string {
  if (name !== "Skill") return name;
  const skill = input && typeof input === "object" ? (input as Record<string, unknown>).skill : undefined;
  return typeof skill === "string" && /^[\w:.-]{1,80}$/.test(skill) ? `Skill:${skill}` : "Skill";
}

/** The tally after one SDK message. Messages from subagents (parent_tool_use_id set) are not the main loop and are skipped. */
export function tallyMessage(t: Tally, m: any): Tally {
  if (!m || typeof m !== "object") return t;
  if (m.type === "system" && m.subtype === "init") {
    // A slash command loads its skill without a tool call, so it is counted here, once, and only if the session lists it as a skill.
    const typed = t.slash && Array.isArray(m.skills) && m.skills.includes(t.slash) ? `Slash:${t.slash}` : null;
    return {
      ...t,
      session: t.session ?? m.session_id ?? null,
      model: typeof m.model === "string" ? m.model : t.model,
      slash: null,
      tools: typed ? { ...t.tools, [typed]: (t.tools[typed] ?? 0) + 1 } : t.tools,
    };
  }
  if (m.type === "assistant" && !m.parent_tool_use_id) {
    const tools = { ...t.tools };
    for (const b of m.message?.content ?? []) if (b?.type === "tool_use" && typeof b.name === "string") tools[toolKey(b.name, b.input)] = (tools[toolKey(b.name, b.input)] ?? 0) + 1;
    return { ...t, tools };
  }
  if (m.type === "result") {
    const u = m.usage ?? {};
    return {
      ...t,
      result: {
        subtype: String(m.subtype ?? "unknown"),
        isError: !!m.is_error,
        steps: num(m.num_turns),
        costTotalUsd: num(m.total_cost_usd),
        ttftMs: typeof m.ttft_ms === "number" ? m.ttft_ms : null,
        tokens: { input: num(u.input_tokens), output: num(u.output_tokens), cacheRead: num(u.cache_read_input_tokens), cacheWrite: num(u.cache_creation_input_tokens) },
        errors: Array.isArray(m.errors) ? m.errors.filter((e: unknown) => typeof e === "string") : [],
      },
    };
  }
  return t;
}

export type HarnessEvent = "card-asked" | "card-allowed" | "card-denied" | "guard-diary" | "guard-frontmatter";

/** The tally after something the harness itself did. */
export function tallyEvent(t: Tally, e: HarnessEvent): Tally {
  switch (e) {
    case "card-asked":
      return { ...t, cards: { ...t.cards, asked: t.cards.asked + 1 } };
    case "card-allowed":
      return { ...t, cards: { ...t.cards, allowed: t.cards.allowed + 1 } };
    case "card-denied":
      return { ...t, cards: { ...t.cards, denied: t.cards.denied + 1 } };
    case "guard-diary":
      return { ...t, guards: { ...t.guards, diary: t.guards.diary + 1 } };
    case "guard-frontmatter":
      return { ...t, guards: { ...t.guards, frontmatter: t.guards.frontmatter + 1 } };
  }
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** The conversation's running total on its last line, or null when it has none. Lines in the order they were written. */
export function lastTotal(lines: Pick<RunLine, "session" | "costTotalUsd">[], session: string): number | null {
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i]!.session === session && typeof lines[i]!.costTotalUsd === "number") return lines[i]!.costTotalUsd;
  return null;
}

/** What turns cost on one local day, summed from their own costs. dayOf turns an ISO time into the local YYYY-MM-DD. */
export function spentOn(lines: Pick<RunLine, "at" | "costUsd">[], day: string, dayOf: (at: string) => string): number {
  return round(lines.reduce((sum, l) => sum + (typeof l.costUsd === "number" && dayOf(l.at) === day ? l.costUsd : 0), 0));
}

/** Only the kind of an error: a status code or the first few words, never long enough to carry a message's text. */
export const errorKind = (message: string) => message.replace(/\s+/g, " ").trim().slice(0, 120);

/** The line for a finished turn. end says how the stream ended when there was no result: stopped by Alex, or an error. */
export function runLine(t: Tally, nowMs: number, end?: { stopped?: boolean; error?: string }): RunLine {
  const r = t.result;
  const outcome: Outcome = end?.stopped ? "stopped" : end?.error ? "error" : r ? (r.subtype === "success" && !r.isError ? "success" : r.subtype) : "error";
  const error = end?.error ? errorKind(end.error) : r && outcome !== "success" && r.errors.length ? errorKind(r.errors[0]!) : undefined;
  return {
    at: t.at,
    session: t.session,
    run: t.run,
    model: t.model,
    resumed: t.resumed,
    warm: t.warm,
    autoAllow: t.autoAllow,
    ms: Math.max(0, nowMs - t.startMs),
    ttftMs: r?.ttftMs ?? null,
    steps: r?.steps ?? 0,
    costTotalUsd: r ? r.costTotalUsd : null,
    costUsd: r && t.prevTotal !== null ? Math.max(0, round(r.costTotalUsd - t.prevTotal)) : null,
    tokens: r?.tokens ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    briefing: t.briefing,
    tools: t.tools,
    cards: t.cards,
    guards: t.guards,
    outcome,
    ...(error ? { error } : {}),
  };
}
