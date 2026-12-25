import { dateOf, daysBetween, type IsoDate } from "../shared/dates";
import { sectionText, type Note } from "../shared/note";
import { firstAct, type Act } from "./act";

// My season: what the next three months are for, in one sentence, with at most three things that are
// Alex's own and one act for this week. Written by hand in the note. Pure: a note in, values out.

/** More than three is a list, not a season. */
const MOST = 3;

export type Season = {
  /** What the season is for: the note's first quoted line. */
  sentence: string;
  /** The numbered lines under `## Mine`, as markdown. */
  mine: string[];
  /** The first open box under `## This week`, or null once it is ticked. */
  act: Act | null;
  from: IsoDate | null;
  until: IsoDate | null;
  /** Days until the season ends; negative once it has. */
  daysLeft: number | null;
};

export function season(note: Note | null, today: IsoDate): Season | null {
  if (!note) return null;
  const until = dateOf(note.frontmatter.until);
  return {
    sentence: note.body.match(/^> (.+)$/m)?.[1]?.trim() ?? "",
    mine: [...sectionText(note, /^mine/i).matchAll(/^\d+\. (.+)$/gm)].map((m) => m[1]!.trim()).slice(0, MOST),
    act: firstAct(sectionText(note, /^this week/i)),
    from: dateOf(note.frontmatter.from),
    until,
    daysLeft: until ? daysBetween(today, until) : null,
  };
}
