import { expect, test } from "bun:test";
import { parseNote } from "../src/shared/note";
import { season } from "../src/land/season";

// Invented content only.
const note = (week: string, mine = "1. **Bees:** one hive\n2. **Mill:** oil the door", fm = "from: 2031-01-01\nuntil: 2031-03-25") =>
  parseNote(`---\n${fm}\n---\n# My season\n\n> fewer jars, more honey\n\n## Mine\n\n${mine}\n\n## This week\n\n${week}\n`, 0);

test("the sentence, the lines that are mine and the days left", () => {
  expect(season(note("- [ ] paint the gate"), "2031-03-20")).toEqual({
    sentence: "fewer jars, more honey",
    mine: ["**Bees:** one hive", "**Mill:** oil the door"],
    act: { text: "paint the gate", by: null, star: null, moved: 0 },
    from: "2031-01-01",
    until: "2031-03-25",
    daysLeft: 5,
  });
});

test("one act only: the first open box, with its day", () => {
  expect(season(note("- [x] sweep\n- [ ] paint the gate (by 2031-01-09)\n- [ ] mow"), "2031-01-02")!.act).toMatchObject({ text: "paint the gate", by: "2031-01-09" });
  expect(season(note("- [x] sweep"), "2031-01-02")!.act).toBeNull();
});

test("never more than three", () => {
  expect(season(note("", "1. a\n2. b\n3. c\n4. d"), "2031-01-02")!.mine).toEqual(["a", "b", "c"]);
});

test("no note, no season; no end date, no count", () => {
  expect(season(null, "2031-01-02")).toBeNull();
  expect(season(note("", "1. a", "tags: []"), "2031-01-02")).toMatchObject({ until: null, daysLeft: null });
});
