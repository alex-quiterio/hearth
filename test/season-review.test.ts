import { expect, test } from "bun:test";
import { parseNote } from "../src/shared/note";
import { addMonths, seasonReview } from "../src/inner/season-review";

const note = (rounds: string, fm = "every_months: 3") => parseNote(`---\n${fm}\n---\n# Season review\n\n## Questions\n\n- **A door**: which one?\n\n## Rounds\n\n${rounds}\n`, 0);

test("no note, no review; a note with no rounds is due", () => {
  expect(seasonReview(null, "2030-01-10")).toBeNull();
  expect(seasonReview(note(""), "2030-01-10")).toMatchObject({ state: "due", last: null, next: null });
});

test("an open round is carried on, whatever the last one says", () => {
  expect(seasonReview(note("### 2030-01-10 · open\n\nx\n\n### 2029-10-01\n\ny"), "2030-01-12")).toMatchObject({ state: "open", began: "2030-01-10", last: "2029-10-01" });
});

test("a finished round rests until its date comes, then is due that day", () => {
  const n = note("### 2030-01-10\n\nx");
  expect(seasonReview(n, "2030-04-09")).toMatchObject({ state: "resting", next: "2030-04-10" });
  expect(seasonReview(n, "2030-04-10")!.state).toBe("due");
});

test("the note sets the rhythm, and nonsense falls back to three months", () => {
  expect(seasonReview(note("### 2030-01-10", "every_months: 6"), "2030-02-01")!.next).toBe("2030-07-10");
  expect(seasonReview(note("### 2030-01-10", "every_months: often"), "2030-02-01")!.next).toBe("2030-04-10");
});

test("months keep the day, or the last one a short month has", () => {
  expect(addMonths("2029-11-30", 3)).toBe("2030-02-28");
  expect(addMonths("2029-12-25", 3)).toBe("2030-03-25");
});

test("no answer reaches the page", () => {
  expect(JSON.stringify(seasonReview(note("### 2030-01-10 · open\n\nmy private answer"), "2030-01-11"))).not.toContain("private");
});
