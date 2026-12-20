import { mkdir, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { config } from "../config";
import { sessions, transcript } from "../chat/history";
import { lines as runLines } from "../chat/run-log-repository";
import { addDays, iso, today as todayIs, type IsoDate } from "../shared/dates";
import { PATHS } from "../vault/layout";
import type { Vault } from "../vault/vault";
import { DREAM_SYSTEM, dreamNote, dreamPrompt, openProposals, settleProposal, type DreamChat, type DreamInputs } from "./dream";

// Gathering a day for the dream, running it, and keeping the notes, in config.dream.dir: outside the repo and the
// vault (the vault keeps its two writes). The dreaming session has no tools and is not kept as a chat.

const dayOf = (ms: number | string) => iso(new Date(ms));
const hhmm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);

async function sessionRecords(): Promise<Record<string, { touched?: string[]; open?: string }>> {
  try {
    return await Bun.file(config.sessionsFile).json();
  } catch {
    return {};
  }
}

/** Everything the dream reads about one day: the run log's lines, the chats that moved that day, the principles. */
export async function gatherDay(vault: Vault, day: IsoDate): Promise<DreamInputs> {
  const [runs, past, records, principles] = await Promise.all([runLines(), sessions(), sessionRecords(), vault.note(PATHS.principles)]);
  const chats: DreamChat[] = [];
  for (const s of past.filter((s) => dayOf(s.lastModified) === day).reverse()) {
    const lines = await transcript(s.id).catch(() => []);
    if (!lines.some((l) => l.kind === "user")) continue;
    const r = records[s.id];
    chats.push({ title: s.title, at: hhmm(s.lastModified), lines, wrote: (r?.touched ?? []).map((t) => t.split("/").pop()!.replace(/\.md$/, "")), open: r?.open });
  }
  return { day, runs: runs.filter((r) => dayOf(r.at) === day), chats, principles: principles?.body ?? null };
}

export const dreamFile = (day: IsoDate) => join(config.dream.dir, `${day}.md`);

export type DreamOutcome = { day: IsoDate; file: string | null; chats: number; turns: number; proposals: number; costUsd: number | null; skipped?: string };

/** Dream about one day and keep the note. A day with no chats is skipped without a call. */
export async function dream(vault: Vault, day = addDays(todayIs(), -1)): Promise<DreamOutcome> {
  const inputs = await gatherDay(vault, day);
  const base = { day, chats: inputs.chats.length, turns: inputs.runs.length };
  if (!inputs.chats.length) return { ...base, file: null, proposals: 0, costUsd: null, skipped: "no chats that day" };
  let body = "", cost: number | null = null, model: string | null = null, failed = "";
  for await (const m of query({
    prompt: dreamPrompt(inputs),
    options: {
      systemPrompt: DREAM_SYSTEM,
      tools: [],
      canUseTool: async () => ({ behavior: "deny", message: "The dream has no tools." }),
      model: config.dream.model,
      maxBudgetUsd: config.dream.budgetUsd,
      maxTurns: 2,
      persistSession: false,
      settingSources: [],
      cwd: tmpdir(),
    },
  })) {
    if (m.type === "system" && m.subtype === "init") model = m.model;
    if (m.type === "result") {
      cost = m.total_cost_usd ?? null;
      if (m.subtype === "success" && !m.is_error) body = m.result;
      else failed = m.subtype;
    }
  }
  if (!body.trim()) throw new Error(`the dream did not finish: ${failed || "no text"}`);
  const file = dreamFile(day);
  await mkdir(config.dream.dir, { recursive: true });
  await Bun.write(file, dreamNote({ day, body, model, chats: base.chats, turns: base.turns }));
  return { ...base, file, proposals: openProposals(body).length, costUsd: cost };
}

/** The newest dream note within `days`, with its open proposals, or null. */
export async function latestDream(days = 7, today = todayIs()): Promise<{ day: IsoDate; file: string; proposals: string[] } | null> {
  const names = await readdir(config.dream.dir).catch(() => [] as string[]);
  const day = names.filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).map((n) => n.slice(0, 10)).sort().at(-1);
  if (!day || day < addDays(today, -days)) return null;
  const file = dreamFile(day);
  return { day, file, proposals: openProposals(await Bun.file(file).text()) };
}

/** Tick a proposal in the latest dream note, on Alex's word in a chat. */
export async function settleDream(piece: string, taken: boolean): Promise<string> {
  const d = await latestDream(30);
  if (!d) throw new Error("there is no recent dream note");
  const before = await Bun.file(d.file).text();
  await Bun.write(d.file, settleProposal(before, piece, taken));
  return `${taken ? "taken" : "declined"}: ticked in the dream of ${d.day}`;
}
