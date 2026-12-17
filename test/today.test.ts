import { describe, expect, test } from "bun:test";
import { todayLines, todayQueue } from "../src/garden/today";
import { briefing } from "../src/hearth/briefing";

const T = "2026-03-10";
const NOW = Date.parse(`${T}T12:00:00Z`);
const DAY = 86_400_000;

// Only the fields the ranking reads; the rest of a plant does not matter here.
const plant = (name: string, over: Record<string, unknown> = {}) =>
  ({ name, ring: "warm", lastTended: null, waitingSince: null, replyWithin: 3, nextBirthday: null, watch: null, thirst: "fresh", daysSince: 3, interval: 14, pinned: null, lastHeard: null, ...over }) as any;

describe("Today, ranked on the server as the page ranks it", () => {
  test("a reply waiting beats a silence, a birthday today beats both, and quiet people stay off", () => {
    const picks = todayQueue({
      plants: [
        plant("Wren Okafor", { ring: "close", thirst: "wilting", daysSince: 40 }),
        plant("Juno Pell", { waitingSince: NOW - 2 * DAY }),
        plant("Ottilie Marsh", { nextBirthday: { in: 0 } }),
        plant("Bram Teague"),
      ],
      thisWeek: [],
      drafts: [],
      today: T,
      now: NOW,
    });
    expect(picks.map((x) => x.name)).toEqual(["Ottilie Marsh", "Juno Pell", "Wren Okafor"]);
    expect(picks[1]!.why[0]).toMatchObject({ act: "reply", text: "wrote 2 days ago, waiting on you" });
    expect(picks[2]!.why[0]!.text).toBe("40 days since you were in touch");
  });

  test("this week's tending, a recent draft and a watch ending soon each count; an old draft does not", () => {
    const picks = todayQueue({
      plants: [plant("Juno Pell"), plant("Bram Teague"), plant("Ottilie Marsh", { watch: { why: "the seed swap", until: "2026-03-11" } })],
      thisWeek: [{ name: "Juno Pell", gesture: "send the kite photo", done: false }],
      drafts: [{ name: "Bram Teague", date: "2026-02-01", title: "old" }],
      today: T,
      now: NOW,
    });
    expect(picks.map((x) => [x.name, x.why[0]!.text])).toEqual([
      ["Juno Pell", "this week's tending: send the kite photo"],
      ["Ottilie Marsh", "watching, ends in 1 day: the seed swap"],
    ]);
  });

  test("someone tended today drops off, unless they wrote back since", () => {
    const tended = plant("Juno Pell", { lastTended: T, thirst: "wilting", ring: "core" });
    const wroteBack = plant("Wren Okafor", { lastTended: T, waitingSince: NOW - DAY / 4 });
    const picks = todayQueue({ plants: [tended, wroteBack], thisWeek: [], drafts: [], today: T, now: NOW });
    expect(picks.map((x) => x.name)).toEqual(["Wren Okafor"]);
  });

  test("the briefing carries the first few, with a rule to offer one, never the list", () => {
    const picks = todayQueue({ plants: [plant("Juno Pell", { waitingSince: NOW - DAY })], thisWeek: [], drafts: [], today: T, now: NOW });
    expect(todayLines(picks)).toBe("- Juno Pell: wrote yesterday, waiting on you");
    const b = briefing({ home: null, principles: null, hearth: { exists: false, pinned: [], watch: [], now: [] }, today: T, reach: todayLines(picks) });
    expect(b).toContain("## Today, by Hearth's own ranking");
    expect(b).toContain("Offer one, never the list");
    expect(b).toContain("- Juno Pell: wrote yesterday, waiting on you");
  });
});
