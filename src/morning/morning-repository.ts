import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { config } from "../config";
import { thinkAlone } from "../chat/alone";
import { draftsWaiting, todayPicks } from "../app/dashboard";
import { recentDreams } from "../dream/dream-repository";
import { dreamLines } from "../dream/dream";
import { promiseLines } from "../hearth/briefing";
import { loadHearthConfig } from "../hearth/hearth-repository";
import { addDays, dateOf, today as todayIs, type IsoDate } from "../shared/dates";
import { PATHS } from "../vault/layout";
import { everyone } from "../kin/kin-map";
import { identity } from "../kin/person";
import { loadKinMap } from "../kin/kin-map-repository";
import { afterWriteBetween, beeperOn } from "../talk/talk-service";
import type { AfterWrite } from "../talk/talk";
import type { Vault } from "../vault/vault";
import { MORNING_PEOPLE, MORNING_SYSTEM, morningNote, morningPrompt, quietMorning, tail, type MorningInputs } from "./morning";

// Gathering the morning from Hearth's own read model, running it, and keeping the page in config.morning.dir,
// outside the repo and the vault. Nothing is sent and nothing in the vault changes.

export const morningFile = (day: IsoDate) => join(config.morning.dir, `${day}.md`);

export async function gatherMorning(vault: Vault, day = todayIs()): Promise<MorningInputs> {
  const [picks, hearth, drafts, dreamt] = await Promise.all([
    todayPicks(vault, day).catch(() => []),
    loadHearthConfig(vault),
    draftsWaiting(vault, day).catch(() => []),
    recentDreams(2, day).catch(() => []),
  ]);
  const people = await Promise.all(
    picks.slice(0, MORNING_PEOPLE).map(async (p) => {
      const text = await vault.text(`${PATHS.conversations}/${p.name}.md`).catch(() => null);
      return { name: p.name, ring: p.ring, why: p.why.map((r) => r.text), thread: text ? tail(text) : null };
    }),
  );
  const soon = addDays(day, 3);
  const watch = hearth.watch
    .filter((w) => typeof w?.name === "string" && dateOf(w.until) && dateOf(w.until)! >= day && dateOf(w.until)! <= soon)
    .map((w) => `${w.name} · ${w.why ?? ""} · until ${dateOf(w.until)}`);
  return {
    day,
    people,
    promises: hearth.exists ? promiseLines(hearth.promises ?? [], day).slice(0, 5) : [],
    watch,
    drafts: drafts.slice(0, 5).map((d) => `${d.name}: ${d.title} (${d.date})`),
    proposals: dreamLines(dreamt),
  };
}

export type MorningOutcome = { day: IsoDate; file: string | null; people: number; costUsd: number | null; skipped?: string };

/** Prepare today's page. A morning with nothing in it is skipped without a call. */
export async function prepareMorning(vault: Vault, day = todayIs()): Promise<MorningOutcome> {
  const inputs = await gatherMorning(vault, day);
  if (quietMorning(inputs)) return { day, file: null, people: 0, costUsd: null, skipped: "nothing for today" };
  const r = await thinkAlone({ kind: "morning", system: MORNING_SYSTEM, prompt: morningPrompt(inputs), model: config.morning.model, budgetUsd: config.morning.budgetUsd });
  const file = morningFile(day);
  await mkdir(config.morning.dir, { recursive: true });
  await Bun.write(file, morningNote({ day, body: r.text, model: r.model, people: inputs.people.length }));
  return { day, file, people: inputs.people.length, costUsd: r.costUsd };
}

/** Today's page, or null. */
export const morningToday = async (day = todayIs()) => {
  const f = Bun.file(morningFile(day));
  return (await f.exists()) ? f.text() : null;
};

/** For the people on a morning page: what went out to them on Beeper that day, and what came back. Empty with Beeper off. */
export async function afterMorning(vault: Vault, day: IsoDate, names: string[]): Promise<Record<string, AfterWrite>> {
  if (!names.length || !beeperOn()) return {};
  const kin = everyone(await loadKinMap(vault)).map(identity);
  const r = afterWriteBetween(names, kin, new Date(`${day}T00:00`).getTime(), new Date(`${addDays(day, 1)}T00:00`).getTime());
  return "error" in r ? {} : r;
}
