import { dateOf, type IsoDate } from "../shared/dates";

// One open box in a note, with its tags at the end of the line: `- [ ] paint the gate (by 2031-01-09) (moved 2)`.

export type Act = {
  text: string;
  by: IsoDate | null;
  /** The name of the north star it belongs to, from `(star: …)`. */
  star: string | null;
  /** How often its day was moved. */
  moved: number;
};

const TAG = /\s*\((by|moved|star:?)\s+([^()]+)\)\s*$/i;

/** The first open box in a section, or null. Only one act burns at a time, so the rest are not read. */
export function firstAct(section: string): Act | null {
  let text = section.match(/^\s*- \[ \] (.+)$/m)?.[1]?.trim();
  if (!text) return null;
  const act: Act = { text, by: null, star: null, moved: 0 };
  for (let m = text.match(TAG); m; m = text.match(TAG)) {
    const value = m[2]!.trim();
    const tag = m[1]!.toLowerCase();
    if (tag === "by") act.by = dateOf(value);
    else if (tag === "moved") act.moved = Number.parseInt(value, 10) || 0;
    else act.star = value;
    text = text.slice(0, m.index).trim();
  }
  return { ...act, text };
}
