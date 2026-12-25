import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { config } from "../config";
import { PATHS } from "../vault/layout";
import type { Vault } from "../vault/vault";
import type { BaldioEvent, BaldioProject } from "./baldio";
import { items } from "./baldio";

// IO for the Land screen: the crossing ledger, the newest Re.Rural scout brief and the Baldio watch note
// from the vault, and Baldio's open data from the web. Baldio is read only, needs no key and asks for a
// cache: it is pulled at most once a day (HEARTH_BALDIO_MAX_AGE_HOURS) and kept in ~/.config/hearth,
// outside the repo and the vault. Nothing about Alex is sent: two plain GETs.

export type BaldioData = { at: number; projects: BaldioProject[]; events: BaldioEvent[]; stale?: string };

const BRIEF = /^Re\.Rural scout brief - (\d{4}-\d{2}-\d{2})\.md$/;

export const loadLedger = (vault: Vault) => vault.text(PATHS.crossingLedger);
export const loadLandPeople = (vault: Vault) => vault.note(PATHS.landPeople);
export const loadSeason = (vault: Vault) => vault.note(PATHS.mySeason);
export const loadNorthStars = (vault: Vault) => vault.note(PATHS.northStars);
export const loadBaldioWatch = (vault: Vault) => vault.note(PATHS.baldioWatch);

/** The newest Re.Rural scout brief, or null. */
export async function loadLatestBrief(vault: Vault) {
  const names = (await vault.files(PATHS.retroDir, BRIEF)).sort();
  const name = names.at(-1);
  if (!name) return null;
  const note = await vault.note(`${PATHS.retroDir}/${name}`);
  return note && { name: name.replace(/\.md$/, ""), date: name.match(BRIEF)![1]!, note };
}

async function readCache(): Promise<BaldioData | null> {
  try {
    const f = Bun.file(config.land.cacheFile);
    return (await f.exists()) ? ((await f.json()) as BaldioData) : null;
  } catch {
    return null;
  }
}

async function pull(): Promise<BaldioData> {
  const get = async (path: string) => {
    const res = await fetch(`${config.land.baldioApi}${path}`, { headers: { accept: "application/json", "user-agent": "hearth (local dashboard)" }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`Baldio answered ${res.status} for ${path}`);
    return res.json();
  };
  const [projects, events] = await Promise.all([get("/projectos"), get("/eventos?upcoming=1")]);
  const data: BaldioData = { at: Date.now(), projects: items<BaldioProject>(projects), events: items<BaldioEvent>(events) };
  await mkdir(dirname(config.land.cacheFile), { recursive: true });
  await Bun.write(config.land.cacheFile, JSON.stringify(data));
  return data;
}

let inFlight: Promise<BaldioData> | null = null;

/** Baldio asks for at least an hour of cache, so even a refresh asked by hand waits that long. */
const MIN_AGE_MS = 3_600_000;

/** Baldio's projects and upcoming events: from the cache while it is fresh, pulled again once it is not.
 *  `fresh` (Refresh on the page) pulls once the copy is an hour old. When the pull fails the last copy is used,
 *  marked stale; with no copy at all, null. Off: null. */
export async function baldioData(now = Date.now(), fresh = false): Promise<BaldioData | null> {
  if (config.land.baldio === "off") return null;
  const cached = await readCache();
  const age = cached ? now - cached.at : Infinity;
  if (cached && age < (fresh ? MIN_AGE_MS : config.land.maxAgeHours * 3_600_000)) return cached;
  inFlight ??= pull().finally(() => (inFlight = null));
  try {
    return await inFlight;
  } catch (e) {
    return cached ? { ...cached, stale: (e as Error).message } : null;
  }
}
