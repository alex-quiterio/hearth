import { expect, test } from "bun:test";
import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { watchBeeper } from "../src/talk/beeper-watcher";

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));

test("the Beeper watcher speaks only when the pulse changes, not whenever the index is written", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "hearth-beeper-")), "index.db");
  writeFileSync(file, "");
  let stamp = 1_700_000_000;
  const touch = () => utimesSync(file, ++stamp, stamp);
  touch();

  let row = 1;
  let pulse = "ana:1:2";
  let reads = 0;
  let heard = 0;
  const w = watchBeeper(async () => (reads++, pulse), { pollMs: 10, file, on: () => true, newest: () => row });
  w.subscribe(() => heard++);
  try {
    await tick();
    expect([reads, heard]).toEqual([1, 0]); // the first reading is not news, and an untouched file is not read again

    touch(); // Beeper wrote something that is not a message
    await tick();
    expect([reads, heard]).toEqual([1, 0]);

    row++; // a message, but not from or to kin
    touch();
    await tick();
    expect([reads, heard]).toEqual([2, 0]);

    pulse = "ana:3:2"; // a message to Ana
    row++;
    touch();
    await tick();
    expect([reads, heard]).toEqual([3, 1]);
  } finally {
    w.stop();
  }
});

test("the Beeper watcher stays silent while Beeper is off", async () => {
  let reads = 0;
  const w = watchBeeper(async () => (reads++, ""), { pollMs: 10, file: "/nowhere/index.db", on: () => false });
  await tick();
  w.stop();
  expect(reads).toBe(0);
});
