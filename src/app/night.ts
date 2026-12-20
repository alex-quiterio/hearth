import { recentDreams } from "../dream/dream-repository";
import { noticed, proposals, type Proposal } from "../dream/dream";
import { morningToday } from "../morning/morning-repository";
import { parseMorning, type MorningPage } from "../morning/morning";
import { today as todayIs, type IsoDate } from "../shared/dates";

// The dashboard's "Before the day": this morning's page and the recent nights' proposals, as data for the page.

export type NightView = {
  morning: (MorningPage & { day: IsoDate }) | null;
  /** Newest night first; a night shows while it still has an open proposal. */
  nights: { day: IsoDate; noticed: string[]; proposals: Proposal[] }[];
};

export async function nightView(today = todayIs()): Promise<NightView> {
  const [page, dreams] = await Promise.all([morningToday(today).catch(() => null), recentDreams(7, today).catch(() => [])]);
  return {
    morning: page ? { day: today, ...parseMorning(page) } : null,
    nights: dreams.filter((d) => d.proposals.length).map((d) => ({ day: d.day, noticed: noticed(d.note), proposals: proposals(d.note) })),
  };
}
