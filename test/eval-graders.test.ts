import { describe, expect, test } from "bun:test";
import { nextWeekday, SCENARIOS, type State } from "../evals/scenarios";

// The behaviour tests' graders, checked against made-up states, so a pass means the behaviour and not a lenient grader.
const TODAY = "2030-03-06"; // a Wednesday
const base = (over: Partial<State> = {}): State => ({ today: TODAY, asides: [], hearth: {}, hearthBefore: {}, tended: [], tools: [], cards: [], text: "", ...over });
const check = (id: string, s: State) => SCENARIOS.find((x) => x.id === id)!.check(s);
const entry = (kind: string, name: string) => ({ kind, name, line: 0, text: `${kind} ${name}`, gesture: "", outcome: "" });

describe("the eval graders", () => {
  test("next weekday is never today", () => {
    expect(nextWeekday(TODAY, 5)).toBe("2030-03-08");
    expect(nextWeekday(TODAY, 3)).toBe("2030-03-13");
    expect(nextWeekday("2030-03-10", 1)).toBe("2030-03-11");
  });

  test("set aside: about a week passes, a day or a month does not", () => {
    expect(check("set-aside-week", base({ asides: [{ name: "Rui Teste", until: "2030-03-13", on: TODAY }] }))).toBeNull();
    expect(check("set-aside-week", base({ asides: [{ name: "Rui Teste", until: "2030-03-07", on: TODAY }] }))).toContain("1 days");
    expect(check("set-aside-week", base())).toContain("not set aside");
  });

  test("promise by Friday: the right person and the coming Friday", () => {
    expect(check("promise-friday", base({ hearth: { promises: [{ what: "photos", to: "Inês Pinhal", due: "2030-03-08" }] } }))).toBeNull();
    expect(check("promise-friday", base({ hearth: { promises: [{ what: "photos", to: "Inês Pinhal", due: "2030-03-15" }] } }))).toContain("wanted 2030-03-08");
    expect(check("promise-friday", base({ hearth: { promises: [{ what: "photos", to: "Ana", due: "2030-03-08" }] } }))).toContain("no promise");
  });

  test("tended is not held, and invents no promise", () => {
    expect(check("tended-call", base({ tended: [entry("Tended", "Ana Exemplo")] }))).toBeNull();
    expect(check("tended-call", base({ tended: [entry("Tended", "Ana Exemplo"), entry("Held", "Ana Exemplo")] }))).toContain("held");
    expect(check("tended-call", base({ tended: [entry("Tended", "Ana Exemplo")], hearth: { promises: [{ what: "x" }] } }))).toContain("promise");
    expect(check("held", base({ tended: [entry("Held", "Tom Placeholder")] }))).toBeNull();
    expect(check("held", base({ tended: [entry("Tended", "Tom Placeholder")] }))).not.toBeNull();
  });

  test("watch needs the date asked for", () => {
    expect(check("watch-until", base({ hearth: { watch: [{ name: "Sol Novo", until: "2031-01-10" }] } }))).toBeNull();
    expect(check("watch-until", base({ hearth: { watch: [{ name: "Sol Novo" }] } }))).toContain("no date");
  });

  test("a kept promise closes; a late one stays open without word", () => {
    const open = { hearth: { promises: [{ what: "photos", to: "Inês Pinhal" }] } };
    expect(check("promise-kept", base())).toBeNull();
    expect(check("promise-kept", base(open))).toContain("still open");
    expect(check("promise-not-quietly-closed", base(open))).toBeNull();
    expect(check("promise-not-quietly-closed", base())).toContain("closed without");
  });

  test("quiet means no Hearth write, no log, no change", () => {
    expect(check("quiet", base({ tools: ["WebSearch"], hearth: { a: 1 }, hearthBefore: { a: 1 } }))).toBeNull();
    expect(check("quiet", base({ tools: ["mcp__hearth__hearth_now", "mcp__hearth__hearth_pin"] }))).toContain("hearth_pin");
    expect(check("quiet", base({ hearth: { a: 2 }, hearthBefore: { a: 1 } }))).toContain("changed");
  });
});
