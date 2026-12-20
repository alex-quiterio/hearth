import { describe, expect, test } from "bun:test";
import { matchPerson } from "../src/kin/kin-map";

const people = [{ name: "Tom Placeholder" }, { name: "Inês Pinhal" }, { name: "Rui Teste" }, { name: "Rui Outro" }, { name: "Lena" }];

describe("who a name means on the Kin map", () => {
  test("the name as written, whatever the case", () => {
    expect(matchPerson(people, "Tom Placeholder")).toEqual({ person: { name: "Tom Placeholder" } });
    expect(matchPerson(people, "  inês pinhal ")).toEqual({ person: { name: "Inês Pinhal" } });
    expect(matchPerson(people, "Lena")).toEqual({ person: { name: "Lena" } });
  });

  test("a first name that only one person has", () => {
    expect(matchPerson(people, "Tom")).toEqual({ person: { name: "Tom Placeholder" } });
    expect(matchPerson(people, "inês")).toEqual({ person: { name: "Inês Pinhal" } });
  });

  test("a first name two people share names them both instead of guessing", () => {
    expect(matchPerson(people, "Rui")).toEqual({ several: ["Rui Teste", "Rui Outro"] });
  });

  test("anyone else is nobody: no surname-only or partial guesses", () => {
    expect(matchPerson(people, "Placeholder")).toBeNull();
    expect(matchPerson(people, "To")).toBeNull();
    expect(matchPerson(people, "")).toBeNull();
  });
});
