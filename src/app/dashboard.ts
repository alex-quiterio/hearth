import { config } from "../config";
import { addDays, today as todayIs, type IsoDate } from "../shared/dates";
import { md } from "../shared/markdown";
import { PATHS, noteName } from "../vault/layout";
import type { Vault } from "../vault/vault";
import { everyone, matchPerson, woes } from "../kin/kin-map";
import { identity, type KinIdentity, type Person } from "../kin/person";
import { loadKinMap } from "../kin/kin-map-repository";
import { sectionText } from "../shared/note";
import { landPeople } from "../land/people";
import { loadLandPeople } from "../land/land-repository";
import { draftsSince, lastThread, draftsOf, type Conversation, type Draft } from "../conversations/thread";
import { loadConversations } from "../conversations/conversations-repository";
import { loadTendingBlocks } from "../tending/tending-repository";
import { growGarden, type Attention, type Chat } from "../garden/garden";
import { todayQueue } from "../garden/today";
import { asideNames, type Asides } from "../tending/set-aside";
import { loadAsides, asidesToday } from "../tending/set-aside-repository";
import { sameName } from "../shared/names";
import { excerpt, PSYCHOLOGY_SECTIONS, TERRITORY_SECTIONS } from "../inner/psyche";
import { moments, newestFirst, weekly } from "../inner/proprioception";
import { datedPractices, practiceDays, practiceEntries, practicesHeld, spellbook, spellOfDay, spellPage } from "../inner/practice";
import { gatherEmbers } from "../inner/embers";
import { openQuestions, questionFor } from "../inner/questions";
import { latestOutputs } from "../inner/outputs";
import { seasonReview } from "../inner/season-review";
import { loadExperiments, loadOutputs } from "../inner/inner-repository";
import { loadHearthConfig } from "../hearth/hearth-repository";
import { notOnMap, type PromiseItem } from "../hearth/hearth-config";
import { forecast } from "../forecast/forecast";
import { beeperOn, shifts } from "../talk/talk-service";
import { configView, emberView, excerptView, gardenView, kinView, spellPageView, tendingView } from "./views";

// Query service: the whole dashboard read model, assembled from every context. Each note is read once.

const DRAFTS_WITHIN = 30; // days; older unsent drafts are left to the person's sheet

/** A kin map person, with what their conversation file says. */
export type KinPerson = Person & { lastThread: IsoDate | null; draftsWaiting: number };

const withConversation = (cs: Conversation[]) => {
  const byFile = new Map(cs.map((c) => [c.name, c]));
  return (p: Person): KinPerson => {
    const c = byFile.get(p.name);
    return { ...p, lastThread: c ? lastThread(c) : null, draftsWaiting: c ? draftsOf(c).length : 0 };
  };
};

/** Who wrote last on Beeper, for the reply clock: timestamps only, kin map people only. */
export function beeperChats(kin: KinIdentity[]): Chat[] {
  if (!beeperOn()) return [];
  const sh = shifts(kin);
  return "error" in sh ? [] : sh.all.filter((c) => c.kin);
}

/** Who last wrote to whom among kin, and what a reaction closed, as one string: it changes exactly when the garden's Beeper clocks do. */
export const beeperPulse = async (vault: Vault) =>
  beeperChats(await kinIdentities(vault)).map((c) => `${c.kin}:${c.lastSent}:${c.lastReceived}:${c.acknowledged ? 1 : 0}`).sort().join("|");

/** The kin map's people, as the chat networks know them. */
export const kinIdentities = async (vault: Vault) => everyone(await loadKinMap(vault)).map(identity);

/** A kin map person by name, or undefined. */
/** The person a name means on the Kin map (exactly, or the only one with that first name), or null. Several
 *  people with that first name: an error naming them, so the chat can ask Alex which. */
export async function findPerson(vault: Vault, name: string) {
  const m = matchPerson(everyone(await loadKinMap(vault)), name);
  if (m && "several" in m) throw new Error(`${name} could be ${m.several.join(" or ")}; use the full name as the Kin map writes it`);
  return m?.person ?? null;
}

/** The people of the Land people note: their drafts show on the Land screen, so the Kin lists leave them out. */
const landNames = async (vault: Vault) => new Set(landPeople(sectionText(await loadLandPeople(vault), /^People$/i)).map((p) => p.name.normalize("NFC")));

/** Every draft still waiting to go out, newest first, from the last month. */
export const draftsWaiting = async (vault: Vault, today = todayIs()): Promise<Draft[]> => {
  const [conversations, land] = await Promise.all([loadConversations(vault), landNames(vault)]);
  return draftsSince(conversations, addDays(today, -DRAFTS_WITHIN)).filter((d) => !land.has(d.name));
};

/** The garden alone, rendered, for a given set of people and chats. */
export async function gardenFor<P extends Person>(vault: Vault, people: P[], attention: Attention, today = todayIs(), chats: Chat[] = [], now = Date.now()) {
  const [tending, conversations] = await Promise.all([loadTendingBlocks(vault), loadConversations(vault)]);
  return gardenView(growGarden({ people, tending, conversations, chats, attention, today, now }));
}

export async function dashboard(vault: Vault, today = todayIs(), chatsFor: (kin: KinIdentity[]) => Chat[] = beeperChats) {
  const [hearth, map, conversations, tendingNote, tending, psychology, territory, practiceLog, spells, proprioception, coordination, review, experiments, outputs] =
    await Promise.all([
      loadHearthConfig(vault),
      loadKinMap(vault),
      loadConversations(vault),
      vault.note(PATHS.tendingLog),
      loadTendingBlocks(vault),
      vault.note(PATHS.psychology),
      vault.note(PATHS.territory),
      vault.note(PATHS.practiceLog),
      vault.note(PATHS.spells),
      vault.note(PATHS.proprioception),
      vault.note(PATHS.coordination),
      vault.note(PATHS.seasonReview),
      loadExperiments(vault),
      loadOutputs(vault),
    ]);

  const kin = kinView(map, withConversation(conversations));
  const people = kin.exists ? kin.rings.flatMap((r) => r.people) : [];
  const now = Date.now();
  const garden = growGarden({ people, tending, conversations, chats: chatsFor(people.map(identity)), attention: hearth, today, now });
  const [asides, land] = await Promise.all([asidesToday(today).catch(() => []), landNames(vault)]);

  const entries = practiceEntries(practiceLog);
  const book = spellbook(spells);
  const thinking = {
    exists: !!practiceLog || !!spells || experiments.length > 0,
    practices: md(practicesHeld(practiceLog)),
    recent: md(entries.slice(0, 3).map((e) => e.trim()).join("\n")),
    spells: book.map((s) => s.name),
    spellbook: book.map(spellPage).map(spellPageView),
    spellOfDay: spellOfDay(book.length, today),
    experiments,
    days: practiceDays(entries),
    woes: woes(people),
  };

  const allMoments = moments(proprioception);
  const latestMoments = newestFirst(allMoments);
  const partner = coordination && excerpt(coordination, [/./]);
  const innerScreen = {
    proprioception: proprioception
      ? {
          weekly: md(weekly(proprioception)),
          moments: latestMoments.slice(0, 3).map(({ body, ...m }) => ({ ...m, html: md(body) })),
          count: latestMoments.length,
          days: [...new Set(latestMoments.map((m) => m.date))],
        }
      : null,
    coordination: partner && partner.sections.length ? excerptView(partner) : null,
    notes: latestOutputs(outputs),
    /** Dates only: the answers stay in the note. */
    seasonReview: seasonReview(review, today),
  };

  const carried = questionFor(openQuestions(psychology), today);

  const embers = gatherEmbers({
    moments: allMoments,
    practices: datedPractices(practiceLog),
    spells: book,
    tending,
    notes: { moment: noteName(PATHS.proprioception), practice: noteName(PATHS.practiceLog), spell: noteName(PATHS.spells), tending: noteName(PATHS.tendingLog) },
  }).map(emberView);

  return {
    vaultName: config.vault.name,
    // With no Kin map every name would be a stranger, and the page already says the map is missing.
    config: { ...configView(hearth), notOnMap: kin.exists ? notOnMap(hearth, people) : [] },
    kin,
    inner: {
      psychology: excerptView(psychology && excerpt(psychology, PSYCHOLOGY_SECTIONS)),
      territory: excerptView(territory && excerpt(territory, TERRITORY_SECTIONS)),
      // Today's open question from Own psychology: as private as the note, so the page keeps it under the same veil.
      question: carried && { ...carried, html: md(carried.text) },
    },
    tending: tendingView(tendingNote, tending),
    thinking,
    innerScreen,
    embers,
    drafts: draftsSince(conversations, addDays(today, -DRAFTS_WITHIN)).filter((d) => !land.has(d.name)),
    garden: gardenView(garden),
    forecast: forecast({ people: garden.plants, watch: hearth.watch, now: hearth.now, promises: hearth.promises, experiments }, garden.today),
    /** Who Alex set aside from Today, and until when (Hearth's own record, shared by every device and the chat). */
    setAside: asides.map((a) => ({ name: a.name, until: a.until })),
    /** Today's ranking: the one copy, shared with the chat. The page adds only who is around on Beeper right now. */
    today: rankToday(garden, conversations, asides, today, now, hearth.promises),
    at: Date.now(),
  };
}

export type Dashboard = Awaited<ReturnType<typeof dashboard>>;

/** Today's ranking, less anyone set aside: the one rule the page and the chat both read. */
const rankToday = (garden: ReturnType<typeof growGarden>, conversations: Conversation[], asides: Asides, today: IsoDate, now: number, promises: PromiseItem[] = []) => {
  const aside = asideNames(asides, today);
  const plants = garden.plants.filter((p) => !aside.has(sameName(p.name)));
  return todayQueue({ plants, thisWeek: garden.thisWeek, drafts: draftsSince(conversations, addDays(today, -DRAFTS_WITHIN)), promises, today, now });
};

/** Today's ranking, as the page shows it (less who is around on Beeper, which only the browser knows). */
export async function todayPicks(vault: Vault, today = todayIs(), chatsFor: (kin: KinIdentity[]) => Chat[] = beeperChats) {
  const [hearth, map, conversations, tending] = await Promise.all([loadHearthConfig(vault), loadKinMap(vault), loadConversations(vault), loadTendingBlocks(vault)]);
  const kin = kinView(map, withConversation(conversations));
  const people = kin.exists ? kin.rings.flatMap((r) => r.people) : [];
  const now = Date.now();
  const garden = growGarden({ people, tending, conversations, chats: chatsFor(people.map(identity)), attention: hearth, today, now });
  return rankToday(garden, conversations, await loadAsides(), today, now, hearth.promises);
}
