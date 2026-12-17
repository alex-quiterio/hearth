import { describe, expect, test } from "bun:test";
import { frontmatterProblem, touchesDiary, vaultNoteWritten } from "../src/chat/guards";
import { opensAtFor, runsWithoutCard } from "../src/chat/permission-policy";

const VAULT = "/v/pandora";

describe("the diary asks every time", () => {
  const read = { file_path: "/Users/a/Documents/obsidian-diary-2026.db" };
  const py = { command: "python3 - <<'EOF'\nimport sqlite3; sqlite3.connect('file:/Users/a/Documents/obsidian-diary-2026.db?mode=ro')\nEOF" };

  test("any tool whose input names it", () => {
    expect(touchesDiary(read)).toBe(true);
    expect(touchesDiary(py)).toBe(true);
    expect(touchesDiary({ pattern: "obsidian-diary-*.db", path: "/Users/a/Documents" })).toBe(true);
    expect(touchesDiary({ file_path: `${VAULT}/4 - Archive/kin/Kin map.md` })).toBe(false);
  });

  test("even a plain read, even with Auto-allow all the way on", () => {
    expect(runsWithoutCard("Read", read, "all", VAULT)).toBe(false);
    expect(runsWithoutCard("Bash", { command: "ls ~/Documents/obsidian-diary-2026.db" }, "all", VAULT)).toBe(false);
    expect(runsWithoutCard("Read", { file_path: "/tmp/x" }, "off", VAULT)).toBe(true);
  });

  test("and its card opens at no Auto-allow, so the page never clicks Allow for it", () => {
    expect(opensAtFor("Read", read)).toBeNull();
    expect(opensAtFor("Read", { file_path: "/tmp/x" })).toBe("most");
  });
});

describe("a vault note must still parse after a write", () => {
  test("only markdown written inside the vault is checked", () => {
    expect(vaultNoteWritten("Edit", { file_path: `${VAULT}/4 - Archive/kin/Hearth.md` }, VAULT)).toBe(`${VAULT}/4 - Archive/kin/Hearth.md`);
    expect(vaultNoteWritten("Write", { file_path: "/code/hearth/README.md" }, VAULT)).toBeNull();
    expect(vaultNoteWritten("Edit", { file_path: `${VAULT}/x.json` }, VAULT)).toBeNull();
    expect(vaultNoteWritten("Read", { file_path: `${VAULT}/x.md` }, VAULT)).toBeNull();
    expect(vaultNoteWritten("Write", { file_path: `${VAULT}/../elsewhere.md` }, VAULT)).toBeNull();
  });

  test("good frontmatter, or none, passes", () => {
    expect(frontmatterProblem("---\nwatch:\n  - name: Ana\n    why: ball with her\n---\nbody")).toBeNull();
    expect(frontmatterProblem("# just a note\n")).toBeNull();
  });

  test("a value that opens a quote and runs on is caught", () => {
    expect(frontmatterProblem('---\nwatch:\n  - name: Ana\n    why: "a quote" then more\n---\n')).toBeString();
  });

  test("frontmatter that never closes is caught", () => {
    expect(frontmatterProblem("---\npinned: []\nbody with no closing line\n")).toContain("never closes");
  });
});
