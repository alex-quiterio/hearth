import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { state, kinPeople } from "./helpers";
import { fsVault } from "../src/vault/vault";
import { isoWeek } from "../src/shared/dates";
import { mapDate, nextBirthday } from "../src/kin/person";
import { openDrafts, threadSections, threadState } from "../src/conversations/thread";
import { thirstOf } from "../src/garden/thirst";
import { gardenFor } from "../src/app/dashboard";
import { notOnMap } from "../src/hearth/hearth-config";
import { waterPlant as water } from "../src/app/tend";
import type { Person } from "../src/kin/person";

const waterPlant = (root: string, p: Person, note: string, today: string) => water(fsVault(root), p, note, today);

const FIXTURE = join(import.meta.dir, "fixtures/vault");
const TODAY = "2026-10-09";
const plant = (s: Awaited<ReturnType<typeof state>>, name: string) => s.garden.plants.find((p) => p.name === name)!;

describe("pieces", () => {
  test("thirst is days over the bed's interval", () => {
    expect([thirstOf(null, 7), thirstOf(2, 7), thirstOf(7, 7), thirstOf(10, 7), thirstOf(20, 7)]).toEqual([
      "unknown",
      "fresh",
      "ok",
      "thirsty",
      "wilting",
    ]);
  });

  test("kin map phrases become dates, never in the future", () => {
    expect(mapDate("pinned, last talked 4 Oct.", TODAY)).toBe("2026-10-04");
    expect(mapDate("talked 18 Dec", TODAY)).toBe("2025-12-18");
    expect(mapDate("since April", TODAY)).toBeNull();
  });

  test("a thread's last recorded state wins", () => {
    expect(threadState("Estado: **not sent**\n\nEstado actualizado: **enviada** (texto)")).toBe("sent");
    expect(threadState("Estado: **all chunks sent**, às 00:16")).toBe("sent");
    expect(threadState("Estado: **rascunho, não enviado**")).toBe("draft");
    expect(threadState("no state here")).toBeNull();
  });

  test("a bold send log line counts as a state, and one with lines still to go is half sent", () => {
    expect(threadState("Estado: **not sent**\n\n**Enviado** (2026-10-24, 11h20), threaded à 12345.")).toBe("sent");
    expect(threadState("Estado: **not sent**\n\n**Enviado.** Linha 1, 11h28. Faltam as linhas 2 a 4.")).toBe("draft");
    expect(threadState("**Sent.** Line 1, 11:30. Lines 2 to 4 still to go.")).toBe("draft");
    expect(threadState("Estado: **parcialmente enviado**, linha 5 por enviar.")).toBe("draft");
    expect(threadState("Estado: **enviado**\n\nEstado: **por escrever à mão**")).toBe("draft");
    expect(threadState("Estado: **abandoned**. Thursday passed.")).toBe("closed");
  });

  test("a draft overtaken by a later send is no longer open", () => {
    const ts = threadSections("## 2026-10-01\nEstado: **not sent**\n## 2026-10-05\n#### Lucy, o pão\nEstado: **enviado**\n## 2026-10-09\n#### Lucy, a carta\nEstado: **not sent**");
    expect(openDrafts(ts).map((t) => [t.date, t.title])).toEqual([["2026-10-09", "Lucy, a carta"]]);
  });

  test("the next birthday is today or later, wrapping the year, and 29 Feb falls on 28 Feb", () => {
    expect(nextBirthday("10-14", TODAY)).toEqual({ date: "2026-10-14", in: 5 });
    expect(nextBirthday("10-09", TODAY)).toEqual({ date: "2026-10-09", in: 0 });
    expect(nextBirthday("01-02", TODAY)).toEqual({ date: "2027-01-02", in: 85 });
    expect(nextBirthday("02-29", TODAY)).toEqual({ date: "2027-02-28", in: 142 });
    expect(nextBirthday(null, TODAY)).toBeNull();
  });

  test("ISO weeks", () => {
    expect(isoWeek("2026-10-09")).toBe("2026-W41");
    expect(isoWeek("2027-01-01")).toBe("2026-W53");
  });
});

describe("the garden", async () => {
  const s = await state(FIXTURE, TODAY);

  test("this week is the latest tending block within six days", () => {
    expect(s.garden.week?.heading).toBe("2026-W41 · 2026-10-06");
    expect(s.garden.thisWeek.map((e) => [e.name, e.kind, e.done])).toEqual([
      ["Sol Novo", "Growing", false],
      ["Inês Pinhal", "Carrying", false],
      ["Rui Teste", "Carrying", true],
    ]);
    expect(s.garden.thisWeek[0]!.gesture).toBe("ask about the Friday class.");
  });

  test("last water comes from the newest source", () => {
    expect(plant(s, "Rui Teste")).toMatchObject({ lastTended: "2026-10-07", lastTendedFrom: "tending", thirst: "fresh" });
    expect(plant(s, "Marco Silent")).toMatchObject({ lastTended: "2026-09-30", lastTendedFrom: "tending" });
    expect(plant(s, "Ana Exemplo")).toMatchObject({ lastTended: "2026-09-20", lastTendedFrom: "thread", thirst: "wilting" });
    expect(plant(s, "Lena")).toMatchObject({ lastTended: null, thirst: "unknown" });
  });

  test("pinned, watched and this week's plants are marked", () => {
    expect(plant(s, "Ana Exemplo").pinned).toBe("the call keeps slipping");
    expect(plant(s, "Marco Silent").watch).toEqual({ why: "birthday", until: "2026-10-20" });
    expect(plant(s, "Sol Novo").thisWeek).toBe(true);
    expect(plant(s, "Lena").thisWeek).toBe(false);
  });

  test("rhythm covers the last seven days", () => {
    expect(s.garden.rhythm.map((r) => r.date)).toEqual([
      "2026-10-03", "2026-10-04", "2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-09",
    ]);
    expect(s.garden.rhythm.filter((r) => r.active).map((r) => r.date)).toEqual(["2026-10-06", "2026-10-07"]);
  });
});

describe("each person's clocks", () => {
  const KIN = "4 - Archive/kin/Kin map.md";
  const NOW = Date.parse("2026-10-09T12:00:00");
  const H = 3_600_000;

  test("every and reply within segments set the pace and leave the note", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-"));
    await cp(FIXTURE, dir, { recursive: true });
    const map = await Bun.file(join(dir, KIN)).text();
    await Bun.write(join(dir, KIN), map.replace("Lena · ✈️ far (Berlin) · postcards.", "Lena · ✈️ far (Berlin) · every 3 weeks · reply within a day · postcards."));
    const lena = (await kinPeople(dir)).find((p) => p.name === "Lena")!;
    expect(lena).toMatchObject({ every: 21, replyWithin: 1, note: "postcards." });
    const ana = (await kinPeople(dir)).find((p) => p.name === "Ana Exemplo")!;
    expect(ana).toMatchObject({ every: null, replyWithin: null, woe: "weekly call" });
  });

  test("their unanswered message runs the reply clock; the worse clock shows", async () => {
    const people = (await kinPeople(FIXTURE)).map((p) =>
      p.name === "Rui Teste" ? { ...p, replyWithin: 1 } : p.name === "Lena" ? { ...p, replyWithin: 7 } : p,
    );
    const chats = [
      { kin: "Rui Teste", lastSent: NOW - 72 * H, lastReceived: NOW - 30 * H }, // 30h on a 1 day window
      { kin: "Lena", lastSent: NOW - 72 * H, lastReceived: NOW - 30 * H }, // 30h on a week
      { kin: "Tom Placeholder", lastSent: NOW - 2 * H, lastReceived: NOW - 30 * H }, // answered
    ];
    const g = await gardenFor(fsVault(FIXTURE), people, { pinned: [], watch: [] }, TODAY, chats, NOW);
    const p = (n: string) => g.plants.find((x) => x.name === n)!;
    // Rui was tended 2 days ago (fresh by pace), but his message is overdue.
    expect(p("Rui Teste")).toMatchObject({ waitingSince: NOW - 30 * H, thirst: "thirsty" });
    expect(p("Lena")).toMatchObject({ lastTended: "2026-10-06", lastTendedFrom: "beeper", replyWithin: 7, thirst: "fresh" });
    expect(p("Tom Placeholder")).toMatchObject({ waitingSince: null, lastTendedFrom: "beeper", replyWithin: 5, thirst: "fresh" }); // close ring's window
  });

  test("a reaction that closed their message stops the reply clock, and is not water", async () => {
    const people = await kinPeople(FIXTURE);
    const chat = { kin: "Lena", lastSent: NOW - 72 * H, lastReceived: NOW - 30 * H };
    const lena = async (acknowledged: boolean) =>
      (await gardenFor(fsVault(FIXTURE), people, { pinned: [], watch: [] }, TODAY, [{ ...chat, acknowledged }], NOW)).plants.find((x) => x.name === "Lena")!;
    const [open, closed] = [await lena(false), await lena(true)];
    expect(open.waitingSince).toBe(chat.lastReceived);
    expect(closed.waitingSince).toBeNull();
    expect(closed.lastTended).toBe(open.lastTended);
  });

  test("their message counts as contact, and care given stays his", async () => {
    const people = await kinPeople(FIXTURE);
    // Ana was last written to on 2026-09-20 (wilting); she wrote two days ago and he answered within the hour.
    const chats = [{ kin: "Ana Exemplo", lastSent: NOW - 47 * H, lastReceived: NOW - 48 * H }];
    const g = await gardenFor(fsVault(FIXTURE), people, { pinned: [], watch: [] }, TODAY, chats, NOW);
    const ana = g.plants.find((x) => x.name === "Ana Exemplo")!;
    expect(ana).toMatchObject({ daysSince: 2, thirst: "fresh", lastTended: "2026-10-07", lastTendedFrom: "beeper" });
    // Nobody answered Marco's silence, but he wrote yesterday: in touch, from him.
    const g2 = await gardenFor(fsVault(FIXTURE), people, { pinned: [], watch: [] }, TODAY, [{ kin: "Marco Silent", lastSent: 0, lastReceived: NOW - 20 * H }], NOW);
    expect(g2.plants.find((x) => x.name === "Marco Silent")).toMatchObject({ lastTended: "2026-09-30", lastHeard: "2026-10-08", daysSince: 1 });
  });

  test("a bond in his own words, and an unhurried one that never wilts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-"));
    await cp(FIXTURE, dir, { recursive: true });
    const map = await Bun.file(join(dir, KIN)).text();
    await Bun.write(join(dir, KIN), map.replace("Lena · ✈️ far (Berlin) · postcards.", "Lena · ✈️ far (Berlin) · bond: pen friend · no rhythm · postcards."));
    const people = await kinPeople(dir);
    const lena = people.find((p) => p.name === "Lena")!;
    expect(lena).toMatchObject({ bond: "pen friend", unhurried: true, note: "postcards." });
    expect(people.find((p) => p.name === "Ana Exemplo")).toMatchObject({ bond: null, unhurried: false });
    const g = await gardenFor(fsVault(dir), people, { pinned: [], watch: [] }, TODAY, [{ kin: "Lena", lastSent: NOW - 200 * 24 * H, lastReceived: NOW - 300 * 24 * H }], NOW);
    expect(g.plants.find((x) => x.name === "Lena")).toMatchObject({ interval: null, daysSince: 200, thirst: "fresh" });
  });

  test("circles and pairs on the map become the threads between people", async () => {
    const dir = await mkdtemp(join(tmpdir(), "hearth-"));
    await cp(FIXTURE, dir, { recursive: true });
    const map = await Bun.file(join(dir, KIN)).text();
    await Bun.write(
      join(dir, KIN),
      map
        .replace("old friend, call slipping.", "circle: Climbing · with: Rui · old friend, call slipping.")
        .replace("carpentry, forest.", "circles: climbing, dance · with her kids on weekends.")
        .replace("climbing on Thursdays", "circle: climbing · with [[Ana Exemplo|Ana]] and [[Nobody Here]] · Thursdays")
        .replace("dance teacher.", "circle: solo · dance teacher."),
    );
    const people = await kinPeople(dir);
    expect(people.find((p) => p.name === "Ana Exemplo")).toMatchObject({ circles: ["Climbing"], ties: ["Rui"], note: "old friend, call slipping." });
    expect(people.find((p) => p.name === "Inês Pinhal")).toMatchObject({ circles: ["climbing", "dance"], ties: [], note: "with her kids on weekends." });
    const g = await gardenFor(fsVault(dir), people, { pinned: [], watch: [] }, TODAY);
    // A circle of one is no thread, an unknown name is dropped, and a pair is kept once.
    expect(g.mesh).toEqual({
      circles: [{ name: "Climbing", members: ["Ana Exemplo", "Inês Pinhal", "Tom Placeholder"] }],
      pairs: [["Ana Exemplo", "Rui Teste"], ["Tom Placeholder", "Ana Exemplo"]],
      held: 4,
    });
    const held = (n: string) => g.plants.find((x) => x.name === n)!.heldBy;
    expect(held("Ana Exemplo")).toEqual([
      { name: "Inês Pinhal", circle: "Climbing" },
      { name: "Tom Placeholder", circle: "Climbing" },
      { name: "Rui Teste", circle: null },
    ]);
    expect(held("Rui Teste")).toEqual([{ name: "Ana Exemplo", circle: null }]);
    expect(held("Sol Novo")).toEqual([]);
  });
});

describe("watering", () => {
  async function copy() {
    const dir = await mkdtemp(join(tmpdir(), "hearth-"));
    await cp(FIXTURE, dir, { recursive: true });
    const people = (await kinPeople(dir));
    return { dir, who: (n: string) => people.find((p) => p.name === n)! };
  }
  const log = (dir: string) => Bun.file(join(dir, "4 - Archive/kin/Tending log.md")).text();

  test("fills this week's empty outcome", async () => {
    const { dir, who } = await copy();
    await waterPlant(dir, who("Sol Novo"), "she is in", TODAY);
    expect(await log(dir)).toContain("Gesture: ask about the Friday class. Outcome: tended 2026-10-09, she is in.");
    const s = await state(dir, TODAY);
    expect(s.garden.thisWeek[0]!.done).toBe(true);
    expect(plant(s, "Sol Novo")).toMatchObject({ lastTended: "2026-10-09", thirst: "fresh" });
  });

  test("someone outside this week gets a Tended line in this week's block", async () => {
    const { dir, who } = await copy();
    await waterPlant(dir, who("Lena"), "", TODAY);
    const text = await log(dir);
    expect(text).toContain("- **Carrying · Rui Teste** (🌳). Gesture: Sunday lunch. Outcome: went, 2026-10-07.\n- **Tended · Lena** 2026-10-09, from Hearth.");
    expect(text).toContain("updated: 2026-10-09");
    const s = await state(dir, TODAY);
    expect(plant(s, "Lena")).toMatchObject({ lastTended: "2026-10-09", lastTendedFrom: "water" });
    expect(s.garden.thisWeek.map((e) => e.name)).not.toContain("Lena");
  });

  test("with no block this week, starts a small one", async () => {
    const { dir, who } = await copy();
    await waterPlant(dir, who("Ana Exemplo"), "", "2026-10-20");
    expect(await log(dir)).toContain("## 2026-W43 · 2026-10-20\n\nTended from Hearth, between tending runs.\n\n- **Tended · [[Ana Exemplo]]** 2026-10-20, from Hearth.");
  });

  test("an already filled outcome is never overwritten", async () => {
    const { dir, who } = await copy();
    await waterPlant(dir, who("Rui Teste"), "", TODAY);
    const text = await log(dir);
    expect(text).toContain("Outcome: went, 2026-10-07.");
    expect(text).toContain("- **Tended · Rui Teste** 2026-10-09, from Hearth.");
  });
});

describe("pinned and watched names that match nobody on the Kin map", () => {
  const people = [{ name: "Ana Exemplo" }, { name: "Inês Pinhal" }];

  test("a name with a comma suffix, and someone removed from the map, are reported", () => {
    const config = {
      pinned: [{ name: "Ana Exemplo, her father" }, { name: "ana exemplo " }],
      watch: [{ name: "Gone Person", why: "moved away" }, { name: "Ine\u0302s Pinhal" }],
    };
    expect(notOnMap(config, people)).toEqual(["Ana Exemplo, her father", "Gone Person"]);
  });

  test("a name is reported once, and a loose `- Name` entry counts", () => {
    const config = { pinned: ["Zé", { name: "zé" }] as never, watch: [{ name: "Zé" }, { name: "" }] };
    expect(notOnMap(config, people)).toEqual(["Zé"]);
  });

  test("the dashboard carries the list, empty when every name is on the map", async () => {
    expect((await state(FIXTURE, TODAY)).config.notOnMap).toEqual([]);
    const root = await mkdtemp(join(tmpdir(), "hearth-names-"));
    await cp(FIXTURE, root, { recursive: true });
    const file = join(root, "4 - Archive/kin/Hearth.md");
    await Bun.write(file, (await Bun.file(file).text()).replace("name: Marco Silent", "name: Marco"));
    const s = await state(root, TODAY);
    expect(s.config.notOnMap).toEqual(["Marco"]);
    expect(s.config.pinned).toEqual([{ name: "Ana Exemplo", why: "the call keeps slipping" }]);
  });
});
