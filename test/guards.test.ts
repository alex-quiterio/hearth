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

  test("and any call that could reach it without naming it", () => {
    const reaches = [
      { command: "grep -r 'kite' ~/Documents" },
      { command: "ls ~/Documents" },
      { command: "cd ~ && sqlite3 Documents/notes-2026.db" },
      { command: "find ~ -name '*.db'" },
      { command: 'rg kite "$HOME"' },
      { command: "find / -name '*.db' 2>/dev/null" },
      { command: "mdfind kite" },
      { command: "python3 -c \"import os; [print(r) for r, d, f in os.walk(os.path.expanduser('~'))]\"" },
      { command: "cat ~/Documents/obsidian-dia*" },
      { pattern: "kite", path: "/Users/a" },
      { pattern: "**/*.db", path: "~" },
      { file_path: "/Users/a/Documents/anything.txt" },
      // The shell joins quoted and escaped pieces into one word.
      { command: "cat ~/'Doc''uments'/notes.db" },
      { command: 'ls ~/"Docu"ments/' },
      { command: "cat ~/Doc\\uments/x" },
      { command: "sqlite3 ~/D'ocuments'/x.db .tables" },
    ];
    for (const input of reaches) expect([input, touchesDiary(input, "Bash")]).toEqual([input, true]);
  });

  test("but not everyday work", () => {
    const quiet: [string, object][] = [
      ["Bash", { command: "rg kite src/ test/" }],
      ["Bash", { command: "find test -name '*.ts'" }],
      ["Bash", { command: "cd $HOME/code/hearth && bun test" }],
      ["Bash", { command: "ls -la ~/" }],
      ["Bash", { command: "mdfind -onlyin ~/code kite" }],
      ["Bash", { command: "grep -n 'Kiln plans' notes.md" }],
      ["Bash", { command: 'echo "it\'s done"' }],
      ["Grep", { pattern: "kite", path: "/Users/a/code/hearth/src" }],
      ["Glob", { pattern: "**/*.ts" }],
      ["Write", { file_path: `${VAULT}/note.md`, content: "I kept a diary in Documents once, obsidian-diary and all." }],
    ];
    for (const [tool, input] of quiet) expect([input, touchesDiary(input, tool)]).toEqual([input, false]);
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
