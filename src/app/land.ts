import { today as todayIs, daysBetween, type IsoDate } from "../shared/dates";
import { md } from "../shared/markdown";
import { sectionText } from "../shared/note";
import { noteName, PATHS } from "../vault/layout";
import type { Vault } from "../vault/vault";
import { latestCrossing } from "../land/crossing";
import { baseOf, nearEvents, rankProjects } from "../land/baldio";
import { openDraftText, sentDates, threadSections } from "../conversations/thread";
import { landPeople } from "../land/people";
import { baldioData, loadBaldioWatch, loadLandPeople, loadLatestBrief, loadLedger, loadNorthStars, loadSeason } from "../land/land-repository";
import { season } from "../land/season";
import { northStars } from "../land/stars";
import type { Act } from "../land/act";

// Query service for the Land screen: the way back to the land, read from what the skills already keep.
// The one act and the north stars come first, then the season, then the step, then the five threads, then the people near the land, then what is near the land (Baldio) and what moved in the network.

const BRIEF_LINES = 10;

const actView = (a: Act | null, today: IsoDate) => a && { html: md(a.text), by: a.by, late: !!a.by && a.by < today, star: a.star, moved: a.moved };

export async function landScreen(vault: Vault, today: IsoDate = todayIs(), fresh = false) {
  const [ledger, watch, brief, people, seasonNote, starsNote] = await Promise.all([loadLedger(vault), loadBaldioWatch(vault), loadLatestBrief(vault), loadLandPeople(vault), loadSeason(vault), loadNorthStars(vault)]);
  const mine = season(seasonNote, today);
  const sky = northStars(starsNote, today);
  const crossing = latestCrossing(ledger);
  const base = baseOf(watch?.frontmatter);
  const baldio = base ? await baldioData(Date.now(), fresh) : null;

  // Each person's draft stays in their conversation file; the card only shows it.
  const near = landPeople(sectionText(people, /^People$/i)).filter((p) => p.status !== "resting");
  const list = await Promise.all(
    near.map(async (p) => {
      const file = (await vault.text(`${PATHS.conversations}/${p.name}.md`)) ?? "";
      // A message recorded as sent moves the card on by itself; the note's own word wins otherwise.
      const status = p.status === "new" && sentDates(threadSections(file)).length ? ("written" as const) : p.status;
      return { ...p, status, draft: openDraftText(file) };
    }),
  );

  const changed = brief ? sectionText(brief.note, /^Changed since/i) : "";
  return {
    season: mine && {
      ...mine,
      mine: mine.mine.map((x) => md(x)),
      act: actView(mine.act, today),
      note: noteName(PATHS.mySeason),
    },
    stars: sky && {
      ...sky,
      stars: sky.stars.map((s) => ({ ...s, now: md(s.now), next: md(s.next) })),
      aloud: actView(sky.aloud, today),
      note: noteName(PATHS.northStars),
      quietHtml: md(sky.quietText),
    },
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
    people: people && {
      note: noteName(PATHS.landPeople),
      act: md(sectionText(people, /^First act/i)),
      list,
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
