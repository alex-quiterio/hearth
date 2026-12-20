import { addDays, today as todayIs } from "../shared/dates";
import type { Vault } from "../vault/vault";
import { dreamDue } from "./dream";
import { dream, dreamFile } from "./dream-repository";

// Once a day after config.dream.at, Hearth dreams about the day before. Tried once a day, whatever happens.
export function startDreamer(vault: Vault, at: string, everyMs = 60_000) {
  let triedOn: string | null = null;
  async function tick(now = new Date()) {
    const yesterday = addDays(todayIs(), -1);
    if (!dreamDue(now, at, triedOn, await Bun.file(dreamFile(yesterday)).exists())) return;
    triedOn = todayIs();
    const out = await dream(vault, yesterday);
    console.log(`dream ${out.day}: ${out.skipped ?? `${out.proposals} proposals from ${out.chats} chats, about ${out.costUsd?.toFixed(2) ?? "?"} dollars`}`);
  }
  const timer = setInterval(() => tick().catch((e) => console.warn("dream failed", e)), everyMs);
  return { tick, stop: () => clearInterval(timer) };
}
