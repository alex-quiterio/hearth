import { addDays, today as todayIs } from "../shared/dates";
import { PATHS } from "../vault/layout";
import type { Vault, WritableVault } from "../vault/vault";
import { loadHearthConfig } from "../hearth/hearth-repository";
import { notOnMap } from "../hearth/hearth-config";
import { editHearth, type HearthEdit } from "../hearth/hearth-edit";
import { everyone } from "../kin/kin-map";
import { loadKinMap } from "../kin/kin-map-repository";
import { draftsWaiting, findPerson, todayPicks } from "./dashboard";
import { tend } from "./tend";
import { asidesToday, putAside, takeBack } from "../tending/set-aside-repository";

// Commands the chat can run on Hearth itself. Hearth.md is the second note Hearth writes, after the
// Tending log, and only its pinned, watch, now, promises and panels keys, with a line under ## Changes for each change.

/** What Hearth says is alive, as data: pinned, watched (and whether still open), Now, drafts waiting, names that match nobody. */
export async function hearthNow(vault: Vault, today = todayIs()) {
  const [config, map, drafts, picks] = await Promise.all([loadHearthConfig(vault), loadKinMap(vault), draftsWaiting(vault, today), todayPicks(vault, today).catch(() => [])]);
  const date = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" ? v : null);
  return {
    today,
    pinned: config.pinned,
    watch: config.watch.map((w) => ({ ...w, until: date(w.until), open: !date(w.until) || date(w.until)! >= today })),
    now: config.now.map((n) => ({ ...n, until: date(n.until) })),
    /** Agreements Alex made, soonest due first, with whether each is already late. */
    promises: config.promises.map((p) => ({ ...p, due: date(p.due), late: !!date(p.due) && date(p.due)! < today })),
    draftsWaiting: drafts,
    /** Today's ranking, as the page shows it: who is most worth reaching and why. */
    setAside: await asidesToday(today).catch(() => []),
    reachToday: picks.slice(0, 5).map((x) => ({ name: x.name, why: x.why.map((r) => r.text), act: x.why[0]!.act })),
    notOnMap: map ? notOnMap(config, everyone(map)) : [],
    frontmatterError: config.error,
  };
}

/** Change Hearth.md's pinned, watch, now, promises or panels. Returns what was done, or throws with a reason for the model. */
export async function changeHearth(vault: WritableVault, edit: HearthEdit, change: string, today = todayIs()): Promise<string> {
  let checked = edit;
  if (edit.op === "watch" || edit.op === "pin") {
    const person = await findPerson(vault, edit.name);
    if (!person) throw new Error(`${edit.name} is not on the Kin map; use their name as the map writes it`);
    checked = { ...edit, name: person.name };
  }
  // Unwatching or unpinning "Tom" means the Tom on the map; someone no longer on it is matched as written.
  if (edit.op === "unwatch" || edit.op === "unpin") {
    const person = await findPerson(vault, edit.name).catch(() => null);
    if (person) checked = { ...edit, name: person.name };
  }
  // A promise may be to anyone; when they are on the Kin map, their name is written as the map writes it.
  if (edit.op === "promise" && edit.to?.trim()) {
    const person = await findPerson(vault, edit.to.trim());
    if (person) checked = { ...edit, to: person.name };
  }
  const [field, until] = edit.op === "watch" || edit.op === "now" ? ["until", edit.until] : edit.op === "promise" ? ["due", edit.due] : [null, undefined];
  if (until) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) throw new Error(`${field} must be a date, YYYY-MM-DD`);
    if (until < today) throw new Error(`${field} ${until} is already past`);
    if (until > addDays(today, 366)) throw new Error(`${field} is more than a year away; this is for what is live now`);
  }
  const text = await vault.text(PATHS.hearth);
  if (text == null) throw new Error(`there is no ${PATHS.hearth} yet`);
  await vault.write(PATHS.hearth, editHearth(text, checked, change, today));
  const what = "name" in checked ? checked.name : "what" in checked ? `"${checked.what}"` : checked.panels.join(", ");
  return `${checked.op} ${what}: done, logged under ## Changes`;
}

/** Set someone aside from Today for some days or with no end date ("open"), or bring them back (null). Not a vault write. */
export async function asideFromChat(vault: Vault, name: string, days: number | "open" | null, why = "") {
  const person = await findPerson(vault, name);
  if (!person) throw new Error(`${name} is not on the Kin map`);
  if (days == null) {
    await takeBack(person.name);
    return `${person.name} is back on Today`;
  }
  const out = await putAside(person.name, days === "open" ? null : days, why);
  const until = out.find((a) => a.name === person.name)?.until;
  return until ? `${person.name} set aside until ${until}` : `${person.name} set aside with no end date, until Alex says to bring them back`;
}

/** Mark someone tended today, as the page's button does. */
export async function tendedFromChat(vault: WritableVault, name: string, note = "") {
  if (!(await tend(vault, name, note))) throw new Error(`${name} is not on the Kin map`);
  return `${name} marked tended today`;
}
