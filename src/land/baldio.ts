import type { IsoDate } from "../shared/dates";

// Baldio (baldio.eu): an open map of transition projects and events in Portugal. Pure: the API's JSON
// in, the projects nearest the base and closest to what Alex can bring out. The score only sorts;
// the reasons travel with each project so the page can say why it is there.

export type BaldioProject = {
  slug: string;
  name: string;
  type_name?: string;
  stage?: string | null;
  description?: string;
  body?: string;
  market_needs?: string;
  market_offers?: string;
  tag_slugs?: string[];
  location_label?: string;
  location_lat?: number | string | null;
  location_lng?: number | string | null;
  website?: string;
  instagram?: string;
  url?: string;
  updated_at?: string;
};

export type BaldioEvent = {
  id: number | string;
  title: string;
  start_date?: string | null;
  start_time?: string | null;
  location_label?: string;
  location_lat?: number | string | null;
  location_lng?: number | string | null;
  project_name?: string;
  url?: string;
};

export type Base = { lat: number; lng: number; label: string };

/** What a project can match, each with the words that show it (Portuguese, as projects write). */
export const MATCHES: { key: string; label: string; weight: number; words: RegExp[] }[] = [
  { key: "build", label: "building", weight: 1.5, words: [/bioconstru/i, /constru[cç][aã]o natural/i, /carpint/i, /madeira/i, /barro/i, /taipa/i, /adobe/i] },
  { key: "land", label: "land", weight: 1, words: [/permacult/i, /agroecolog/i, /agrofloresta/i, /horta/i, /sementes/i, /compost/i, /regenera/i] },
  { key: "community", label: "community", weight: 1, words: [/comunidade/i, /ecoaldeia/i, /co-?criar/i, /habita[cç][aã]o colaborativa/i] },
  { key: "inner", label: "inner practice", weight: 1, words: [/yoga/i, /medita/i, /som[aá]tic/i, /ecopsicolog/i, /retiro/i] },
  { key: "circular", label: "circular", weight: 1.5, words: [/circular/i, /res[ií]duo/i, /desperd[ií]cio/i, /reutiliz/i, /reciclag/i] },
  { key: "open", label: "asks for hands", weight: 1, words: [/volunt[aá]ri/i, /precisamos/i, /procuramos/i, /work.?exchange/i, /workaway/i] },
];

const rad = (d: number) => (d * Math.PI) / 180;
/** Kilometres between two points, as the crow flies. */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

const point = (lat: unknown, lng: unknown) => {
  const p = { lat: Number(lat), lng: Number(lng) };
  return lat === null || lat === "" || lng === null || lng === "" || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) ? null : p;
};

/** Points for being near the base: within a day trip counts most. */
const nearness = (d: number) => (d <= 15 ? 5 : d <= 30 ? 4 : d <= 45 ? 3 : d <= 70 ? 1 : 0);

export type Ranked = {
  slug: string;
  name: string;
  type: string;
  stage: string | null;
  place: string;
  km: number;
  score: number;
  /** What it matched, in plain words, strongest first. */
  why: string[];
  needs: string;
  offers: string;
  link: string;
  website: string;
  updated: string;
};

const SITE = "https://baldio.eu";
const clip = (s: string | undefined, n: number) => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};
const stripHtml = (s: string | undefined) => (s ?? "").replace(/<[^>]+>/g, " ");

/** One project, scored for this base. Null when it has no place on the map. */
export function rankOne(p: BaldioProject, base: Base): Ranked | null {
  const at = point(p.location_lat, p.location_lng);
  if (!at) return null;
  const d = km(base, at);
  const text = [p.name, p.description, stripHtml(p.body), p.market_needs, p.market_offers, (p.tag_slugs ?? []).join(" ")].join(" ");
  const hits = MATCHES.map((m) => ({ m, n: Math.min(2, m.words.filter((w) => w.test(text)).length) })).filter((h) => h.n > 0);
  const score =
    nearness(d) +
    hits.reduce((s, h) => s + h.n * h.m.weight, 0) +
    (p.stage === "enraizado" ? 1 : 0) +
    ((p.market_needs ?? "").trim() ? 1 : 0);
  return {
    slug: p.slug,
    name: p.name.trim(),
    type: p.type_name ?? "",
    stage: p.stage ?? null,
    place: p.location_label ?? "",
    km: Math.round(d),
    score: Math.round(score * 10) / 10,
    why: hits.sort((a, b) => b.n * b.m.weight - a.n * a.m.weight).map((h) => h.m.label),
    needs: clip(p.market_needs, 240),
    offers: clip(p.market_offers, 160),
    link: p.url ? `${SITE}${p.url}` : `${SITE}/projectos/${p.slug}`,
    website: (p.website ?? "").trim(),
    updated: (p.updated_at ?? "").slice(0, 10),
  };
}

/** The best matches within reach of this base, strongest first; ties go to the nearer one.
 *  Far projects stay out however well they match: the point is a place Alex can get to. */
export const rankProjects = (projects: BaldioProject[], base: Base, top = 5, withinKm = 60): Ranked[] =>
  projects
    .map((p) => rankOne(p, base))
    .filter((r): r is Ranked => !!r && r.km <= withinKm)
    .sort((a, b) => b.score - a.score || a.km - b.km)
    .slice(0, top);

export type NearEvent = { title: string; date: IsoDate | null; time: string; place: string; km: number; link: string; project: string };

/** Events within reach of the base: dated ones from today on, soonest first, then those with no date yet. */
export function nearEvents(events: BaldioEvent[], base: Base, today: IsoDate, withinKm = 50, top = 6): NearEvent[] {
  const near = events
    .map((e) => {
      const at = point(e.location_lat, e.location_lng);
      if (!at) return null;
      const d = km(base, at);
      if (d > withinKm) return null;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(e.start_date ?? "") ? (e.start_date as IsoDate) : null;
      if (date && date < today) return null;
      return { title: e.title.trim(), date, time: (e.start_time ?? "").slice(0, 5), place: e.location_label ?? "", km: Math.round(d), link: e.url ? `${SITE}${e.url}` : SITE, project: e.project_name ?? "" };
    })
    .filter((e): e is NearEvent => !!e);
  const dated = near.filter((e) => e.date).sort((a, b) => a.date!.localeCompare(b.date!) || a.km - b.km);
  const open = near.filter((e) => !e.date).sort((a, b) => a.km - b.km);
  return [...dated, ...open].slice(0, top);
}

/** A list or an envelope ({items}) as Baldio answers, as a list. */
export const items = <T>(json: unknown): T[] =>
  Array.isArray(json) ? (json as T[]) : Array.isArray((json as { items?: unknown })?.items) ? ((json as { items: T[] }).items) : [];

/** The base from the Baldio watch note's frontmatter (base_lat, base_lng, base), or null. */
export function baseOf(fm: Record<string, unknown> | undefined): Base | null {
  const p = point(fm?.base_lat, fm?.base_lng);
  return p ? { ...p, label: String(fm?.base ?? "the base") } : null;
}
