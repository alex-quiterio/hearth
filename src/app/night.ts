import { recentDreams } from "../dream/dream-repository";
import { noticed, proposals, type Proposal } from "../dream/dream";
import { afterMorning, morningToday } from "../morning/morning-repository";
import type { AfterWrite } from "../talk/talk";
import type { Vault } from "../vault/vault";
import { morningBriefing, morningSpent, morningWithout, parseMorning, type MorningPage } from "../morning/morning";
import { asideNames } from "../tending/set-aside";
import { loadAsides } from "../tending/set-aside-repository";
import { today as todayIs, type IsoDate } from "../shared/dates";

// The dashboard's "Before the day": this morning's page and the recent nights' proposals, as data for the page.

export type NightView = {
  /** after: per person on the page, what went out to them on Beeper today and what came back. */
  morning: (MorningPage & { day: IsoDate; after: Record<string, AfterWrite> }) | null;
  /** Newest night first; a night shows while it still has an open proposal. */
  nights: { day: IsoDate; noticed: string[]; proposals: Proposal[] }[];
};

/** This morning's page as it stands now: less anyone Alex has set aside since it was written. Null when there is none. */
export async function morningForToday(today = todayIs()): Promise<string | null> {
  const [page, asides] = await Promise.all([morningToday(today).catch(() => null), loadAsides().catch(() => [])]);
  return page ? morningWithout(page, asideNames(asides, today)) : null;
}

/** What went out to the page's people today, and what came back. Empty when Beeper is off or cannot be read. */
const afterFor = (vault: Vault, page: MorningPage, today: IsoDate): Promise<Record<string, AfterWrite>> =>
  afterMorning(vault, today, page.people.map((p) => p.name)).catch(() => ({}));

/** This morning's page for the chat's briefing: a first line is gone once Alex has written to that person. */
export async function morningForChat(vault: Vault, today = todayIs()): Promise<string> {
  const page = await morningForToday(today);
  return page ? morningBriefing(morningSpent(page, await afterFor(vault, parseMorning(page), today))) : "";
}

export async function nightView(vault: Vault | null, today = todayIs()): Promise<NightView> {
  const [page, dreams] = await Promise.all([morningForToday(today), recentDreams(7, today).catch(() => [])]);
  const parsed = page ? parseMorning(page) : null;
  const after = parsed && vault ? await afterFor(vault, parsed, today) : {};
  return {
    morning: parsed ? { day: today, ...parsed, after } : null,
    nights: dreams.filter((d) => d.proposals.length).map((d) => ({ day: d.day, noticed: noticed(d.note), proposals: proposals(d.note) })),
  };
}
