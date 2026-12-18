import { sectionText, type Note } from "../shared/note";
import { sameName } from "../shared/names";

// Hearth.md: the dashboard's own configuration, kept in the vault and edited by the skills
// (kin:hearth, the kin skills, jung-therapist). Hearth itself changes only pinned, watch, now, promises and panels, through hearth-edit.ts.

export type Pin = { name: string; why?: string };
export type Watch = { name: string; why?: string; until?: string };
export type NowItem = { what: string; why?: string; run?: string; until?: string };
/** An agreement Alex made: what, to whom (a name, on the Kin map or not), and when it comes due. Closed only by keeping it or letting it go out loud. */
export type PromiseItem = { what: string; to?: string; due?: string; why?: string };
export type Action = { label: string; prompt: string; hint?: string; /** A model for a fresh conversation started from this button (opus, sonnet, haiku…). */ model?: string };

export type HearthConfig = {
  exists: boolean;
  path: string;
  error: string | null;
  pinned: Pin[];
  watch: Watch[];
  now: NowItem[];
  promises: PromiseItem[];
  actions: Action[];
  panels: string[];
  servers: string[];
  innerVeiled: boolean;
  /** `## Changes`, as markdown. */
  changesRaw: string;
};

export const DEFAULT_PANELS = ["focus", "thinking", "weak-points", "rings", "tending", "inner"];

/** `servers:` in order of preference: bare hosts or URLs, each made an https origin. */
export function servers(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  const out: string[] = [];
  for (const s of list) {
    try {
      const host = String(s).trim();
      const origin = new URL(/^https?:\/\//.test(host) ? host : `https://${host}`).origin;
      if (!out.includes(origin)) out.push(origin);
    } catch {}
  }
  return out;
}

/**
 * The pinned and watched names that match nobody on the Kin map, each once, in the order written.
 * Skills write these names by hand: a typo, a nickname, "Name, their father" or someone since
 * removed from the map all leave a name that silently marks no plant.
 */
export function notOnMap(config: Pick<HearthConfig, "pinned" | "watch">, people: { name: string }[]): string[] {
  const known = new Set(people.map((p) => sameName(p.name)));
  const out = new Map<string, string>();
  for (const entry of [...config.pinned, ...config.watch] as unknown[]) {
    // An entry is `- name: X` or, written loosely, just `- X`.
    const name = typeof entry === "string" ? entry : (entry as { name?: unknown } | null)?.name;
    if (typeof name !== "string" || !name.trim()) continue;
    const key = sameName(name);
    if (!known.has(key) && !out.has(key)) out.set(key, name.trim());
  }
  return [...out.values()];
}

export function parseHearthConfig(note: Note | null, path: string): HearthConfig {
  const fm = note?.frontmatter ?? {};
  return {
    exists: !!note,
    path,
    error: fm._error ?? null,
    pinned: fm.pinned ?? [],
    watch: fm.watch ?? [],
    now: fm.now ?? [],
    promises: Array.isArray(fm.promises) ? fm.promises : [],
    actions: fm.actions ?? [],
    panels: fm.panels ?? DEFAULT_PANELS,
    servers: servers(fm.servers),
    innerVeiled: fm.inner?.veiled ?? true,
    changesRaw: sectionText(note, /^changes/i),
  };
}
