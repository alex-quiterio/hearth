import { expect, test } from "bun:test";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AWAY_DAYS, DAY_MS, awayDays, localDay, nudgeDue, nudgeText } from "../src/nudge/nudge";
import { presenceStore } from "../src/nudge/presence-repository";
import { startNudger } from "../src/nudge/nudger";

const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m).getTime();

test("away counts whole days since the last visit, and never before a first one", () => {
  expect(awayDays(null, at(9))).toBe(0);
  expect(awayDays(at(9) - DAY_MS * 2 + 1000, at(9))).toBe(1);
  expect(awayDays(at(9) - DAY_MS * 2, at(9))).toBe(AWAY_DAYS);
});

test("the nudge comes once a day, from its hour on, and not on a day already visited", () => {
  const quiet = { lastVisit: at(9) - DAY_MS, lastNudge: null };
  expect(nudgeDue(quiet, at(8, 59), "09:00")).toBe(false);
  expect(nudgeDue(quiet, at(9), "09:00")).toBe(true);
  expect(nudgeDue({ ...quiet, lastNudge: localDay(at(9)) }, at(15), "09:00")).toBe(false);
  expect(nudgeDue({ lastVisit: at(7), lastNudge: null }, at(15), "09:00")).toBe(false);
});

test("the nudge says how long, and counts, but never quotes the vault", () => {
  expect(nudgeText({ away: 0, question: true, drafts: 0 }).body).toBe("A question to carry is waiting for you today.");
  const long = nudgeText({ away: 3, question: false, drafts: 2 }).body;
  expect(long).toContain("3 days since you were here");
  expect(long).toContain("2 drafts are waiting");
});

test("a visit returns the one before it, survives a restart, and the nudger fires once", async () => {
  const file = join(tmpdir(), `hearth-presence-${Date.now()}-${Math.random()}.json`);
  const first = presenceStore(file);
  expect(await first.visit(at(9) - DAY_MS * 3)).toBeNull();
  const store = presenceStore(file);
  const sent: string[] = [];
  const nudger = startNudger({ presence: store, at: "09:00", url: "http://x", facts: async () => ({ question: true, drafts: 0 }), notify: (_t, body) => void sent.push(body), everyMs: 3_600_000 });
  expect(await nudger.tick(at(10))).toBe(true);
  expect(await nudger.tick(at(11))).toBe(false);
  nudger.stop();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("3 days since you were here");
  expect(await store.visit(at(12))).toBe(at(9) - DAY_MS * 3);
  expect(await store.visit(at(12, 1))).toBe(at(12));
});
