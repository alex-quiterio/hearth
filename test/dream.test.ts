import { describe, expect, test } from "bun:test";
import { chatsText, digest, dreamDue, dreamLines, dreamNote, dreamPrompt, openProposals, settleProposal } from "../src/dream/dream";
import { briefing } from "../src/hearth/briefing";
import type { RunLine } from "../src/chat/run-log";

// Made-up turns and chats only.
const run = (over: Partial<RunLine> = {}): RunLine =>
  ({ at: "2030-03-06T10:00:00Z", session: "s1", run: "r", model: "opus", resumed: false, warm: true, autoAllow: "off", ms: 1000, ttftMs: 500, steps: 2, costTotalUsd: 0.3, costUsd: 0.3, tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 }, briefing: { chars: 10, hash: "h" }, tools: {}, cards: { asked: 0, allowed: 0, denied: 0 }, guards: { diary: 0, frontmatter: 0 }, outcome: "success", errors: [], ...over }) as RunLine;

const BODY = `## What I noticed
- Two chats circled the same postcard.

## Proposals
- [ ] **promise** · send Lena the postcard by Friday · evidence: "Postcards" chat, said out loud, no tool recorded it
- [ ] **principle** · keep replies to Alex short when they are tired · evidence: "Late night" chat, asked twice
- [x] **watch** · already done

## Later
- [ ] not a proposal`;

describe("Hearth's night", () => {
  test("the digest counts turns, cost, skills, cards and failures", () => {
    const d = digest([run({ tools: { "Skill:kin:tend": 1, Read: 2 }, cards: { asked: 2, allowed: 1, denied: 1 } }), run({ resumed: true, outcome: "error_max_budget_usd", costUsd: 0.2 })]);
    expect(d).toContain("2 turns, 1 new conversations, about 0.50 dollars");
    expect(d).toContain("Skills: kin:tend ×1");
    expect(d).toContain("Cards: 2 asked, 1 allowed, 1 denied");
    expect(d).toContain("error_max_budget_usd ×1");
    expect(digest([])).toBe("No turns were logged.");
  });

  test("long chats are cut from the middle and short ones whole, within the room", () => {
    const long = { title: "Long", at: "10:00", wrote: [], lines: Array.from({ length: 400 }, (_, i) => ({ kind: "user" as const, text: `line ${i} ${"x".repeat(40)}` })) };
    const short = { title: "Short", at: "11:00", wrote: ["Tending log"], lines: [{ kind: "user" as const, text: "hello" }] };
    const t = chatsText([long, short], 5000);
    expect(t.length).toBeLessThan(5200);
    expect(t).toContain("line 0 ");
    expect(t).toContain("line 399 ");
    expect(t).toContain("middle of this chat is left out");
    expect(t).toContain("### Short (11:00) · wrote: Tending log\n\nAlex: hello");
  });

  test("the prompt carries the day, the numbers, the principles and the chats", () => {
    const p = dreamPrompt({ day: "2030-03-06", runs: [run()], principles: "Be brief.", chats: [] });
    expect(p).toContain("# 2030-03-06");
    expect(p).toContain("1 turns");
    expect(p).toContain("Be brief.");
    expect(p).toContain("(no chats)");
  });

  test("only the open lines under Proposals are proposals", () => {
    expect(openProposals(BODY)).toHaveLength(2);
    expect(openProposals("## What I noticed\n- x")).toEqual([]);
  });

  test("the note counts its proposals and drops any frontmatter the model wrote", () => {
    const n = dreamNote({ day: "2030-03-06", body: `---\ntype: x\n---\n${BODY}`, model: "fable", chats: 2, turns: 5 });
    expect(n).toStartWith("---\ntype: [hearth-dream]\nday: 2030-03-06\nproposals: 2\n");
    expect(n).not.toContain("type: x");
  });

  test("settling ticks exactly one open proposal, or says why not", () => {
    const after = settleProposal(BODY, "postcard by friday", true);
    expect(after).toContain("- [x] **promise**");
    expect(openProposals(after)).toHaveLength(1);
    expect(settleProposal(BODY, "short when", false)).toContain("- [-] **principle**");
    expect(() => settleProposal(BODY, "evidence", true)).toThrow("matches 2");
    expect(() => settleProposal(BODY, "already done", true)).toThrow("no open proposal");
  });

  test("due once a day after the hour, never with a note already there", () => {
    const at4 = new Date(2030, 2, 6, 4, 30), at3 = new Date(2030, 2, 6, 3, 59);
    expect(dreamDue(at4, "04:30", null, false)).toBe(true);
    expect(dreamDue(at3, "04:30", null, false)).toBe(false);
    expect(dreamDue(at4, "04:30", "2030-03-06", false)).toBe(false);
    expect(dreamDue(at4, "04:30", null, true)).toBe(false);
  });

  test("open proposals reach the briefing, and nothing when there are none", () => {
    const lines = dreamLines({ day: "2030-03-06", proposals: openProposals(BODY) });
    expect(lines).toContain("From the night of 2030-03-06:\n- **promise**");
    const b = briefing({ home: null, principles: null, hearth: { exists: false, pinned: [], watch: [], now: [] }, today: "2030-03-07", dreamed: lines });
    expect(b).toContain("Proposals from Hearth's night (nothing here is done)");
    expect(dreamLines({ day: "2030-03-06", proposals: [] })).toBe("");
    expect(dreamLines(null)).toBe("");
  });
});
