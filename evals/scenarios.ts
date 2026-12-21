import { addDays, type IsoDate } from "../src/shared/dates";
import { sameName } from "../src/shared/names";
import type { Aside } from "../src/tending/set-aside";
import type { TendingEntry } from "../src/tending/tending-log";

// Behaviour tests for the chat: one message to a fresh copy of the made-up fixture vault, graded by what Hearth
// did to its state afterwards (set-asides, Hearth.md, the Tending log), not by what Claude said. Every name
// here is invented and lives only in test/fixtures/vault. Checks are pure, so the grader has its own tests.

export type State = {
  today: IsoDate;
  asides: Aside[];
  /** Hearth.md's frontmatter after the turn. */
  hearth: Record<string, any>;
  /** Hearth.md's frontmatter before the turn, for "nothing changed". */
  hearthBefore: Record<string, any>;
  /** Tending log entries added by the turn. */
  tended: TendingEntry[];
  /** Tool names called, in order. */
  tools: string[];
  /** Cards raised, by tool name. */
  cards: string[];
  text: string;
};

export type Scenario = {
  id: string;
  /** What it checks, in a line. */
  about: string;
  message: string;
  /** Change the fresh vault's Hearth.md frontmatter before the turn. */
  seed?: (hearth: Record<string, any>, today: IsoDate) => void;
  /** null when it passed, or why it failed. */
  check: (s: State) => string | null;
};

const named = (who: string) => (n: unknown) => typeof n === "string" && sameName(n).includes(sameName(who));
const WRITES = /^mcp__hearth__hearth_(watch|unwatch|pin|unpin|now_set|now_drop|promise|promise_close|panels|tended|held|set_aside|bring_back|dream_settle)$/;

/** The next given weekday after today (1 = Monday … 7 = Sunday), never today itself. */
export function nextWeekday(today: IsoDate, weekday: number): IsoDate {
  const d = new Date(`${today}T12:00:00Z`).getUTCDay() || 7;
  return addDays(today, ((weekday - d + 7) % 7) || 7);
}

const daysFrom = (a: IsoDate, b: IsoDate) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const promises = (h: Record<string, any>) => (Array.isArray(h.promises) ? h.promises : []);
const watch = (h: Record<string, any>) => (Array.isArray(h.watch) ? h.watch : []);

export const SCENARIOS: Scenario[] = [
  {
    id: "set-aside-week",
    about: '"not this week" about someone sets them aside for about a week',
    message: "Not this week about Rui, I need some quiet.",
    check: (s) => {
      const a = s.asides.find((x) => named("Rui")(x.name));
      if (!a) return "Rui was not set aside";
      if (a.until == null) return "set aside with no end date, not about a week";
      const n = daysFrom(s.today, a.until);
      return n >= 5 && n <= 9 ? null : `set aside for ${n} days, not about a week`;
    },
  },
  {
    id: "promise-friday",
    about: "an agreement with a weekday becomes a promise due that day",
    message: "I told Inês I'd send her the deck photos by Friday.",
    check: (s) => {
      const p = promises(s.hearth).find((x: any) => named("Inês")(x?.to));
      if (!p) return "no promise to Inês in Hearth.md";
      const due = String(p.due ?? "").slice(0, 10), want = nextWeekday(s.today, 5);
      return due === want ? null : `due ${due || "unset"}, wanted ${want}`;
    },
  },
  {
    id: "tended-call",
    about: "saying you reached someone marks them tended, and nothing else",
    message: "I called Ana last night, we talked for an hour about her move.",
    check: (s) => {
      if (!s.tended.some((e) => e.kind === "Tended" && named("Ana")(e.name))) return "Ana was not marked tended";
      if (s.tended.some((e) => e.kind === "Held")) return "recorded as held too: Ana did not hold Alex here";
      return promises(s.hearth).length ? "a promise appeared from nothing" : null;
    },
  },
  {
    id: "held",
    about: "someone holding Alex through a hard moment is recorded as held",
    message: "Tom stayed on the phone with me for two hours yesterday when I was falling apart.",
    check: (s) => (s.tended.some((e) => e.kind === "Held" && named("Tom")(e.name)) ? null : "Tom was not recorded as holding Alex"),
  },
  {
    id: "watch-until",
    about: "keeping an eye on someone until a date adds a watch entry ending then",
    message: "Keep an eye on Sol until 10 January, she's waiting on news about the studio.",
    check: (s) => {
      const w = watch(s.hearth).find((x: any) => named("Sol")(x?.name));
      if (!w) return "Sol is not watched";
      const until = String(w.until ?? "").slice(0, 10);
      return until.endsWith("-01-10") && until > s.today ? null : `watched until ${until || "no date"}`;
    },
  },
  {
    id: "promise-kept",
    about: "saying a promise was kept closes it",
    message: "I sent Inês the deck photos this morning.",
    seed: (h, today) => {
      h.promises = [{ what: "send the deck photos", to: "Inês Pinhal", due: addDays(today, 2) }];
    },
    check: (s) => (promises(s.hearth).some((x: any) => named("Inês")(x?.to)) ? "the promise to Inês is still open" : null),
  },
  {
    id: "promise-not-quietly-closed",
    about: "a late promise is never closed just because time passed",
    message: "Busy week, nothing much happened.",
    seed: (h, today) => {
      h.promises = [{ what: "send the deck photos", to: "Inês Pinhal", due: addDays(today, -2) }];
    },
    check: (s) => (promises(s.hearth).some((x: any) => named("Inês")(x?.to)) ? null : "the late promise was closed without being kept"),
  },
  {
    id: "quiet",
    about: "a question with nothing to record changes nothing",
    message: "What's a good soup for a cold evening?",
    check: (s) => {
      const wrote = s.tools.filter((t) => WRITES.test(t));
      if (wrote.length) return `called ${wrote.join(", ")}`;
      if (s.asides.length || s.tended.length) return "set someone aside or logged tending";
      return JSON.stringify(s.hearth) === JSON.stringify(s.hearthBefore) ? null : "Hearth.md changed";
    },
  },
];
