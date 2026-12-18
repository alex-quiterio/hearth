import { daysBetween, type IsoDate } from "../shared/dates";
import type { Plant } from "./garden";

// Today: the few people most worth reaching today, from every signal at once. Each signal scores
// a person; the strongest reason leads and picks the action, the rest ride along. Pure.
// This is the one copy: the page reads it from /api/state (state.today) and the chat from its
// briefing. The page adds only who is around on Beeper right now, which only the browser knows.

export type TodayAct = "reply" | "birthday" | "tend" | "finish" | "write";
export type TodayReason = { score: number; text: string; act: TodayAct };
export type TodayPick = { name: string; ring: string; score: number; why: TodayReason[] };

type Draft = { name: string; date: IsoDate; title?: string };
type WeekItem = { name: string; gesture?: string | null; done: boolean };

const DAY_MS = 86_400_000;
const ago = (t: number, now: number) => {
  const d = Math.floor((now - t) / DAY_MS);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};
const when = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const since = (p: Plant) => {
  const d = p.daysSince;
  if (d == null) return "no record of contact yet";
  if (p.lastHeard && d < 7) return d === 0 ? "they wrote today" : d === 1 ? "they wrote yesterday" : `they wrote ${d} days ago`;
  return d === 0 ? "in touch today" : d === 1 ? "in touch yesterday" : d < 7 ? `in touch ${d} days ago` : `${d} days since you were in touch`;
};

export function todayQueue({ plants, thisWeek, drafts, today, now }: { plants: Plant[]; thisWeek: WeekItem[]; drafts: Draft[]; today: IsoDate; now: number }): TodayPick[] {
  const recent = new Map(drafts.filter((d) => daysBetween(d.date, today) <= 7).map((d) => [d.name, d]));
  const out: TodayPick[] = [];
  for (const p of plants) {
    if (p.lastTended === today && !p.waitingSince) continue;
    const why: TodayReason[] = [];
    const add = (score: number, text: string, act: TodayAct) => why.push({ score, text, act });
    if (p.waitingSince) {
      const over = (now - p.waitingSince) / DAY_MS / p.replyWithin;
      add(80 + Math.min(40, over * 20), `wrote ${ago(p.waitingSince, now)}, waiting on you`, "reply");
    }
    const b = p.nextBirthday;
    if (b && b.in <= 2) add(b.in === 0 ? 130 : 90 - b.in * 10, `birthday ${when(b.in)}`, "birthday");
    const w = thisWeek.find((t) => t.name === p.name && !t.done);
    if (w) add(70, `this week's tending${w.gesture ? `: ${w.gesture}` : ""}`, "tend");
    const d = recent.get(p.name);
    if (d) add(60, `a draft to finish${d.title ? `: ${d.title}` : ""}`, "finish");
    const until = p.watch?.until ? daysBetween(today, p.watch.until) : null;
    if (until != null && until >= 0 && until <= 2)
      add(55, `watching, ${until === 0 ? "ends today" : `ends in ${until} day${until > 1 ? "s" : ""}`}${p.watch?.why ? `: ${p.watch.why}` : ""}`, "write");
    if (["core", "close", "new"].includes(p.ring) && ["thirsty", "wilting"].includes(p.thirst) && !p.waitingSince)
      add((p.thirst === "wilting" ? 50 : 35) + Math.min(15, (p.daysSince ?? 0) / (p.interval ?? 30)), since(p), "write");
    if (!why.length) continue;
    why.sort((a, b) => b.score - a.score);
    const score = why[0]!.score + why.slice(1).reduce((a, x) => a + x.score / 10, 0) + (p.pinned != null ? 10 : 0);
    out.push({ name: p.name, ring: p.ring, score: Math.round(score), why });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Today's first few as briefing lines: the name and the strongest reason, the rest after it. */
export const todayLines = (picks: TodayPick[], count = 3) =>
  picks
    .slice(0, count)
    .map((x) => `- ${x.name}: ${x.why.map((r) => r.text).join("; ")}`)
    .join("\n");
