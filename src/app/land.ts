import { today as todayIs, daysBetween, type IsoDate } from "../shared/dates";
import { md } from "../shared/markdown";
import { sectionText } from "../shared/note";
import { noteName, PATHS } from "../vault/layout";
import type { Vault } from "../vault/vault";
import { latestCrossing } from "../land/crossing";
import { baseOf, nearEvents, rankProjects } from "../land/baldio";
import { baldioData, loadBaldioWatch, loadLatestBrief, loadLedger } from "../land/land-repository";

// Query service for the Land screen: the way back to the land, read from what the skills already keep.
// The step comes first, then the five threads, then what is near the land (Baldio) and what moved in the network.

const BRIEF_LINES = 10;

export async function landScreen(vault: Vault, today: IsoDate = todayIs(), fresh = false) {
  const [ledger, watch, brief] = await Promise.all([loadLedger(vault), loadBaldioWatch(vault), loadLatestBrief(vault)]);
  const crossing = latestCrossing(ledger);
  const base = baseOf(watch?.frontmatter);
  const baldio = base ? await baldioData(Date.now(), fresh) : null;

  const changed = brief ? sectionText(brief.note, /^Changed since/i) : "";
  return {
    crossing: crossing && {
      ...crossing,
      stepHtml: crossing.step ? md(crossing.step) : "",
      /** Days until the step is checked; negative once the day has passed. */
      checkIn: crossing.check ? daysBetween(today, crossing.check) : null,
      ledger: noteName(PATHS.crossingLedger),
    },
    near: {
      watch: watch ? noteName(PATHS.baldioWatch) : null,
      base: base?.label ?? null,
      projects: base && baldio ? rankProjects(baldio.projects, base) : [],
      events: base && baldio ? nearEvents(baldio.events, base, today) : [],
      count: baldio?.projects.length ?? 0,
      pulled: baldio?.at ?? null,
      stale: baldio?.stale ?? null,
    },
    brief: brief && {
      name: brief.name,
      date: brief.date,
      html: changed ? md(changed.split("\n").slice(0, BRIEF_LINES).join("\n")) : "",
      more: changed.split("\n").length > BRIEF_LINES,
    },
    today,
  };
}

export type LandScreen = Awaited<ReturnType<typeof landScreen>>;
