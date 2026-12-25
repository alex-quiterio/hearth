import { describe, expect, test } from "bun:test";
import { join } from "node:path";

// The two Write buttons that carry this week's gesture, rendered from the page's own parts with the rest stubbed.
const part = (p: string) => Bun.file(join(import.meta.dir, "../public/app", `${p}.js`)).text();

async function prompts(done: boolean) {
  const item = { name: "Juno Pell", kind: "Warm", gesture: "post the seed packet", outcome: done ? "tended 2026-03-09" : "", done };
  const src = `${await part("today")}\n${await part("sheet")}\nopenSheet("Juno Pell"); return { card: wateringSection(), sheet: sheetEl.innerHTML };`;
  const sheetEl = { innerHTML: "", showModal() {}, addEventListener() {} };
  const blank = () => "";
  const scope: Record<string, unknown> = {
    G: { today: "2026-03-10", week: null, thisWeek: [item] },
    S: {},
    esc: (s: unknown) => String(s ?? ""),
    plantOf: () => ({ name: item.name, ring: "warm" }),
    $: () => sheetEl,
    document: { addEventListener() {} },
    window: { addEventListener() {} },
    RING_NAME: {},
    FROM: {},
    sheetEl,
    spanText: blank,
    sinceText: blank,
    reachedLine: blank,
    rhythmBox: blank,
    loadRhythms: blank,
    obsidianLink: blank,
  };
  const html = new Function(...Object.keys(scope), src)(...Object.values(scope)) as { card: string; sheet: string };
  const run = (h: string) => h.match(/data-run="([^"]*)">Write</)?.[1];
  return { card: run(html.card), sheet: run(html.sheet), html };
}

describe("Write, for someone in this week's tending", () => {
  test("carries the gesture while it is still to do", async () => {
    const p = await prompts(false);
    expect(p.card).toBe("/beeper:thread-reply Juno Pell — gesture: post the seed packet");
    expect(p.sheet).toBe(p.card);
  });

  test("is a plain reply once they are tended, with the gesture still shown on the card", async () => {
    const p = await prompts(true);
    expect(p.card).toBe("/beeper:thread-reply Juno Pell");
    expect(p.sheet).toBe(p.card);
    expect(p.html.card).toContain("post the seed packet");
  });
});
