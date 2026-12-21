import { addDays, type IsoDate } from "../shared/dates";
import { sameName } from "../shared/names";

// Alex's answers to "reach them today?": set someone aside for a day, a few days or two weeks, or with no
// end date ("until we meet"), which holds until Alex brings them back.
// Kept by Hearth itself so the page, the Today ranking, the morning's page and the chat all honour the same
// answer, on every device. Names and dates only. Pure: records in, records out.

/** `until: null` is the open-ended answer: no date brings them back, only Alex's word. */
export type Aside = { name: string; until: IsoDate | null; on: IsoDate; why?: string };
export type Asides = Aside[];

export const MAX_ASIDE_DAYS = 30;

/** Set someone aside for `days` (1 = until tomorrow), or with no end date (`null`), replacing an earlier answer about them. */
export function setAside(records: Asides, name: string, days: number | null, today: IsoDate, why = ""): Asides {
  const until = days == null ? null : addDays(today, Math.max(1, Math.min(MAX_ASIDE_DAYS, Math.round(days))));
  const entry: Aside = { name: name.trim(), until, on: today, ...(why.trim() ? { why: why.trim() } : {}) };
  return [...stillAside(records, today).filter((a) => sameName(a.name) !== sameName(name)), entry];
}

/** Bring someone back before their date, or out of an open-ended answer. */
export const bringBack = (records: Asides, name: string, today: IsoDate): Asides =>
  stillAside(records, today).filter((a) => sameName(a.name) !== sameName(name));

/** Who is still set aside today: their date has not come yet, or they have none. */
export const stillAside = (records: Asides, today: IsoDate): Asides => records.filter((a) => a.until == null || a.until > today);

/** The names set aside today, in the form names are compared in. */
export const asideNames = (records: Asides, today: IsoDate) => new Set(stillAside(records, today).map((a) => sameName(a.name)));
