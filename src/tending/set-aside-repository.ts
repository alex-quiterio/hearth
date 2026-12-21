import { dirname } from "node:path";
import { mkdir } from "node:fs/promises";
import { config } from "../config";
import { today as todayIs } from "../shared/dates";
import { bringBack, setAside, stillAside, type Asides } from "./set-aside";

// The set-aside answers live beside the session record, outside the repo and the vault.
// Writes are chained so two answers at once never lose one.

let chain: Promise<unknown> = Promise.resolve();

export async function loadAsides(file = config.setAsideFile): Promise<Asides> {
  try {
    const raw = await Bun.file(file).json();
    return Array.isArray(raw) ? (raw as Asides).filter((a) => a && typeof a.name === "string" && (typeof a.until === "string" || a.until === null)) : [];
  } catch {
    return [];
  }
}

function update(file: string, change: (r: Asides) => Asides): Promise<Asides> {
  const next = chain.then(async () => {
    const out = change(await loadAsides(file));
    await mkdir(dirname(file), { recursive: true });
    await Bun.write(file, JSON.stringify(out, null, 1));
    return out;
  });
  chain = next.catch(() => {});
  return next;
}

/** `days: null` sets them aside with no end date. */
export const putAside = (name: string, days: number | null, why = "", today = todayIs(), file = config.setAsideFile) =>
  update(file, (r) => setAside(r, name, days, today, why));

export const takeBack = (name: string, today = todayIs(), file = config.setAsideFile) => update(file, (r) => bringBack(r, name, today));

export const asidesToday = async (today = todayIs(), file = config.setAsideFile) => stillAside(await loadAsides(file), today);
