import { addDays, type IsoDate } from "../shared/dates";
import { sameName } from "../shared/names";

// Alex's answers to "reach them today?": set someone aside for a day, a few days or two weeks.
// Kept by Hearth itself so the page, the Today ranking and the chat all honour the same answer,
// on every device. Names and dates only. Pure: records in, records out.

export type Aside = { name: string; until: IsoDate; on: IsoDate; why?: string };
export type Asides = Aside[];

export const MAX_ASIDE_DAYS = 30;

/** Set someone aside for `days` (1 = until tomorrow), replacing an earlier answer about them. */
export function setAside(records: Asides, name: string, days: number, today: IsoDate, why = ""): Asides {
  const n = Math.max(1, Math.min(MAX_ASIDE_DAYS, Math.round(days)));
  const entry: Aside = { name: name.trim(), until: addDays(today, n), on: today, ...(why.trim() ? { why: why.trim() } : {}) };
  return [...stillAside(records, today).filter((a) => sameName(a.name) !== sameName(name)), entry];
}

/** Bring someone back before their date. */
export const bringBack = (records: Asides, name: string, today: IsoDate): Asides =>
  stillAside(records, today).filter((a) => sameName(a.name) !== sameName(name));

/** Who is still set aside today: their date has not come yet. */
export const stillAside = (records: Asides, today: IsoDate): Asides => records.filter((a) => a.until > today);

/** The names set aside today, in the form names are compared in. */
export const asideNames = (records: Asides, today: IsoDate) => new Set(stillAside(records, today).map((a) => sameName(a.name)));
