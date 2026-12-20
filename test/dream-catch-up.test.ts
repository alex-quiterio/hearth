import { expect, test } from "bun:test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Catching up missed nights, in its own process so the dream's folders point at a temp one. With no chats on file
// every day is skipped without a model call, and a day that already has a note is left alone.
test("missed nights: the last few days, oldest first, skipping a day already dreamed", async () => {
  const tmp = await mkdtemp(join(tmpdir(), "hearth-catch-up-"));
  await mkdir(join(tmp, "dreams"));
  await mkdir(join(tmp, "chats"));
  await writeFile(join(tmp, "dreams", "2030-03-05.md"), "kept");
  const script = `
    const { dreamMissed } = await import(${JSON.stringify(join(import.meta.dir, "../src/dream/dream-repository.ts"))});
    const vault = { root: "/nowhere", note: async () => null, text: async () => null, files: async () => [] };
    console.log(JSON.stringify(await dreamMissed(vault, "2030-03-07", 3)));`;
  const p = Bun.spawn([process.execPath, "-e", script], {
    env: { ...process.env, HEARTH_DREAM_DIR: join(tmp, "dreams"), HEARTH_CHAT_DIR: join(tmp, "chats"), HEARTH_RUNS_FILE: join(tmp, "runs.jsonl"), HEARTH_SESSIONS_FILE: join(tmp, "s.json") },
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = JSON.parse((await new Response(p.stdout).text()).trim().split("\n").at(-1)!);
  await rm(tmp, { recursive: true, force: true });
  expect(out.map((o: any) => [o.day, o.skipped])).toEqual([
    ["2030-03-04", "no chats that day"],
    ["2030-03-06", "no chats that day"],
  ]);
});
