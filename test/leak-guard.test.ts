import { describe, expect, test } from "bun:test";
import { addedLines, findLeaks, nameTerms, shingles } from "../scripts/leak-guard";

const vault = shingles(["- the kettle sang twice before the moon rose over the orchard wall"]);
const names = ["Tilda Marchbank", "Bo Fen"];
const at = (text: string) => ({ file: "x.ts", line: 1, text });

describe("leak guard", () => {
  test("matches whole names and capitalised parts of four letters or more", () => {
    expect(nameTerms(names)).toEqual(["Tilda Marchbank", "Tilda", "Marchbank", "Bo Fen"]);
  });

  test("blocks a name, but not a word that only contains it", () => {
    expect(findLeaks([at('const who = "Tilda";')], { names, vault })).toHaveLength(1);
    expect(findLeaks([at("// Tildaesque and marchbanks")], { names, vault })).toHaveLength(0);
  });

  test("blocks eight words in a row from the vault, whatever the case and punctuation", () => {
    const [leak] = findLeaks([at('"The kettle sang, twice, before the moon rose!"')], { names, vault });
    expect(leak?.why).toBe("words copied from the vault");
    expect(findLeaks([at("the kettle sang twice before lunch")], { names, vault })).toHaveLength(0);
  });

  test("reads added lines with their file and line number from a diff", () => {
    const diff = ["+++ b/src/a.ts", "@@ -3,0 +4,2 @@", "+one", "+two", "+++ b/b.md", "@@ -0,0 +1 @@", "+three"].join("\n");
    expect(addedLines(diff)).toEqual([
      { file: "src/a.ts", line: 4, text: "one" },
      { file: "src/a.ts", line: 5, text: "two" },
      { file: "b.md", line: 1, text: "three" },
    ]);
  });
});
