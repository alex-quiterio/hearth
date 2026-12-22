import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { thinkAlone } from "../chat/alone";
import { config } from "../config";
import { sessions, transcript } from "../chat/history";
import { lines as runLines } from "../chat/run-log-repository";
import { addDays, iso, today as todayIs, type IsoDate } from "../shared/dates";
import { PATHS } from "../vault/layout";
import { afterMorning, morningFile } from "../morning/morning-repository";
import { parseMorning } from "../morning/morning";
import type { Vault } from "../vault/vault";
import { DREAM_SYSTEM, PAST_DAYS, dreamNote, dreamPrompt, openProposals, proposals, settleAt, settleProposal, type DreamChat, type DreamInputs } from "./dream";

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
  // What became of the earlier nights' proposals, so tonight neither repeats nor revives what Alex decided.
  const decided = (await recentDreams(PAST_DAYS, day).catch(() => []))
    .filter((n) => n.day < day)
    .flatMap((n) => proposals(n.note).map((p) => ({ day: n.day, state: p.state, kind: p.kind, change: p.change })));
  const unsent = await unsentLines(vault, day).catch(() => []);
  const logSince = runs.length ? runs.map((r) => dayOf(r.at)).reduce((a, b) => (b < a ? b : a)) : null;
  return { day, runs: runs.filter((r) => dayOf(r.at) === day), chats, principles: principles?.body ?? null, past: decided, logSince, unsent };
}

/** The people that day's morning page drafted a first line for, with nothing sent to them on Beeper that day. */
async function unsentLines(vault: Vault, day: IsoDate): Promise<string[]> {
  const f = Bun.file(morningFile(day));
  if (!(await f.exists())) return [];
  const drafted = parseMorning(await f.text()).people.filter((p) => p.draft).map((p) => p.name);
  const after = await afterMorning(vault, day, drafted);
  // With Beeper off there is nothing to tell: an empty answer is not "unsent".
  return Object.keys(after).length ? drafted.filter((n) => after[n]?.sentAt == null) : [];
}

export const dreamFile = (day: IsoDate) => join(config.dream.dir, `${day}.md`);

export type DreamOutcome = { day: IsoDate; file: string | null; chats: number; turns: number; proposals: number; costUsd: number | null; skipped?: string };

/** Dream about one day and keep the note. A day with no chats is skipped without a call. */
export async function dream(vault: Vault, day = addDays(todayIs(), -1)): Promise<DreamOutcome> {
  const inputs = await gatherDay(vault, day);
  const base = { day, chats: inputs.chats.length, turns: inputs.runs.length };
  if (!inputs.chats.length) return { ...base, file: null, proposals: 0, costUsd: null, skipped: "no chats that day" };
  const { text: body, model, costUsd: cost } = await thinkAlone({ kind: "night", system: DREAM_SYSTEM, prompt: dreamPrompt(inputs), model: config.dream.model, budgetUsd: config.dream.budgetUsd });
  const file = dreamFile(day);
  await mkdir(config.dream.dir, { recursive: true });
  await Bun.write(file, dreamNote({ day, body, model, chats: base.chats, turns: base.turns }));
  return { ...base, file, proposals: openProposals(body).length, costUsd: cost };
}

/** Days that may still be dreamed about, oldest first: the `back` days before today. */
const daysBack = (today: IsoDate, back: number) => Array.from({ length: back }, (_, i) => addDays(today, -(back - i)));

/** Dream about every recent day that has no note yet, oldest first, so a day Hearth was off is not lost.
 *  Days with no chats cost nothing; a day that fails is left for the next try. */
export async function dreamMissed(vault: Vault, today = todayIs(), back = config.dream.catchUpDays): Promise<DreamOutcome[]> {
  const out: DreamOutcome[] = [];
  for (const day of daysBack(today, back)) {
    if (await Bun.file(dreamFile(day)).exists()) continue;
    out.push(await dream(vault, day).catch((e) => ({ day, file: null, chats: 0, turns: 0, proposals: 0, costUsd: null, skipped: `failed: ${e.message}` })));
  }
  return out;
}

export type Night = { day: IsoDate; file: string; note: string; proposals: string[] };

/** The dream notes of the last `days`, newest first, each with its open proposals. */
export async function recentDreams(days = 7, today = todayIs()): Promise<Night[]> {
  const names = await readdir(config.dream.dir).catch(() => [] as string[]);
  const recent = names.filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).map((n) => n.slice(0, 10)).filter((d) => d >= addDays(today, -days)).sort().reverse();
  return Promise.all(
    recent.map(async (day) => {
      const file = dreamFile(day), note = await Bun.file(file).text();
      return { day, file, note, proposals: openProposals(note) };
    }),
  );
}

/** Tick a proposal in the recent dreams, found by a piece of its text, on Alex's word in a chat. */
export async function settleDream(piece: string, taken: boolean): Promise<string> {
  const nights = (await recentDreams(30)).filter((n) => n.proposals.some((p) => p.toLowerCase().includes(piece.trim().toLowerCase())));
  if (!nights.length) throw new Error(`no open proposal mentions "${piece}"`);
  if (nights.length > 1) throw new Error(`"${piece}" matches proposals from several nights; use more of its words`);
  const n = nights[0]!;
  await Bun.write(n.file, settleProposal(n.note, piece, taken));
  return `${taken ? "taken" : "declined"}: ticked in the dream of ${n.day}`;
}

/** Tick the proposal on a given line of a given night's note, from the page. */
export async function settleDreamAt(day: IsoDate, line: number, taken: boolean): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("not a day");
  const f = Bun.file(dreamFile(day));
  if (!(await f.exists())) throw new Error(`there is no dream for ${day}`);
  await Bun.write(dreamFile(day), settleAt(await f.text(), line, taken));
}
