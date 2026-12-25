import { expect, test } from "bun:test";
import { firstAct } from "../src/land/act";
import { northStars } from "../src/land/stars";
import { parseNote } from "../src/shared/note";

// Invented content only.
const note = (fm = "checked: 2031-01-05", aloud = "") =>
  parseNote(`---\n${fm}\n---\n# North stars\n\n## Stars\n\n### 1. Bees\n> a hive by the wall\n\nNow: one empty box\nNext: ask the beekeeper\n\n### 2. Mill\n> it turns again\n\nNow:\nNext: oil\n\n### 3. Kite\n### 4. Boat\n\n## To say out loud\n\n${aloud}\n`, 0);

test("tags come off the act in any order, other brackets stay", () => {
  expect(firstAct("- [x] old\n- [ ] paint the gate (green) (star: Bees) (moved 2) (by 2031-01-09)")).toEqual({ text: "paint the gate (green)", star: "Bees", moved: 2, by: "2031-01-09" });
  expect(firstAct("- [x] old")).toBeNull();
});

test("at most three stars, and an empty line stays empty", () => {
  const s = northStars(note(), "2031-01-06")!;
  expect(s.stars.map((x) => x.name)).toEqual(["Bees", "Mill", "Kite"]);
  expect(s.stars[0]).toEqual({ name: "Bees", sentence: "a hive by the wall", now: "one empty box", next: "ask the beekeeper" });
  expect(s.stars[1]!.now).toBe("");
});

test("the check comes on the first Sunday after the last one, and waits", () => {
  // 2031-01-05 is a Sunday.
  expect(northStars(note(), "2031-01-11")!.check).toEqual({ on: "2031-01-12", due: false });
  expect(northStars(note(), "2031-01-14")!.check).toEqual({ on: "2031-01-12", due: true });
  expect(northStars(note("tags: []"), "2031-01-05")!.check).toEqual({ on: "2031-01-05", due: true });
});

test("witness, quiet and the one thing to say", () => {
  expect(northStars(note("witness:\nquiet: false"), "2031-01-06")).toMatchObject({ witness: null, quiet: false, aloud: null });
  expect(northStars(note("witness: Old Tom\nquiet: true", "- [ ] Miller: the roof leaks (by 2031-02-01)"), "2031-01-06")).toMatchObject({ witness: "Old Tom", quiet: true, aloud: { text: "Miller: the roof leaks", by: "2031-02-01" } });
  expect(northStars(null, "2031-01-06")).toBeNull();
});

test("the quiet text is the note's own, without what is meant for the chat", () => {
  const n = parseNote("---\nquiet: true\n---\n## Stars\n\n## When it's quiet\n\nfeed the geese\n\n### For the chat\n\nhum\n\n## Changes\n", 0);
  expect(northStars(n, "2031-01-06")!.quietText).toBe("feed the geese");
});
