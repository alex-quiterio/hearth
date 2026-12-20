import { describe, expect, test } from "bun:test";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withoutFlag } from "../src/chat/sign-in-flag";
import { clearSignInFlag } from "../src/chat/sign-in-flag-repository";
import { hearthPrompt } from "../src/chat/system-prompt";

const note = JSON.stringify({ beeper: { timestamp: 1, id: "a1" }, lantern: { timestamp: 2, id: "b2", ttlMs: 90000 } });

describe("a stale needs sign-in flag", () => {
  test("only the named server's line is dropped", () => {
    expect(JSON.parse(withoutFlag(note, "beeper")!)).toEqual({ lantern: { timestamp: 2, id: "b2", ttlMs: 90000 } });
  });

  test("nothing to drop, or a shape we do not know, leaves the note alone", () => {
    expect(withoutFlag(note, "kettle")).toBeNull();
    expect(withoutFlag("not json", "beeper")).toBeNull();
    expect(withoutFlag("[]", "beeper")).toBeNull();
    expect(withoutFlag(JSON.stringify({ beeper: true }), "beeper")).toBeNull();
    expect(withoutFlag(JSON.stringify({ beeper: { since: "noon" } }), "beeper")).toBeNull();
  });

  test("the file loses the flag and nothing else, and no temp file stays behind", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-flags-"));
    const file = join(dir, "flags.json");
    await Bun.write(file, note);
    expect(await clearSignInFlag("beeper", file)).toBe(true);
    expect(await Bun.file(file).json()).toEqual({ lantern: { timestamp: 2, id: "b2", ttlMs: 90000 } });
    expect(await clearSignInFlag("beeper", file)).toBe(false);
    expect(await readdir(dir)).toEqual(["flags.json"]);
  });

  test("a missing or broken file is never an error, and is not rewritten", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-flags-"));
    expect(await clearSignInFlag("beeper", join(dir, "none.json"))).toBe(false);
    const broken = join(dir, "broken.json");
    await Bun.write(broken, "{ half");
    expect(await clearSignInFlag("beeper", broken)).toBe(false);
    expect(await Bun.file(broken).text()).toBe("{ half");
  });

  test("the chat is told to try Beeper once before saying anything about signing in", () => {
    const p = hearthPrompt("/tmp/vault");
    expect(p).toContain("Try it once");
    expect(p).toContain("do not retry or repeat the advice");
  });
});
