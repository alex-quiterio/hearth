import { today as todayIs } from "../shared/dates";
import type { Vault, WritableVault } from "../vault/vault";
import { everyone } from "../kin/kin-map";
import { identity } from "../kin/person";
import { loadKinMap } from "../kin/kin-map-repository";
import { holderLines, whoHolds } from "../kin/holders";
import { heldMoments, recordHeld } from "../tending/tending-log";
import { loadTendingBlocks, openTendingLog, saveTendingLog } from "../tending/tending-repository";
import { beeperOn, rhythms } from "../talk/talk-service";
import { findPerson } from "./dashboard";

// Who holds Alex, read fresh each time from the Tending log's Held lines and Beeper's reach-outs,
// and the one write that feeds it: a Held line, on Alex's word.

/** The reading as data: the people, why each, and every recorded time someone held Alex. */
export async function holdersNow(vault: Vault, today = todayIs(), now = Date.now()) {
  const [map, blocks] = await Promise.all([loadKinMap(vault), loadTendingBlocks(vault)]);
  const people = everyone(map);
  const held = heldMoments(blocks);
  const r = beeperOn() ? rhythms(people.map(identity), undefined, now) : null;
  const cameFirst = r && !("error" in r) ? r.received : [];
  return { held, holders: whoHolds({ people, held, cameFirst, today, now }) };
}

/** The briefing's "who holds you" lines, or "" when there is nothing to say. */
export async function holdersBriefing(vault: Vault, today = todayIs()) {
  const { held, holders } = await holdersNow(vault, today);
  return holderLines(holders, held, today);
}

/** Record that someone held Alex today, in the Tending log, as a Held line. */
export async function heldFromChat(vault: WritableVault, name: string, note = "", today = todayIs()) {
  const person = await findPerson(vault, name);
  if (!person) throw new Error(`${name} is not on the Kin map; use their name as the map writes it`);
  await saveTendingLog(vault, recordHeld(await openTendingLog(vault, today), person, note, today));
  return `${person.name} held Alex: recorded in the Tending log`;
}
