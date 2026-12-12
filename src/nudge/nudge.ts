// The daily nudge and the "away" count: pure rules. Nothing here names a person or quotes the vault,
// because a notification shows on a locked screen.

export const DAY_MS = 86_400_000;
/** After this many days without a visit, the page catches the dashboard up by itself on return. */
export const AWAY_DAYS = 2;

export type Presence = {
  /** When the page was last seen open and in front, in ms. */
  lastVisit: number | null;
  /** The local day (YYYY-MM-DD) of the last nudge. */
  lastNudge: string | null;
};

const two = (n: number) => String(n).padStart(2, "0");
export const localDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const localClock = (ms: number) => {
  const d = new Date(ms);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

/** Whole days since the last visit; 0 when there has never been one. */
export const awayDays = (lastVisit: number | null, now: number) => (lastVisit == null ? 0 : Math.max(0, Math.floor((now - lastVisit) / DAY_MS)));

/** Once a day, from `at` ("HH:MM") on, and only on a day the page has not been opened yet. */
export function nudgeDue(p: Presence, now: number, at: string): boolean {
  const today = localDay(now);
  if (p.lastNudge === today) return false;
  if (p.lastVisit != null && localDay(p.lastVisit) === today) return false;
  return localClock(now) >= at;
}

export type NudgeFacts = { away: number; question: boolean; drafts: number };

export function nudgeText({ away, question, drafts }: NudgeFacts): { title: string; body: string } {
  const parts: string[] = [];
  if (away >= AWAY_DAYS) parts.push(`${away} days since you were here. It catches itself up when you open it.`);
  parts.push(question ? "A question to carry is waiting for you today." : "A moment to reflect, or to reach someone?");
  if (drafts) parts.push(`${drafts} ${drafts === 1 ? "draft is" : "drafts are"} waiting to be sent.`);
  return { title: "Hearth", body: parts.join(" ") };
}
