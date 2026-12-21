import { describe, expect, test } from "bun:test";
import { asideNames, bringBack, setAside, stillAside } from "../src/tending/set-aside";
import { putAside, takeBack, asidesToday } from "../src/tending/set-aside-repository";
import { tmpdir } from "node:os";
import { join } from "node:path";

const T = "2026-03-10";

describe("setting someone aside from Today", () => {
  test("one day means until tomorrow; a later answer replaces the earlier one", () => {
    let r = setAside([], "Juno Pell", 1, T);
    expect(r).toEqual([{ name: "Juno Pell", until: "2026-03-11", on: T }]);
    r = setAside(r, "juno pell", 14, T, "  needs space  ");
    expect(r).toEqual([{ name: "juno pell", until: "2026-03-24", on: T, why: "needs space" }]);
  });

  test("days are kept between one and thirty", () => {
    expect(setAside([], "Wren Okafor", 0, T)[0]!.until).toBe("2026-03-11");
    expect(setAside([], "Wren Okafor", 90, T)[0]!.until).toBe("2026-04-09");
  });

  test("they come back on their date, or earlier when brought back", () => {
    const r = setAside(setAside([], "Juno Pell", 1, T), "Wren Okafor", 3, T);
    expect([...asideNames(r, T)]).toEqual(["juno pell", "wren okafor"]);
    expect(stillAside(r, "2026-03-11").map((a) => a.name)).toEqual(["Wren Okafor"]);
    expect(bringBack(r, "WREN OKAFOR", T).map((a) => a.name)).toEqual(["Juno Pell"]);
  });

  test("with no end date they stay aside until brought back", () => {
    const r = setAside(setAside([], "Juno Pell", 3, T), "juno pell", null, T, "until we meet");
    expect(r).toEqual([{ name: "juno pell", until: null, on: T, why: "until we meet" }]);
    expect([...asideNames(r, "2031-01-01")]).toEqual(["juno pell"]);
    expect(bringBack(r, "Juno Pell", "2031-01-01")).toEqual([]);
  });

  test("the store keeps an open-ended answer", async () => {
    const file = join(tmpdir(), `hearth-aside-open-${Date.now()}.json`);
    await putAside("Juno Pell", null, "", T, file);
    await putAside("Wren Okafor", 1, "", T, file);
    expect((await asidesToday("2027-03-10", file)).map((a) => [a.name, a.until])).toEqual([["Juno Pell", null]]);
    await takeBack("Juno Pell", "2027-03-10", file);
    expect(await asidesToday("2027-03-10", file)).toEqual([]);
  });

  test("the store keeps answers across calls and drops past ones", async () => {
    const file = join(tmpdir(), `hearth-aside-${Date.now()}.json`);
    await putAside("Juno Pell", 1, "", T, file);
    await putAside("Wren Okafor", 14, "", T, file);
    expect((await asidesToday(T, file)).map((a) => a.name)).toEqual(["Juno Pell", "Wren Okafor"]);
    expect((await asidesToday("2026-03-12", file)).map((a) => a.name)).toEqual(["Wren Okafor"]);
    await takeBack("Wren Okafor", T, file);
    expect((await asidesToday(T, file)).map((a) => a.name)).toEqual(["Juno Pell"]);
  });
});
