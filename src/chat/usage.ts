import { addDays, type IsoDate } from "../shared/dates";
import { lastTotal, spentOn, type RunLine } from "./run-log";

// What Hearth's own use comes to, for the Usage panel. Pure: log lines in, dollars out (the SDK's estimate, not a bill).

/** One run of Hearth's own loops, kept apart from the chat turns so it never counts toward the day's chat budget. */
export type AloneLine = { at: string; kind: "night" | "morning"; model: string | null; costUsd: number | null };

export type Usage = {
  /** The open conversation, or null when there is none or it has no finished turn yet. */
  chat: number | null;
  today: number;
  /** The last seven days, today included. */
  week: number;
  /** The chats that spent the most in those seven days, heaviest first: only what they spent inside them. */
  heaviest: { session: string; costUsd: number }[];
  /** This calendar month so far. */
  month: number;
  /** The part of the month that was the night and the morning. */
  monthAlone: number;
  /** The first day anything was logged, or null when nothing was. */
  since: IsoDate | null;
  /** The most a day of chat turns may spend, and what they have spent of it; null when no limit is set. */
  limit: { dayUsd: number; spent: number } | null;
};

export const HEAVIEST = 3;

type Cost = Pick<RunLine, "at" | "costUsd">;

export function usage(o: {
  runs: Pick<RunLine, "at" | "session" | "costUsd" | "costTotalUsd">[];
  alone: AloneLine[];
  session: string | null;
  today: IsoDate;
  dayUsd: number | null;
  dayOf: (at: string) => IsoDate;
}): Usage {
  const between = (lines: Cost[], from: IsoDate) =>
    lines.reduce((sum, l) => {
      const day = o.dayOf(l.at);
      return sum + (typeof l.costUsd === "number" && day >= from && day <= o.today ? l.costUsd : 0);
    }, 0);
  const all: Cost[] = [...o.runs, ...o.alone];
  const weekStart = addDays(o.today, -6);
  const bySession = Map.groupBy(o.runs.filter((r) => r.session), (r) => r.session!);
  const heaviest = [...bySession]
    .map(([session, runs]) => ({ session, costUsd: between(runs, weekStart) }))
    .filter((h) => h.costUsd > 0)
    .sort((a, b) => b.costUsd - a.costUsd)
    .slice(0, HEAVIEST);
  const monthStart = `${o.today.slice(0, 7)}-01`;
  return {
    chat: o.session ? lastTotal(o.runs, o.session) : null,
    today: between(all, o.today),
    week: between(all, weekStart),
    heaviest,
    month: between(all, monthStart),
    monthAlone: between(o.alone, monthStart),
    since: all.map((l) => o.dayOf(l.at)).sort()[0] ?? null,
    limit: o.dayUsd === null ? null : { dayUsd: o.dayUsd, spent: spentOn(o.runs, o.today, o.dayOf) },
  };
}
