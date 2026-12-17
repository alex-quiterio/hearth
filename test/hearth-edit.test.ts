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
  - what: a plan
    why: for the kite season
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
