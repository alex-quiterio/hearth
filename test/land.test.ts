import { describe, expect, test } from "bun:test";
import { latestCrossing, crossings } from "../src/land/crossing";
import { openDraftText } from "../src/conversations/thread";
import { landPeople } from "../src/land/people";
import { baseOf, items, km, nearEvents, rankProjects, type BaldioProject } from "../src/land/baldio";

// Invented content only: no real ledger, places from a made-up valley.

const LEDGER = `# Ledger

## Crossings

### 2031-03
Hands 1 · Place 2 · Runway 1 · People 0 · Readiness 3
Last step: none
Bottleneck: People
Step (agreed 2031-03-02): one coffee with the beekeeper. Check 2031-04-02, yes or no.
Detail: [[Crossing 2031-03]]

### 2031-04
Hands 2 → · Place 2 → · Runway 1 → · People 1 ↑ · Readiness not scored (journal not read)
Last step: done
Bottleneck: Runway
Step (agreed 2031-04-05): a jar for coins on the shelf, fed every Friday. Check 2031-05-05, yes or no.
Open questions: the orchard.
Detail: [[Crossing 2031-04]]
`;

describe("crossing", () => {
  test("every block, oldest first", () => {
    expect(crossings(LEDGER).map((c) => c.month)).toEqual(["2031-03", "2031-04"]);
  });

  test("the newest block: scores, the thread that holds, the step and its check", () => {
    const c = latestCrossing(LEDGER)!;
    expect(c.threads.map((t) => t.score)).toEqual([2, 2, 1, 1, null]);
    expect(c.threads[4]!.note).toBe("not scored (journal not read)");
    expect(c.threads[3]!.note).toBe("↑");
    expect([c.bottleneck, c.agreed, c.check, c.detail]).toEqual(["Runway", "2031-04-05", "2031-05-05", "Crossing 2031-04"]);
    expect(c.step).toBe("a jar for coins on the shelf, fed every Friday. Check 2031-05-05, yes or no.");
  });

  test("no ledger, no crossing", () => {
    expect(latestCrossing(null)).toBeNull();
    expect(latestCrossing("# Ledger\n\nnothing yet")).toBeNull();
  });
});

const BASE = { lat: 40, lng: -8, label: "the mill" };
const near = (dLat: number) => ({ location_lat: 40 + dLat, location_lng: -8 });

const PROJECTS: BaldioProject[] = [
  { slug: "far-forest", name: "Far Forest", ...near(3), description: "agrofloresta e bioconstrução, precisamos de voluntários", market_needs: "mãos" },
  { slug: "clay-yard", name: "Clay Yard", ...near(0.1), type_name: "Bioconstrução", description: "casas de taipa e barro", market_needs: "precisamos de mãos para o deck", stage: "enraizado" },
  { slug: "quiet-office", name: "Quiet Office", ...near(0.05), description: "consultoria" },
  { slug: "no-place", name: "No Place", location_lat: "", location_lng: "", description: "permacultura" },
  { slug: "seed-circle", name: "Seed Circle", ...near(0.2), url: "/projectos/seed-circle", description: "<p>troca de sementes, horta comunitária</p>", body: "<h2>comunidade</h2>" },
];

describe("baldio", () => {
  test("distance", () => {
    expect(Math.round(km(BASE, { lat: 41, lng: -8 }))).toBe(111);
  });

  test("near and matching first; too far or no place, no rank", () => {
    const r = rankProjects(PROJECTS, BASE);
    expect(r.map((p) => p.slug)).toEqual(["clay-yard", "seed-circle", "quiet-office"]);
    expect(r[0]!.why).toEqual(["building", "asks for hands"]);
    expect(r[0]!.km).toBe(11);
    expect(r[1]!.link).toBe("https://baldio.eu/projectos/seed-circle");
  });

  test("events: dated ones from today, soonest first, then undated; far and past ones out", () => {
    const ev = nearEvents(
      [
        { id: 1, title: "Later", start_date: "2031-06-01", ...near(0.1) },
        { id: 2, title: "Soon", start_date: "2031-05-02", ...near(0.3) },
        { id: 3, title: "Past", start_date: "2031-04-01", ...near(0.1) },
        { id: 4, title: "Undated", start_date: null, ...near(0.1) },
        { id: 5, title: "Too far", start_date: "2031-05-03", ...near(2) },
      ],
      BASE,
      "2031-05-01",
    );
    expect(ev.map((e) => e.title)).toEqual(["Soon", "Later", "Undated"]);
  });

  test("a list or an envelope", () => {
    expect(items([1, 2])).toEqual([1, 2]);
    expect(items({ items: [3], meta: [] })).toEqual([3]);
    expect(items({ error: "no" })).toEqual([]);
  });

  test("the base from frontmatter", () => {
    expect(baseOf({ base: "the mill", base_lat: 40, base_lng: -8 })).toEqual(BASE);
    expect(baseOf({ base: "nowhere" })).toBeNull();
  });
});

describe("land people", () => {
  test("one block each, in order; an unknown status is new and only web links are links", () => {
    const list = landPeople(`Intro line.

### Orla Fenn
- place: Upper Mill, ~4 km
- status: talking
- about: Keeps bees: twelve hives.
- link: https://example.org/orla

### Tib Marrow
- place: Low Ford
- status: someday
- link: javascript:alert(1)
`);
    expect(list.map((p) => [p.name, p.status, p.link])).toEqual([["Orla Fenn", "talking", "https://example.org/orla"], ["Tib Marrow", "new", null]]);
    expect(list[0]!.about).toBe("Keeps bees: twelve hives.");
    expect(list[1]!.about).toBe("");
    expect(landPeople("")).toEqual([]);
  });

  test("the card's draft: the last version of an open one, without marks; none once sent", () => {
    const file = (state: string) => `# Orla Fenn

## 2031-05-02

#### Orla Fenn (Signal, 1:1), hello

Estado: **${state}**

Draft (v1):

1. first try

Draft (v2):

1. hi Orla, how are the hives?

   i could carry boxes.
   ↳ reply to msg 12

Reasoning: short.
`;
    expect(openDraftText(file("not sent."))).toBe("hi Orla, how are the hives?\n\ni could carry boxes.");
    expect(openDraftText(file("all sent."))).toBeNull();
    expect(openDraftText("")).toBeNull();
  });
});
