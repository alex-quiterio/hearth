import { today as todayIs } from "../shared/dates";
import { PATHS, noteName } from "../vault/layout";
import type { Vault } from "../vault/vault";
import { briefing, crossingStep } from "./briefing";
import { loadHearthConfig } from "./hearth-repository";

/** The newest monthly crossing note (`Crossing YYYY-MM.md`), parsed into its agreed step. */
async function latestCrossing(vault: Vault) {
  const files = (await vault.files(PATHS.projectsDir, /^Crossing \d{4}-\d{2}\.md$/)).sort();
  const last = files.at(-1);
  if (!last) return null;
  const rel = `${PATHS.projectsDir}/${last}`;
  return crossingStep(noteName(rel), await vault.note(rel));
}

/** The chat's briefing for this turn, read fresh from the vault. `lately` comes from the chat's own session record. */
export async function loadBriefing(vault: Vault, { today = todayIs(), lately = "", reach = "", held = "", dreamed = "", morning = "" }: { today?: string; lately?: string; reach?: string; held?: string; dreamed?: string; morning?: string } = {}) {
  const [home, principles, hearth, crossing] = await Promise.all([
    vault.text(PATHS.home),
    vault.note(PATHS.principles),
    loadHearthConfig(vault),
    latestCrossing(vault).catch(() => null),
  ]);
  return briefing({ home, principles: principles?.body ?? null, hearth, today, crossing, lately, reach, held, dreamed, morning });
}
