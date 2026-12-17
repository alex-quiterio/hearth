import { today as todayIs } from "../shared/dates";
import { PATHS } from "../vault/layout";
import type { Vault } from "../vault/vault";
import { briefing } from "./briefing";
import { loadHearthConfig } from "./hearth-repository";

/** The chat's briefing for this turn, read fresh from the vault. */
export async function loadBriefing(vault: Vault, today = todayIs()) {
  const [home, principles, hearth] = await Promise.all([vault.text(PATHS.home), vault.note(PATHS.principles), loadHearthConfig(vault)]);
  return briefing({ home, principles: principles?.body ?? null, hearth, today });
}
