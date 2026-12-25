import { addDays, dateOf, type IsoDate } from "../shared/dates";
import { sectionText, type Note } from "../shared/note";
import { firstAct, type Act } from "./act";

// North stars: at most three directions, one hard thing to say out loud, and a check on Sundays.
// Written in the note, by hand or in the chat. Nothing is scored. Pure: a note in, values out.

/** More than three stars is a sky, not a direction. */
const MOST = 3;

export type Star = { name: string; sentence: string; now: string; next: string };
export type Stars = {
  stars: Star[];
  /** The one conversation being prepared: the first open box under `## To say out loud`. */
  aloud: Act | null;
  /** Who gets one line on Sundays; chosen by Alex, empty until then. */
  witness: string | null;
  /** Paused: the goals step back until this is cleared, and the page shows the note's own `## When it's quiet`. */
  quiet: boolean;
  /** That section, up to its first `### `: what follows is for the chat, not the page. */
  quietText: string;
  /** The first Sunday after the last check, and whether it has come. */
  check: { on: IsoDate; due: boolean };
};

/** The first Sunday strictly after a date. */
const sundayAfter = (date: IsoDate) => addDays(date, 7 - new Date(`${date}T00:00:00Z`).getUTCDay());

export function northStars(note: Note | null, today: IsoDate): Stars | null {
  if (!note) return null;
  const { witness, quiet, checked } = note.frontmatter;
  const stars = sectionText(note, /^stars/i)
    .split(/^### /m)
    .slice(1)
    .map((block) => {
      const line = (key: string) => block.match(new RegExp(`^${key}:[ \\t]*(.+)$`, "mi"))?.[1]?.trim() ?? "";
      return {
        name: block.split("\n")[0]!.replace(/^\d+\.\s*/, "").trim(),
        sentence: block.match(/^> (.+)$/m)?.[1]?.trim() ?? "",
        now: line("Now"),
        next: line("Next"),
      };
    })
    .slice(0, MOST);
  // Never checked: the coming Sunday, today included.
  const on = sundayAfter(dateOf(checked) ?? addDays(today, -1));
  return {
    stars,
    aloud: firstAct(sectionText(note, /^to say out loud/i)),
    witness: typeof witness === "string" && witness.trim() ? witness.trim() : null,
    quiet: !!quiet,
    quietText: sectionText(note, /^when it.s quiet/i).split(/^### /m)[0]!.trim(),
    check: { on, due: today >= on },
  };
}
