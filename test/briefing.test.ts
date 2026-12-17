import { describe, expect, test } from "bun:test";
import { briefing } from "../src/hearth/briefing";
import { hearthPrompt } from "../src/chat/system-prompt";

const hearth = {
  exists: true,
  pinned: [{ name: "Ana", why: "held close" }],
  watch: [
    { name: "Bea", why: "ball with her", until: "2026-12-20" },
    { name: "Caio", why: "long past", until: "2026-12-01" },
    { name: "Duda" },
  ],
  now: [
    { what: "a plan", why: "for the kite season" },
    { what: "an old thing", until: "2026-11-01" },
  ],
};

describe("chat briefing", () => {
  test("carries the vault's instructions, the principles and only what is still open", () => {
    const b = briefing({ home: "# vault\nUse they/them.", principles: "1. Be kind to bees.", hearth, today: "2026-12-17" });
    expect(b).toContain("Use they/them.");
    expect(b).toContain("1. Be kind to bees.");
    expect(b).toContain("- Ana: held close");
    expect(b).toContain("- Bea: ball with her (until 2026-12-20)");
    expect(b).toContain("- Duda");
    expect(b).toContain("- a plan: for the kite season");
    expect(b).not.toContain("Caio");
    expect(b).not.toContain("an old thing");
  });

  test("a vault with none of it gives an empty briefing and the prompt stays as it was", () => {
    const empty = briefing({ home: null, principles: "  ", hearth: { exists: false, pinned: [], watch: [], now: [] }, today: "2026-12-17" });
    expect(empty).toBe("");
    expect(hearthPrompt("/v", empty, "pandora")).not.toContain("Before Alex speaks");
    expect(hearthPrompt("/v", "# Before Alex speaks\n\nx", "pandora")).toEndWith("# Before Alex speaks\n\nx");
  });

  test("a loose entry without a name is skipped, not printed as undefined", () => {
    const b = briefing({ home: null, principles: null, hearth: { exists: true, pinned: [{} as any], watch: [], now: [] }, today: "2026-12-17" });
    expect(b).toBe("");
  });
});
