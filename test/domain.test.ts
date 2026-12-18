import { describe, expect, test } from "bun:test";
import { parseNote } from "../src/shared/note";
import type { WritableVault } from "../src/vault/vault";
import { PATHS } from "../src/vault/layout";
import { recordTended, parseTending, asLog } from "../src/tending/tending-log";
import { growGarden } from "../src/garden/garden";
import { parsePerson } from "../src/kin/person";
import { dashboard, todayPicks } from "../src/app/dashboard";
import { tend } from "../src/app/tend";
import { readOutput } from "../src/inner/inner-repository";

// The domain needs no filesystem, and the application runs over any Vault.

/** A vault held in memory: path → text. */
function memoryVault(files: Record<string, string>): WritableVault & { files_: Record<string, string> } {
  const dirOf = (p: string) => p.slice(0, p.lastIndexOf("/"));
  return {
    root: "/memory",
    files_: files,
    async note(rel) {
      return rel in files ? parseNote(files[rel]!, 0) : null;
    },
    async text(rel) {
      return files[rel] ?? null;
    },
    async files(dir, match) {
      return Object.keys(files).filter((p) => dirOf(p) === dir).map((p) => p.slice(dir.length + 1)).filter((n) => !match || match.test(n));
    },
    async mtime() {
      return 0;
    },
    async write(rel, text) {
      files[rel] = text;
    },
  };
}

const LOG = "---\nupdated: 2026-10-01\n---\n# Tending log\n\n## 2026-W41 · 2026-10-06\n\n- **Growing · Sol** Gesture: ask about the class. Outcome:\n";

describe("pure domain", () => {
  test("recording a tending fills the empty outcome, text in, text out", () => {
    const out = recordTended(LOG, { name: "Sol", linked: false }, "she is in", "2026-10-09");
    expect(out).toContain("Outcome: tended 2026-10-09, she is in.");
    expect(out).toContain("updated: 2026-10-09");
    expect(parseTending(out)[0]!.entries[0]!.outcome).toBe("tended 2026-10-09, she is in.");
  });

  test("the tending log reads as a log: weeks and lines newest first, scaffolding stripped", () => {
    const text = "# Tending log\n\n## 2026-W41 · 2026-10-06\n\n- **Growing · [[Sol]]** (🌳). Gesture: ask about the class. Outcome: went, 2026-10-08.\n- **Carrying · Rui** Gesture: a call. Outcome:\n\n## 2026-W51 · 2026-12-14\n\nTended from Hearth, between tending runs.\n\n- **Tended · Ana** 2026-12-14, from Hearth.\n- **Tended · [[Rui]]** 2026-12-17, from Hearth. a long call\n";
    const log = asLog(parseTending(text));
    expect(log.map((w) => w.date)).toEqual(["2026-12-14", "2026-10-06"]);
    expect(log[0]!.intro).toBe("Tended from Hearth, between tending runs.");
    expect(log[0]!.lines.map((l) => [l.date, l.name, l.note, l.fromHearth])).toEqual([
      ["2026-12-17", "Rui", "a long call", true],
      ["2026-12-14", "Ana", "", true],
    ]);
    expect(log[1]!.lines[0]).toMatchObject({ date: "2026-10-08", kind: "Growing", name: "Sol", note: "(🌳).", gesture: "ask about the class.", outcome: "went, 2026-10-08." });
    expect(log[1]!.lines[1]).toMatchObject({ date: "2026-10-06", kind: "Carrying", gesture: "a call.", outcome: "" });
  });

  test("a dish names what a bond holds, and leaves the note alone", () => {
    const p = parsePerson("[[Lua Inventada]] · 🌊 lisbon · dish: Emotional support, creative, ritual · met at the pottery class.", "close");
    expect(p.dish).toEqual(["emotional support", "creative", "ritual"]);
    expect(p.note).toBe("met at the pottery class.");
    expect(parsePerson("Sol · 🌳 land · new here.", "new").dish).toEqual([]);
  });

  test("the garden grows from what it is handed", () => {
    const sol = parsePerson("Sol · 🌳 land · new here.", "new");
    const g = growGarden({
      people: [sol],
      tending: parseTending(recordTended(LOG, sol, "", "2026-10-09")),
      conversations: [],
      attention: { pinned: [{ name: "sol", why: "new" }], watch: [] },
      today: "2026-10-09",
      now: Date.parse("2026-10-09T12:00:00"),
    });
    expect(g.plants[0]).toMatchObject({ lastTended: "2026-10-09", lastTendedFrom: "tending", thirst: "fresh", thisWeek: true, pinned: "new" });
    expect(g.thisWeek[0]).toMatchObject({ name: "Sol", done: true, place: "land" });
  });
});

describe("over a vault in memory", () => {
  test("an output note opens by name, and nothing outside the output folders does", async () => {
    const vault = memoryVault({
      [`${PATHS.projectsDir}/Code making.md`]: "---\nupdated: 2026-12-01\n---\n# Code making\n\nbuilt a thing\n",
      [`${PATHS.projectsDir}/Secret plan.md`]: "no",
      [`${PATHS.roughNotes}/Emergent land day.md`]: "# land day\n",
    });
    expect((await readOutput(vault, "Code making"))?.text).toContain("built a thing");
    expect((await readOutput(vault, "Emergent land day"))?.text).toContain("land day");
    expect(await readOutput(vault, "Secret plan")).toBeNull();
    expect(await readOutput(vault, "Emergent ../../kin/Own psychology")).toBeNull();
    expect(await readOutput(vault, "")).toBeNull();
  });

  const files = () => ({
    [PATHS.kinMap]: "# Kin map\n\n## 🌱 New\n\n- Sol · 🌳 land · new here.\n",
    [PATHS.tendingLog]: LOG,
    [`${PATHS.conversations}/Sol.md`]: "## 2026-10-08\n#### Sol (WhatsApp, 1:1), the class\nEstado: **not sent**\n",
  });

  test("the dashboard reads it", async () => {
    const s = await dashboard(memoryVault(files()), "2026-10-09", () => []);
    expect(s.kin.exists && s.kin.rings[0]!.people[0]).toMatchObject({ name: "Sol", lastThread: "2026-10-08", draftsWaiting: 1 });
    expect(s.drafts).toEqual([{ name: "Sol", date: "2026-10-08", title: "the class" }]);
    expect(s.garden.thisWeek[0]!.html).toContain("<strong>Growing · Sol</strong>");
  });

  test("the page and the chat read one Today ranking", async () => {
    const v = memoryVault(files());
    const [s, picks] = await Promise.all([dashboard(v, "2026-10-09", () => []), todayPicks(v, "2026-10-09", () => [])]);
    expect(s.today.map((x) => x.name)).toEqual(["Sol"]);
    expect(s.today.map((x) => x.why.map((r) => r.act))).toEqual(picks.map((x) => x.why.map((r) => r.act)));
  });

  test("tending writes only the tending log", async () => {
    const v = memoryVault(files());
    const before = { ...v.files_ };
    expect(await tend(v, "Sol", "")).toBe(true);
    expect(await tend(v, "Nobody", "")).toBe(false);
    for (const [p, t] of Object.entries(before)) if (p !== PATHS.tendingLog) expect(v.files_[p]).toBe(t);
    expect(v.files_[PATHS.tendingLog]).toMatch(/- \*\*Tended · Sol\*\* \d{4}-\d{2}-\d{2}, from Hearth\./);
  });
});

describe("spell pages", () => {
  test("splits a spell into origin, purpose, stanzas and ritual", async () => {
    const { spellPage, spellOfDay } = await import("../src/inner/practice");
    const text = "Kept 2026-10-10, from [[Freyia]].\nFor: feeling unfinished.\n\ni'm not here\nto craft perfection\n\nthe rocks taught me\n\n### the nine days\n\n- Day 1, set it down.";
    const p = spellPage({ name: "craft attention", text, date: "2026-10-10" });
    expect(p.origin).toBe("Kept 2026-10-10, from [[Freyia]].");
    expect(p.for).toBe("feeling unfinished.");
    expect(p.verse).toEqual([["i'm not here", "to craft perfection"], ["the rocks taught me"]]);
    expect(p.ritual).toStartWith("### the nine days");
    expect(spellOfDay(0, "2026-12-17")).toBe(-1);
    expect(spellOfDay(5, "2026-12-17")).toBe(spellOfDay(5, "2026-12-17"));
    expect(spellOfDay(5, "2026-12-18")).not.toBe(spellOfDay(5, "2026-12-17"));
  });
});
