import { describe, expect, test } from "bun:test";
import { dailyDue } from "../src/app/daily";
import { morningBriefing, morningNote, morningSpent, morningWithout, parseMorning, morningPrompt, quietMorning, tail, type MorningInputs } from "../src/morning/morning";
import { briefing } from "../src/hearth/briefing";

// Made-up people and threads only.
const quiet: MorningInputs = { day: "2030-03-06", people: [], promises: [], watch: [], drafts: [], proposals: "" };

describe("Hearth's morning", () => {
  test("a note's tail starts on a whole line", () => {
    const text = Array.from({ length: 200 }, (_, i) => `line ${i}`).join("\n");
    const t = tail(text, 100);
    expect(t.length).toBeLessThanOrEqual(100);
    expect(t.split("\n")[0]).toMatch(/^line \d+$/);
    expect(t.endsWith("line 199")).toBe(true);
    expect(tail("  short  ")).toBe("short");
  });

  test("nothing to reach, due or waiting is a quiet morning", () => {
    expect(quietMorning(quiet)).toBe(true);
    expect(quietMorning({ ...quiet, promises: ["- send the photos · due today"] })).toBe(false);
    expect(quietMorning({ ...quiet, proposals: "From the night…" })).toBe(true);
  });

  test("the prompt carries each person's reasons and thread", () => {
    const p = morningPrompt({ ...quiet, people: [{ name: "Sol Novo", ring: "new", why: ["asked about the class"], thread: "## Friday class\nEstado: **Enviado.**" }, { name: "Lena", ring: "warm", why: [], thread: null }] });
    expect(p).toContain("### Sol Novo (new)\nHearth's reasons: asked about the class");
    expect(p).toContain("## Friday class");
    expect(p).toContain("(no conversation note)");
    expect(p).toContain("## Promises still open\n\n(none)");
  });

  test("the page reaches the briefing without its frame", () => {
    const note = morningNote({ day: "2030-03-06", body: "## Today\n### Sol Novo\nWhy.\n> Olá!", model: "opus", people: 1 });
    expect(note).toStartWith("---\ntype: [hearth-morning]\nday: 2030-03-06\npeople: 1\n");
    const b = morningBriefing(note);
    expect(b).toBe("## Today\n### Sol Novo\nWhy.\n> Olá!");
    expect(briefing({ home: null, principles: null, hearth: { exists: false, pinned: [], watch: [], now: [] }, today: "2030-03-06", morning: b })).toContain("This morning's page");
    expect(morningBriefing(null)).toBe("");
  });

  test("a daily job is due once a day after its hour, and not when done", () => {
    const at = new Date(2030, 2, 6, 8, 30), before = new Date(2030, 2, 6, 8, 29);
    expect(dailyDue(at, "08:30", null, false)).toBe(true);
    expect(dailyDue(before, "08:30", null, false)).toBe(false);
    expect(dailyDue(at, "08:30", "2030-03-06", false)).toBe(false);
    expect(dailyDue(at, "08:30", "2030-03-05", true)).toBe(false);
  });

  test("someone set aside after the page was written loses their card, on the page and in the briefing", () => {
    const note = morningNote({ day: "2030-03-06", body: "## Today\n\n### Sol Novo\nAsked about the class.\n> Olá Sol!\n\n### Lena Brook\nWrote on Monday.\n> hi lena\n\n## Also\n- A watch ends tomorrow.", model: "opus", people: 2 });
    expect(morningWithout(note, new Set())).toBe(note);
    const less = morningWithout(note, new Set(["sol novo"]));
    expect(parseMorning(less)).toEqual({ people: [{ name: "Lena Brook", why: "Wrote on Monday.", draft: "hi lena" }], promises: [], also: ["A watch ends tomorrow."] });
    expect(morningBriefing(less)).not.toContain("Sol");
    const none = morningWithout(note, new Set(["sol novo", "lena brook"]));
    expect(morningBriefing(none)).toBe("## Also\n- A watch ends tomorrow.");
    const only = morningNote({ day: "2030-03-06", body: "## Today\n### Sol Novo\nWhy.\n> Olá!", model: "opus", people: 1 });
    expect(morningBriefing(morningWithout(only, new Set(["sol novo"])))).toBe("");
    expect(parseMorning(morningWithout(only, new Set(["sol novo"]))).people).toEqual([]);
  });

  test("once Alex has written to someone, the briefing drops their first line and says when", () => {
    const note = morningNote({ day: "2030-03-06", body: "## Today\n\n### Sol Novo\nAsked about the class.\n> Olá Sol!\n\n### Lena Brook\nWrote on Monday.\n> hi lena\n\n## Also\n- A watch ends tomorrow.", model: "opus", people: 2 });
    expect(morningSpent(note, {})).toBe(note);
    expect(morningSpent(note, { "Sol Novo": { sentAt: null } })).toBe(note);
    const b = morningBriefing(morningSpent(note, { "Sol Novo": { sentAt: new Date(2030, 2, 6, 9, 5).getTime() } }));
    expect(b).not.toContain("Olá Sol!");
    expect(b).toContain("Asked about the class.\n(Alex already wrote to them today at 09:05");
    expect(b).toContain("### Lena Brook\nWrote on Monday.\n> hi lena");
    expect(b).toEndWith("## Also\n- A watch ends tomorrow.");
    // The last person on a page with nothing after them.
    const last = morningBriefing(morningSpent(note.replace(/## Also\n.*\n/, ""), { "Lena Brook": { sentAt: 1 } }));
    expect(last).not.toContain("hi lena");
    expect(last).toContain("> Olá Sol!");
  });
});
