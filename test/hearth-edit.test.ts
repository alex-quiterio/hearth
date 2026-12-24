import { describe, expect, test } from "bun:test";
import { appendChange, editHearth, scalar } from "../src/hearth/hearth-edit";
import { frontmatterOf } from "../src/shared/note";

const NOTE = `---
tags: [kin]
updated: 2026-12-01
pinned:
  - name: Ana
    why: held close ("always")
watch:
  - name: Bea
    why: ball with her
    until: 2026-12-20
  - name: Caio
    why: quiet, nothing owed
now:
  - what: a kite
    why: for the windy days
panels: [focus, rings]
inner:
  veiled: true
---
# Hearth

## Changes

- 2026-12-01 · seeded

## Later

kept
`;

const T = "2026-12-17";
const lines = (s: string) => new Set(s.split("\n"));
const added = (a: string, b: string) => b.split("\n").filter((l) => !lines(a).has(l));
const removed = (a: string, b: string) => a.split("\n").filter((l) => !lines(b).has(l));

describe("Hearth's own edits to Hearth.md", () => {
  test("watching someone new adds one entry, one Changes line and bumps updated, nothing else", () => {
    const out = editHearth(NOTE, { op: "watch", name: "Duda", why: "new: said hi", until: "2026-12-30" }, "Duda watched, she wrote first", T);
    expect(added(NOTE, out)).toEqual(["updated: 2026-12-17", "  - name: Duda", '    why: "new: said hi"', "    until: 2026-12-30", "- 2026-12-17 · Duda watched, she wrote first"]);
    expect(removed(NOTE, out)).toEqual(["updated: 2026-12-01"]);
    expect(out).toContain("## Later\n\nkept");
  });

  test("rewriting an entry keeps its place and the name as written; case does not matter", () => {
    const out = editHearth(NOTE, { op: "watch", name: "bea", why: "her move now" }, "Bea: her move", T);
    const fm = frontmatterOf(out);
    expect(fm.watch.map((w: { name: string }) => w.name)).toEqual(["Bea", "Caio"]);
    expect(fm.watch[0]).toEqual({ name: "Bea", why: "her move now" });
  });

  test("unwatch and unpin remove only that entry; an empty list is written as []", () => {
    const one = editHearth(NOTE, { op: "unpin", name: "Ana" }, "Ana unpinned", T);
    expect(frontmatterOf(one).pinned).toEqual([]);
    expect(one).toContain("pinned: []\nwatch:");
    const two = editHearth(NOTE, { op: "unwatch", name: "Caio" }, "Caio rests", T);
    expect(frontmatterOf(two).watch.map((w: { name: string }) => w.name)).toEqual(["Bea"]);
  });

  test("refuses what it cannot do cleanly, and says why", () => {
    expect(() => editHearth(NOTE, { op: "unwatch", name: "Zed" }, "x", T)).toThrow("not watched");
    expect(() => editHearth(NOTE, { op: "pin", name: "Ana", why: "x" }, "  ", T)).toThrow("## Changes");
    expect(() => editHearth("---\nwatch: [\n---\n", { op: "unwatch", name: "Bea" }, "x", T)).toThrow("does not parse");
    expect(() => editHearth("no frontmatter", { op: "unwatch", name: "Bea" }, "x", T)).toThrow("no frontmatter");
  });

  test("a value is quoted only when plain YAML would read it differently", () => {
    for (const s of ['said "hi" today', "Alex's reel (fun)", "a: b", "#tag", "yes", "2026", '"quoted"', " pad", "x #y", "ends:"])
      expect(frontmatterOf(`---\nv: ${scalar(s)}\n---\n`).v).toBe(s);
    expect(scalar('said "hi" today')).toBe('said "hi" today');
    expect(scalar("yes")).toBe('"yes"');
  });

  test("Changes gets a section when it has none, and lines are flattened", () => {
    expect(appendChange("# H\n", T, "a\nb")).toBe("# H\n\n## Changes\n\n- 2026-12-17 · a b\n");
  });
});

describe("Now and panels, through the same checked edit", () => {
  test("a new Now item is added at the end, with its date left plain", () => {
    const out = editHearth(NOTE, { op: "now", what: "the bread oven", why: "fire it once before frost", until: "2026-12-28" }, "bread oven added", T);
    expect(added(NOTE, out)).toEqual(["updated: 2026-12-17", "  - what: the bread oven", "    why: fire it once before frost", "    until: 2026-12-28", "- 2026-12-17 · bread oven added"]);
    expect(frontmatterOf(out).now).toHaveLength(2);
  });

  test("rewriting one keeps the fields left out, and an empty one drops", () => {
    const one = editHearth(NOTE, { op: "now", what: "A Kite", run: "help me fold it" }, "kite gets a button", T);
    expect(frontmatterOf(one).now).toEqual([{ what: "a kite", why: "for the windy days", run: "help me fold it" }]);
    const two = editHearth(one, { op: "now", what: "a kite", why: "" }, "kite why dropped", T);
    expect(frontmatterOf(two).now).toEqual([{ what: "a kite", run: "help me fold it" }]);
  });

  test("a new item about someone Now already names shows the existing one, unless it is said to be separate", () => {
    const one = editHearth(NOTE, { op: "now", what: "the kite for Zuri", why: "Glue first. No paint yet", until: "2026-12-28" }, "kite added", T);
    for (const what of ["string for Zuri", "zuri, the blue tail"])
      expect(() => editHearth(one, { op: "now", what }, "x", T)).toThrow('"the kite for Zuri" (until 2026-12-28): Glue first.');
    expect(frontmatterOf(editHearth(one, { op: "now", what: "Zuri's ladder", separate: true }, "ladder added", T)).now).toHaveLength(3);
    // Rewriting the item itself, and items that share only ordinary words, go straight through.
    expect(frontmatterOf(editHearth(one, { op: "now", what: "The kite for zuri", why: "still true" }, "x", T)).now).toHaveLength(2);
    expect(frontmatterOf(editHearth(one, { op: "now", what: "The bread with the windy oven" }, "x", T)).now).toHaveLength(3);
  });

  test("dropping one, or one that is not there", () => {
    const out = editHearth(NOTE, { op: "unnow", what: "a kite" }, "kite flown", T);
    expect(out).toContain("now: []");
    expect(() => editHearth(NOTE, { op: "unnow", what: "a boat" }, "x", T)).toThrow('there is no Now item "a boat"');
  });

  test("panels: reordered on their one line, and only known panels, once each", () => {
    const out = editHearth(NOTE, { op: "panels", panels: ["rings", "focus", "tending"] }, "rings first", T);
    expect(added(NOTE, out)).toEqual(["updated: 2026-12-17", "panels: [rings, focus, tending]", "- 2026-12-17 · rings first"]);
    expect(() => editHearth(NOTE, { op: "panels", panels: ["rings", "garden"] }, "x", T)).toThrow("no panel called garden");
    expect(() => editHearth(NOTE, { op: "panels", panels: ["rings", "rings"] }, "x", T)).toThrow("twice");
    expect(() => editHearth(NOTE, { op: "panels", panels: [] }, "x", T)).toThrow("at least one");
  });
});
