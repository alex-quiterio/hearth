import { describe, expect, test } from "bun:test";
import { heldMoments, isPlanned, parseTending, recordHeld, recordTended } from "../src/tending/tending-log";
import { holderLines, whoHolds } from "../src/kin/holders";
import { briefing } from "../src/hearth/briefing";

// Invented people and words only.
const T = "2026-05-20";
const NOW = Date.parse(`${T}T12:00:00Z`);
const DAY = 86_400_000;
const LOG = `---\nupdated: 2026-05-18\n---\n# Tending log\n\n## 2026-W21 · 2026-05-18\n\n- **Carrying · [[Juno Pell]]** (🌳). Gesture: soup. Outcome:\n`;
const juno = { name: "Juno Pell", linked: true };
const bram = { name: "Bram Teague", linked: false };

describe("Held lines in the Tending log", () => {
  test("a Held line joins this week's block, never fills a planned outcome, and is not a planned gesture", () => {
    const out = recordHeld(LOG, juno, "listened on the phone", T);
    expect(out).toContain("- **Carrying · [[Juno Pell]]** (🌳). Gesture: soup. Outcome:\n- **Held · [[Juno Pell]]** 2026-05-20, from Hearth. listened on the phone\n");
    const e = parseTending(out)[0]!.entries[1]!;
    expect(e).toMatchObject({ kind: "Held", name: "Juno Pell", outcome: "held" });
    expect(isPlanned(e)).toBe(false);
    // Marking tended afterwards still fills the planned gesture, not the Held line.
    expect(recordTended(out, juno, "", T)).toContain("Gesture: soup. Outcome: tended 2026-05-20.");
  });

  test("held moments read back newest first, with Alex's words", () => {
    const out = recordHeld(recordHeld(LOG, bram, "a long walk", "2026-05-18"), juno, "", T);
    expect(heldMoments(parseTending(out))).toEqual([
      { name: "Juno Pell", date: "2026-05-20", note: "" },
      { name: "Bram Teague", date: "2026-05-18", note: "a long walk" },
    ]);
  });
});

describe("who holds Alex, recomputed from what happened", () => {
  const people = [
    { name: "Juno Pell", ring: "close" },
    { name: "Bram Teague", ring: "core" },
    { name: "Ottilie Marsh", ring: "core" },
    { name: "Wren Okafor", ring: "warm" },
  ];

  test("being held weighs most and fades with time; reaching first counts; closeness alone does not", () => {
    const holders = whoHolds({
      people,
      held: [
        { name: "Juno Pell", date: "2026-05-18", note: "listened" },
        { name: "Bram Teague", date: "2026-01-10", note: "" },
      ],
      cameFirst: [{ name: "Wren Okafor", month: 3, season: 4, last: NOW - 2 * DAY }],
      today: T,
      now: NOW,
    });
    expect(holders.map((h) => h.name)).toEqual(["Juno Pell", "Wren Okafor", "Bram Teague"]);
    expect(holders[0]!.why).toEqual(["held you 2 days ago (listened)"]);
    expect(holders[1]!.why).toEqual(["reached for you first 3 times this month"]);
    expect(holders.find((h) => h.name === "Ottilie Marsh")).toBeUndefined();
  });

  test("the briefing says so gently when nobody has held Alex for a while, or yet", () => {
    expect(holderLines([], [], T)).toContain("Nobody recorded as holding Alex yet");
    expect(holderLines([], [{ name: "Juno Pell", date: "2026-04-01", note: "" }], T)).toBe("- Nobody recorded as holding Alex for 49 days.");
    const b = briefing({ home: null, principles: null, hearth: { exists: false, pinned: [], watch: [], now: [] }, today: T, held: "- Juno Pell: held you yesterday" });
    expect(b).toContain("## Who holds Alex");
    expect(b).toContain("never recite it");
  });
});
