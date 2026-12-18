import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { APP_PARTS, appScript } from "../src/http/app-script";

const PUBLIC = join(import.meta.dir, "../public");

describe("the page script", () => {
  test("every part on disk is served, and every served part is on disk", () => {
    const onDisk = readdirSync(join(PUBLIC, "app")).filter((f) => f.endsWith(".js")).map((f) => f.slice(0, -3)).sort();
    expect([...APP_PARTS].sort() as string[]).toEqual(onDisk);
  });

  test("the joined parts parse as one script", async () => {
    const src = await appScript(PUBLIC);
    expect(() => new Function(src)).not.toThrow();
  });

  test("each part ends with a newline, so no two parts run into one line", async () => {
    for (const p of APP_PARTS) expect((await Bun.file(join(PUBLIC, "app", `${p}.js`)).text()).endsWith("\n")).toBe(true);
  });
});
