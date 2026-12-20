import { prewarm, type McpServerConfig, type Query, type SpareProcess } from "@anthropic-ai/claude-agent-sdk";
import { config } from "../config";
import { sharedOptions, type TurnCtx } from "./harness";
import { clearSignInFlag } from "./sign-in-flag-repository";

// One Claude Code process started ahead of time (the SDK's prewarm, alpha), so a new conversation skips
// the start-up: process, plugins, skills, MCP handshakes. Only a new conversation can claim it: a follow-up
// resumes its session the usual way. A spare built with old plugins goes stale, so it is replaced every
// REFRESH. When anything about a claim fails, the turn starts the usual way and nothing is lost.

const REFRESH = 20 * 60 * 1000;
const CLAIM_TIMEOUT = 15_000;

type Parked = { spare: SpareProcess; slot: { ctx: TurnCtx | null }; at: number };
type Setup = { vault: string; sandboxed: boolean; mcpServers: () => Record<string, McpServerConfig> };

let setup: Setup | null = null;
let parked: Parked | null = null;
let starting: Promise<void> | null = null;

/** Keep one spare ready from now on. Called once, from the composition root. */
export function startSpares(s: Setup) {
  setup = s;
  refill();
  setInterval(() => {
    if (parked && Date.now() - parked.at > REFRESH) {
      const old = parked;
      parked = null;
      old.spare.close();
      refill();
    }
  }, 60_000).unref?.();
}

function refill() {
  if (!setup || parked || starting) return;
  const s = setup;
  starting = (async () => {
    const slot: Parked["slot"] = { ctx: null };
    if (config.beeper.enabled()) await clearSignInFlag();
    // A parked spare lives in its own folder; the claim moves it to Hearth's.
    const spare = await prewarm({
      options: {
        ...sharedOptions(s.vault, s.sandboxed, () => slot.ctx),
        mcpServers: s.mcpServers(),
        systemPrompt: { type: "preset", preset: "claude_code" },
      },
    });
    const p = { spare, slot, at: Date.now() };
    parked = p;
    // A spare that dies while parked is replaced, a little later so a broken setup does not spin.
    void spare.exited.then(() => {
      if (parked === p) {
        parked = null;
        setTimeout(refill, 30_000);
      }
    });
  })()
    .catch((e) => console.error(`hearth · no spare: ${(e as Error).message}`))
    .finally(() => {
      starting = null;
    });
}

const within = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("claim_timeout")), ms))]);

/** Start a new conversation on the spare, or null when there is none or it refused: then start it the usual way. */
export async function claimSpare(o: { prompt: string; cwd: string; model?: string; append: string; ctx: TurnCtx; signal: AbortSignal }): Promise<Query | null> {
  const p = parked;
  // A spare is built for one vault and one sandbox setting; a turn with others starts cold.
  if (!p || !setup || setup.vault !== o.ctx.vault || setup.sandboxed !== o.ctx.sandboxed) return null;
  parked = null;
  p.slot.ctx = o.ctx;
  let q: Query;
  try {
    q = p.spare.claim({ prompt: o.prompt, options: { cwd: o.cwd, model: o.model, permissionMode: "default", appendSystemPrompt: o.append } });
  } catch {
    p.spare.close();
    refill();
    return null;
  }
  o.signal.addEventListener("abort", () => p.spare.close(), { once: true });
  try {
    await within(p.spare.claimed, CLAIM_TIMEOUT);
  } catch (e) {
    // option_not_applied: only the model was refused, and the turn is already running on the default one.
    if (!(e as Error).message.startsWith("option_not_applied")) {
      p.spare.close();
      refill();
      return null;
    }
  }
  refill();
  return q;
}

/** Whether a spare is ready now; for the run log. */
export const spareReady = () => !!parked;
