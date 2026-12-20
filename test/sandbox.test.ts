import { describe, expect, test } from "bun:test";
import { sandboxSettings } from "../src/chat/sandbox";
import { leavesSandbox, obsidianSubcommand, opensAtFor, runsObsidianCode, runsWithoutCard } from "../src/chat/permission-policy";
import { summarize } from "../src/chat/tool-activity";
import { hearthPrompt } from "../src/chat/system-prompt";

const V = "/vault", DIARY = "/home/a/Documents";
const sh = (command: string, out = false) => ({ command, ...(out ? { dangerouslyDisableSandbox: true } : {}) });

describe("the OS sandbox around shell commands", () => {
  test("walls off the diary's folder, lets Bash write in the vault, and refuses to start without the wall", () => {
    const s = sandboxSettings({ vault: V, diaryDir: DIARY, writable: ["/tmp/att", `${DIARY}/sneaky`] });
    // The app's socket stays closed to sandboxed code; whole obsidian calls run outside instead, through the policy.
    expect(s.network?.allowUnixSockets).toBeUndefined();
    expect(s.excludedCommands).toEqual(["obsidian *"]);
    expect(s).toMatchObject({ enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: true });
    expect(s.filesystem?.denyRead).toEqual([DIARY]);
    expect(s.filesystem?.allowWrite).toEqual([V, "/tmp/att"]);
  });

  test("with the sandbox on, scripts that stay inside run unasked again in Beeper asks", () => {
    expect(runsWithoutCard("Bash", sh(`python3 -c "print(1)"`), "most", V, true)).toBe(true);
    expect(opensAtFor("Bash", sh("node x.js"), true)).toBe("most");
    // Off, they still ask (the walls are only patterns then).
    expect(runsWithoutCard("Bash", sh(`python3 -c "print(1)"`), "most", V, false)).toBe(false);
  });

  test("leaving the sandbox always shows the card, even with Auto-allow all the way on, and the page never clicks it", () => {
    const out = sh("sqlite3 notes.db .tables", true);
    expect(leavesSandbox("Bash", out)).toBe(true);
    for (const mode of ["off", "most", "all"] as const) expect(runsWithoutCard("Bash", out, mode, V, true)).toBe(false);
    expect(opensAtFor("Bash", out, true)).toBeNull();
    // Even a look-only command, once it asks to leave.
    expect(runsWithoutCard("Bash", sh("ls", true), "all", V, true)).toBe(false);
    // The card says so, so Alex knows what Allow would open.
    expect(summarize("Bash", out)).toBe("Outside the sandbox: sqlite3 notes.db .tables");
    expect(summarize("Bash", sh("ls"))).toBe("ls");
  });

  test("the diary guard still comes first, sandbox or not", () => {
    expect(runsWithoutCard("Bash", sh("cat ~/'Doc''uments'/x.db"), "all", V, true)).toBe(false);
    expect(runsWithoutCard("Read", { file_path: "/Users/a/Documents/obsidian-diary-2030.db" }, "all", V, true)).toBe(false);
  });

  test("nothing else changes: Beeper changes, reads and vault writes keep their rules", () => {
    expect(runsWithoutCard("mcp__beeper__send_message", {}, "most", V, true)).toBe(false);
    expect(runsWithoutCard("mcp__beeper__send_message", {}, "all", V, true)).toBe(true);
    expect(runsWithoutCard("Read", { file_path: "/vault/a.md" }, "off", V, true)).toBe(true);
    expect(runsWithoutCard("Write", { file_path: "/vault/a.md" }, "off", V, true)).toBe(true);
    expect(leavesSandbox("Read", { dangerouslyDisableSandbox: true })).toBe(false);
  });

  test("obsidian commands that read or write notes run unasked; ones that run code in the app always ask", () => {
    for (const command of ['obsidian vault=v read path="notes/Kiln.md"', 'obsidian vault=v append path="a.md" content="x"', "obsidian search query=kiln", "obsidian vaults"])
      for (const sandboxed of [false, true]) expect([command, runsWithoutCard("Bash", sh(command), "off", V, sandboxed)]).toEqual([command, true]);
    const code = [
      `obsidian eval code="return require('fs').readdirSync('/Users')"`,
      "obsidian vault=v eval code=1",
      "obsidian dev:cdp",
      "obsidian devtools",
      "obsidian command id=shell-commands:run",
      "obsidian plugin:install id=x",
      "obsidian template:insert name=t",
      "obsidian read path=a.md && obsidian eval code=1",
    ];
    for (const command of code)
      for (const mode of ["off", "most", "all"] as const)
        for (const sandboxed of [false, true]) {
          expect([command, mode, runsWithoutCard("Bash", sh(command), mode, V, sandboxed)]).toEqual([command, mode, false]);
          expect(opensAtFor("Bash", sh(command), sandboxed)).toBeNull();
        }
    expect(runsObsidianCode("cat a.md | wc -l")).toBe(false);
  });

  test("an obsidian subcommand is the first word that is not an option, and an odd one is not safe", () => {
    expect(obsidianSubcommand('obsidian vault=v read path="a b.md"')).toBe("read");
    expect(obsidianSubcommand("obsidian")).toBe("");
    expect(obsidianSubcommand("ls")).toBeNull();
    // A quoted vault name with a space splits oddly: the guess is not a safe subcommand, so it asks.
    expect(runsWithoutCard("Bash", sh('obsidian vault="my vault" read path=a.md'), "off", V, false)).toBe(false);
    // Delete, move and rename still ask, as before.
    expect(runsWithoutCard("Bash", sh("obsidian delete path=a.md"), "off", V, true)).toBe(false);
  });

  test("Claude hears about the sandbox only when it is on, before the briefing", () => {
    expect(hearthPrompt("/v", "", "pandora", false)).not.toContain("sandbox");
    const on = hearthPrompt("/v", "# Before Alex speaks\n\nx", "pandora", true);
    expect(on).toContain("run each one on its own, never piped");
    expect(on).toEndWith("# Before Alex speaks\n\nx");
  });
});
