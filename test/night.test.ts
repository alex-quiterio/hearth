import { describe, expect, test } from "bun:test";
import { noticed, proposals, settleAt } from "../src/dream/dream";
import { morningNote, parseMorning } from "../src/morning/morning";

// Made-up notes only.
const DREAM = `---
type: [hearth-dream]
---
# Hearth dream · 2030-03-06

## What I noticed
- Two chats circled the same postcard.
- Short replies landed better at night.

## Proposals
- [ ] **promise** · send Lena the postcard by Friday · evidence: "Postcards", said out loud
- [x] **watch** · watch Sol until the class · evidence: "Class"
- [-] **harness** · something declined
- [ ] a proposal with no kind

## Later
- [ ] not a proposal`;

describe("the night on the page", () => {
  test("every proposal under Proposals, with its state, kind, change, evidence and line", () => {
    const ps = proposals(DREAM);
    expect(ps.map((p) => p.state)).toEqual(["open", "taken", "declined", "open"]);
    expect(ps[0]).toMatchObject({ kind: "promise", change: "send Lena the postcard by Friday", evidence: '"Postcards", said out loud' });
    expect(ps[3]).toMatchObject({ kind: "", change: "a proposal with no kind", evidence: "" });
    expect(DREAM.split("\n")[ps[0]!.line]).toStartWith("- [ ] **promise**");
  });

  test("declining by line ticks that one only, and never a settled or stray line", () => {
    const [first, taken] = proposals(DREAM);
    const after = settleAt(DREAM, first!.line, false);
    expect(proposals(after)[0]!.state).toBe("declined");
    expect(proposals(after)[3]!.state).toBe("open");
    expect(() => settleAt(DREAM, taken!.line, false)).toThrow("already taken");
    expect(() => settleAt(DREAM, 0, false)).toThrow("not a proposal");
    expect(() => settleAt(DREAM, DREAM.split("\n").length - 1, true)).toThrow("not a proposal");
  });

  test("what the night noticed", () => {
    expect(noticed(DREAM)).toEqual(["Two chats circled the same postcard.", "Short replies landed better at night."]);
    expect(noticed("# nothing")).toEqual([]);
  });

  test("the morning page as people with a why and a first line, then promises and the rest", () => {
    const body = `## Today

### Sol Novo
She asked about the Friday class and has not heard back.
> Olá Sol! Sexta continua de pé?

### Rui Teste
A draft is already waiting from Sunday.

## Promises
- Send Inês the deck photos: due tomorrow.

## Also
- Marco's watch ends on Thursday.`;
    const page = parseMorning(morningNote({ day: "2030-03-06", body, model: "opus", people: 2 }));
    expect(page.people).toEqual([
      { name: "Sol Novo", why: "She asked about the Friday class and has not heard back.", draft: "Olá Sol! Sexta continua de pé?" },
      { name: "Rui Teste", why: "A draft is already waiting from Sunday.", draft: "" },
    ]);
    expect(page.promises).toEqual(["Send Inês the deck photos: due tomorrow."]);
    expect(page.also).toEqual(["Marco's watch ends on Thursday."]);
    expect(parseMorning("")).toEqual({ people: [], promises: [], also: [] });
  });
});
