import { describe, expect, test } from "bun:test";
import { editHearth } from "../src/hearth/hearth-edit";
import { briefing, dueWords, promiseLines } from "../src/hearth/briefing";
import { todayQueue } from "../src/garden/today";
import { forecast } from "../src/forecast/forecast";
import { frontmatterOf } from "../src/shared/note";

// Invented people and words only.
const NOTE = `---
updated: 2026-04-01
watch:
  - name: Juno Pell
    why: ball with her
now: []
panels: [focus]
---
# Hearth

## Changes

- 2026-04-01 · seeded
`;

const T = "2026-04-10";
const NOW = Date.parse(`${T}T12:00:00Z`);
const plant = (name: string, over: Record<string, unknown> = {}) =>
  ({ name, ring: "warm", lastTended: null, waitingSince: null, replyWithin: 3, nextBirthday: null, watch: null, thirst: "fresh", daysSince: 3, interval: 14, pinned: null, lastHeard: null, ...over }) as any;

describe("promises in Hearth.md, through the same checked edit", () => {
  test("a new promise is written with its date plain, soonest due first, and logged", () => {
    const one = editHearth(NOTE, { op: "promise", what: "send the seed packets", to: "Juno Pell", due: "2026-04-20" }, "promised Juno the seeds", T);
    const two = editHearth(one, { op: "promise", what: "fix the gate", due: "2026-04-12", why: "said so at the market" }, "the gate, by Sunday", T);
    expect(two).toContain("promises:\n  - what: fix the gate\n    due: 2026-04-12\n    why: said so at the market\n  - what: send the seed packets\n    to: Juno Pell\n    due: 2026-04-20");
    expect(frontmatterOf(two).watch).toEqual(frontmatterOf(NOTE).watch);
    expect(two).toContain("- 2026-04-10 · the gate, by Sunday");
  });

  test("a new due is a renegotiation: the rest stays; closing removes only that one", () => {
    const one = editHearth(NOTE, { op: "promise", what: "send the seed packets", to: "Juno Pell", due: "2026-04-20" }, "x", T);
    const moved = editHearth(one, { op: "promise", what: "Send the seed packets", due: "2026-04-25" }, "moved, told Juno", T);
    expect(frontmatterOf(moved).promises).toEqual([{ what: "send the seed packets", to: "Juno Pell", due: "2026-04-25" }]);
    const kept = editHearth(moved, { op: "unpromise", what: "send the seed packets" }, "kept: posted", T);
    expect(kept).toContain("promises: []");
    expect(() => editHearth(kept, { op: "unpromise", what: "a boat" }, "x", T)).toThrow('there is no promise "a boat"');
  });

  test("a promise with no date is refused: it could never come due", () => {
    expect(() => editHearth(NOTE, { op: "promise", what: "call more" }, "x", T)).toThrow("needs a due date");
  });
});

describe("where open promises show", () => {
  const promises = [
    { what: "send the seed packets", to: "Juno Pell", due: "2026-04-11" },
    { what: "fix the gate", due: "2026-04-08", why: "said so at the market" },
    { what: "return the ladder", to: "Bram Teague", due: "2026-04-30" },
  ];

  test("the briefing lists them soonest first, late ones marked", () => {
    expect(dueWords("2026-04-10", T)).toBe("due today");
    expect(dueWords("2026-04-11", T)).toBe("due tomorrow (11 Apr)");
    expect(dueWords("2026-04-07", T)).toBe("3 days late (7 Apr)");
    expect(promiseLines(promises, T)).toEqual([
      "- fix the gate, 2 days late (8 Apr): said so at the market",
      "- send the seed packets (to Juno Pell), due tomorrow (11 Apr)",
      "- return the ladder (to Bram Teague), due in 20 days (30 Apr)",
    ]);
    const b = briefing({ home: null, principles: null, hearth: { exists: true, pinned: [], watch: [], now: [], promises }, today: T });
    expect(b).toContain("## Promises still open");
    expect(b).toContain("never dropped quietly");
  });

  test("Today raises a person when a promise to them is due within two days, even if tended today", () => {
    const picks = todayQueue({
      plants: [plant("Juno Pell", { lastTended: T }), plant("Bram Teague")],
      thisWeek: [],
      drafts: [],
      promises,
      today: T,
      now: NOW,
    });
    expect(picks.map((x) => [x.name, x.why[0]!.text])).toEqual([["Juno Pell", "a promise due tomorrow: send the seed packets"]]);
  });

  test("the forecast shows them on their day, and a late one stays carried until closed", () => {
    const f = forecast({ people: [], watch: [], now: [], promises, experiments: [] }, T);
    expect(f.days[1]!.events).toEqual([{ kind: "promise", name: "Juno Pell", what: "Promise to Juno Pell: send the seed packets", why: "", run: null }]);
    const later = forecast({ people: [], watch: [], now: [], promises, experiments: [] }, "2026-05-01");
    expect(later.carried.map((e) => e.what)).toEqual(["Promise: fix the gate", "Promise to Juno Pell: send the seed packets", "Promise to Bram Teague: return the ladder"]);
  });
});
