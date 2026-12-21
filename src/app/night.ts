import { recentDreams } from "../dream/dream-repository";
import { noticed, proposals, type Proposal } from "../dream/dream";
import { morningToday } from "../morning/morning-repository";
import { morningWithout, parseMorning, type MorningPage } from "../morning/morning";
import { asideNames } from "../tending/set-aside";
import { loadAsides } from "../tending/set-aside-repository";
import { today as todayIs, type IsoDate } from "../shared/dates";

// The dashboard's "Before the day": this morning's page and the recent nights' proposals, as data for the page.

export type NightView = {
  morning: (MorningPage & { day: IsoDate }) | null;
  /** Newest night first; a night shows while it still has an open proposal. */
  nights: { day: IsoDate; noticed: string[]; proposals: Proposal[] }[];
};

/** This morning's page as it stands now: less anyone Alex has set aside since it was written. Null when there is none. */
export async function morningForToday(today = todayIs()): Promise<string | null> {
  const [page, asides] = await Promise.all([morningToday(today).catch(() => null), loadAsides().catch(() => [])]);
  return page ? morningWithout(page, asideNames(asides, today)) : null;
}

export async function nightView(today = todayIs()): Promise<NightView> {
  const [page, dreams] = await Promise.all([morningForToday(today), recentDreams(7, today).catch(() => [])]);
  return {
    morning: page ? { day: today, ...parseMorning(page) } : null,
    nights: dreams.filter((d) => d.proposals.length).map((d) => ({ day: d.day, noticed: noticed(d.note), proposals: proposals(d.note) })),
  };
}
