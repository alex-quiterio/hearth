import { sessions } from "../chat/history";
import { usageNow } from "../chat/run-log-repository";

// The Usage panel's read model: the logs' numbers, with the heaviest chats named as History names them.

export async function usagePanel(session: string | null) {
  const [u, past] = await Promise.all([usageNow(session), sessions().catch(() => [])]);
  const titles = new Map(past.map((s) => [s.id, s.title]));
  return { ...u, heaviest: u.heaviest.map((h) => ({ title: titles.get(h.session) ?? null, costUsd: h.costUsd })) };
}
