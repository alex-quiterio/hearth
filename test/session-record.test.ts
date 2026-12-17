import { describe, expect, test } from "bun:test";
import { lately, recordTouch } from "../src/chat/session-record";
import { briefing, crossingStep } from "../src/hearth/briefing";
import { toolWrites } from "../src/chat/hearth-tools";
import { parseNote } from "../src/shared/note";
import { PATHS } from "../src/vault/layout";

describe("Hearth's record of what each chat wrote", () => {
  test("a note is recorded once per session, and the oldest sessions fall off", () => {
    let r = recordTouch({}, "a", "4 - Archive/kin/Kin map.md", "2026-12-16");
    r = recordTouch(r, "a", "4 - Archive/kin/Kin map.md", "2026-12-17");
    r = recordTouch(r, "a", "4 - Archive/kin/Hearth.md", "2026-12-17");
    expect(r.a).toEqual({ touched: ["4 - Archive/kin/Kin map.md", "4 - Archive/kin/Hearth.md"], last: "2026-12-17" });
    for (let i = 0; i < 70; i++) r = recordTouch(r, `s${i}`, "x.md", `2026-11-${String((i % 28) + 1).padStart(2, "0")}`);
    expect(Object.keys(r).length).toBe(60);
    expect(r.a).toBeDefined();
  });

  test("lately lists the chats before this one, newest first, with the notes they wrote", () => {
    const at = Date.parse("2026-12-17T12:00:00");
    const out = lately(
      [
        { id: "now", title: "this one", lastModified: at },
        { id: "b", title: "the bread oven,\n  plans", lastModified: at - 1000 },
        { id: "c", title: "x".repeat(200), lastModified: at - 2000 },
      ],
      { b: { touched: ["notes/Oven plans.md"], last: "2026-12-17" } },
      "now",
    );
    expect(out).not.toContain("this one");
    expect(out.split("\n")[0]).toBe("- 17 Dec · the bread oven, plans · wrote: Oven plans");
    expect(out.split("\n")[1]!.length).toBeLessThan(100);
    expect(lately([], {})).toBe("");
  });

  test("a Hearth tool counts as a write only when it did write", () => {
    expect(toolWrites("mcp__hearth__hearth_watch", { content: [{ type: "text", text: "watch Ana: done" }] })).toBe(PATHS.hearth);
    expect(toolWrites("mcp__hearth__hearth_unpin", [{ type: "text", text: "Not done: Ana is not pinned" }])).toBeNull();
    expect(toolWrites("mcp__hearth__hearth_tended", {})).toBe(PATHS.tendingLog);
    expect(toolWrites("mcp__hearth__hearth_now", {})).toBeNull();
    expect(toolWrites("mcp__hearth__hearth_now_set", {})).toBe(PATHS.hearth);
    expect(toolWrites("mcp__hearth__hearth_panels", {})).toBe(PATHS.hearth);
    expect(toolWrites("mcp__hearth__hearth_left_open", {})).toBeNull();
  });
});

describe("what a chat leaves open for the next", () => {
  test("is kept per session, shown under lately, and cleared with an empty line", async () => {
    const { recordOpen, recordTouch, lately } = await import("../src/chat/session-record");
    let r = recordTouch({}, "s1", "notes/Kites.md", "2026-12-16");
    r = recordOpen(r, "s1", "  the  kite letter is drafted, not sent ", "2026-12-17");
    expect(r.s1).toEqual({ touched: ["notes/Kites.md"], last: "2026-12-17", open: "the kite letter is drafted, not sent" });
    const past = [{ id: "s1", title: "Kite letter", lastModified: Date.UTC(2026, 11, 17) }];
    expect(lately(past, r)).toContain("wrote: Kites · left open: the kite letter is drafted, not sent");
    expect(recordOpen(r, "s1", "", "2026-12-18").s1).toEqual({ touched: ["notes/Kites.md"], last: "2026-12-18" });
  });
});

describe("a monthly step in the briefing", () => {
  const note = parseNote("---\ncheck: 2030-06-01\n---\n# C\n\n## Bottleneck\n\nwater\n\n## Step for the next 30 days\n\nPlant three rows of beans.\n\n## Open\n\nlater\n", 0);

  test("is read from its section, with the check date", () => {
    expect(crossingStep("Crossing 2030-05", note)).toEqual({ note: "Crossing 2030-05", step: "Plant three rows of beans.", check: "2030-06-01" });
    expect(crossingStep("x", parseNote("# no step\n", 0))).toBeNull();
  });

  test("and shows up with lately when there is any", () => {
    const b = briefing({
      home: null, principles: null, hearth: { exists: false, pinned: [], watch: [], now: [] }, today: "2026-12-17",
      crossing: crossingStep("Crossing 2030-05", note), lately: "- 16 Dec · a chat · wrote: Kin map",
    });
    expect(b).toContain("## The crossing's step (from [[Crossing 2030-05]], checked 2030-06-01)\n\nPlant three rows");
    expect(b).toContain("wrote: Kin map");
  });
});
