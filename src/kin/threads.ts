import { sameName } from "../shared/names";
import type { Person } from "./person";

// The threads between people on the kin map: who holds whom besides Alex.
// Nothing here is inferred. A thread exists because the map says so, either a shared
// "circle: climbing" or a pair named with "with [[Ana Exemplo]]" on one of the two lines.

export type Circle = { name: string; members: string[] };
export type Mesh = {
  /** Named groups with at least two people of the map in them. */
  circles: Circle[];
  /** Two people who have each other, each pair once. */
  pairs: [string, string][];
  /** How many people on the map have at least one other. */
  held: number;
};
/** Someone else who holds a person, and the first circle they share, if any. */
export type Holder = { name: string; circle: string | null };

type Woven = Pick<Person, "name" | "circles" | "ties">;

export function weave(people: Woven[]): Mesh {
  const names = new Map(people.map((p) => [sameName(p.name), p.name]));
  const first = (n: string) => sameName(n).split(/\s+/)[0]!;
  /** A name as written on a line to the person meant: the full name, or a first name only one person has. */
  const resolve = (written: string) => {
    const exact = names.get(sameName(written));
    if (exact) return exact;
    const same = people.filter((p) => first(p.name) === sameName(written));
    return same.length === 1 ? same[0]!.name : null;
  };

  const byCircle = new Map<string, Circle>();
  for (const p of people)
    for (const c of p.circles) {
      const k = sameName(c);
      const circle = byCircle.get(k) ?? { name: c, members: [] };
      if (!circle.members.includes(p.name)) circle.members.push(p.name);
      byCircle.set(k, circle);
    }
  const circles = [...byCircle.values()].filter((c) => c.members.length > 1);

  const seen = new Set<string>();
  const pairs: [string, string][] = [];
  for (const p of people)
    for (const written of p.ties) {
      const other = resolve(written);
      if (!other || other === p.name) continue;
      const k = [p.name, other].sort().join("\n");
      if (seen.has(k)) continue;
      seen.add(k);
      pairs.push([p.name, other]);
    }

  const held = new Set([...circles.flatMap((c) => c.members), ...pairs.flat()]);
  return { circles, pairs, held: held.size };
}

/** Everyone else who holds this person, each once: circle by circle, then the pairs. */
export function holdersOf(mesh: Mesh, name: string): Holder[] {
  const out = new Map<string, Holder>();
  for (const c of mesh.circles)
    if (c.members.includes(name)) for (const m of c.members) if (m !== name && !out.has(m)) out.set(m, { name: m, circle: c.name });
  for (const [a, b] of mesh.pairs) {
    const other = a === name ? b : b === name ? a : null;
    if (other && !out.has(other)) out.set(other, { name: other, circle: null });
  }
  return [...out.values()];
}
