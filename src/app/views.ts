import { md } from "../shared/markdown";
import { headedSections, parseNote, type Note, type Section } from "../shared/note";
import type { KinMap } from "../kin/kin-map";
import type { Person } from "../kin/person";
import type { Excerpt } from "../inner/psyche";
import type { Ember } from "../inner/embers";
import type { SpellPage } from "../inner/practice";
import type { HearthConfig } from "../hearth/hearth-config";
import type { Garden } from "../garden/garden";
import { asLog, type TendingBlock } from "../tending/tending-log";

// Projections from the domain to what the page reads: markdown rendered, nothing else changed.
// The page's JSON is a published contract (the page script in public/app/ reads it), so these keep its shape.

export const sectionView = (s: Section) => ({ heading: s.heading, html: md(s.text) });

export const excerptView = (e: Excerpt | null) => (e ? { ...e, sections: e.sections.map(sectionView) } : null);

export const configView = (c: HearthConfig) => ({ ...c, changes: md(c.changesRaw) });

export function kinView<P extends Person>(map: KinMap | null, people: (p: Person) => P) {
  if (!map) return { exists: false as const };
  return {
    exists: true as const,
    updated: map.updated,
    mtime: map.mtime,
    intro: md(map.intro),
    rings: map.rings.map((r) => ({ key: r.key, title: r.title, intro: md(r.intro), people: r.people.map(people), extra: md(r.extra) })),
    weakPoints: map.weakPoints && sectionView(map.weakPoints),
    other: map.other.map(sectionView),
  };
}

/** The tending log: the last two blocks as written, and the whole of it as a log, newest first. */
export const tendingView = (log: Note | null, blocks: TendingBlock[] = []) =>
  log
    ? {
        mtime: log.mtime,
        latest: headedSections(log).slice(-2).map(sectionView),
        log: asLog(blocks).map((w) => ({ ...w, intro: md(w.intro), lines: w.lines.map((l) => ({ ...l, note: md(l.note), gesture: md(l.gesture), outcome: md(l.outcome) })) })),
      }
    : null;

/** A spell for the page: verse as plain lines (the page escapes them), origin and ritual rendered. */
export const spellPageView = ({ origin, ritual, ...s }: SpellPage) => ({ ...s, origin: md(origin), ritual: ritual ? md(ritual) : "" });

export const emberView = ({ body, ...e }: Ember) => ({ date: e.date, kind: e.kind, title: e.title, html: md(body), note: e.note, who: e.who ?? null });

export const gardenView = <P extends Person>(g: Garden<P>) => ({
  ...g,
  week: g.week && { heading: g.week.heading, intro: md(g.week.intro) },
  thisWeek: g.thisWeek.map(({ text, ...e }) => ({ ...e, html: md(text) })),
});

/** One output note, for its own page: the body rendered, the frontmatter left out. */
export const outputView = (o: { name: string; text: string; mtime: number }) => {
  const note = parseNote(o.text, o.mtime);
  return { name: o.name, mtime: o.mtime, updated: note.frontmatter.updated ?? null, html: md(note.body) };
};
