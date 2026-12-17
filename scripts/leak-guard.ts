// A pre-commit check that keeps the vault out of this repo: it blocks a commit whose added
// lines carry a name from the Kin map, or eight words in a row copied from the vault's
// kin, conversation and practice notes, or a crossing. It reads the vault when it runs,
// so the guard itself holds none of its content.
//
//   bun scripts/leak-guard.ts          staged changes (what the pre-commit hook runs)
//   bun scripts/leak-guard.ts --all    every tracked file
//
// A real hit is fixed by inventing the content instead. To commit anyway, once:
// git commit --no-verify.

export type Line = { file: string; line: number; text: string };
export type Leak = Line & { why: string };

const WINDOW = 8;
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}€']+/gu) ?? [];

/** Every run of WINDOW words in these texts, joined by spaces. */
export function shingles(texts: string[]): Set<string> {
  const out = new Set<string>();
  for (const t of texts)
    for (const para of t.split(/\n/)) {
      const w = words(para);
      for (let i = 0; i + WINDOW <= w.length; i++) out.add(w.slice(i, i + WINDOW).join(" "));
    }
  return out;
}

/** The words a name is matched by: the whole name, and each part of four letters or more, capitalised. */
export function nameTerms(names: string[]): string[] {
  const out = new Set<string>();
  for (const n of names) {
    const name = n.normalize("NFC").trim();
    if (!name) continue;
    out.add(name);
    for (const part of name.split(/\s+/)) if (part.length >= 4 && /^\p{Lu}/u.test(part)) out.add(part);
  }
  return [...out];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function findLeaks(lines: Line[], { names, vault }: { names: string[]; vault: Set<string> }): Leak[] {
  const terms = nameTerms(names);
  const nameRe = terms.length ? new RegExp(`(?<![\\p{L}])(${terms.map(escape).join("|")})(?![\\p{L}])`, "u") : null;
  const leaks: Leak[] = [];
  for (const l of lines) {
    const hit = nameRe?.exec(l.text.normalize("NFC"));
    if (hit) {
      leaks.push({ ...l, why: `a name from the Kin map ("${hit[1]}")` });
      continue;
    }
    const w = words(l.text);
    for (let i = 0; i + WINDOW <= w.length; i++)
      if (vault.has(w.slice(i, i + WINDOW).join(" "))) {
        leaks.push({ ...l, why: "words copied from the vault" });
        break;
      }
  }
  return leaks;
}

/** Added lines from `git diff --cached -U0`, with their file and line number. */
export function addedLines(diff: string): Line[] {
  const out: Line[] = [];
  let file = "";
  let n = 0;
  for (const raw of diff.split("\n")) {
    if (raw.startsWith("+++ ")) file = raw.replace(/^\+\+\+ (b\/)?/, "");
    else if (raw.startsWith("@@")) n = Number(/\+(\d+)/.exec(raw)?.[1] ?? 0);
    else if (raw.startsWith("+")) out.push({ file, line: n++, text: raw.slice(1) });
  }
  return out;
}

async function main() {
  const { fsVault } = await import("../src/vault/vault");
  const { findVault } = await import("../src/vault/locate");
  const { PATHS } = await import("../src/vault/layout");
  const { loadKinMap } = await import("../src/kin/kin-map-repository");

  const root = await findVault().catch(() => null);
  if (!root) {
    console.log("leak guard: no vault found here, skipping");
    return;
  }
  const vault = fsVault(root);
  const map = await loadKinMap(vault);
  const names = (map?.rings ?? []).flatMap((r) => r.people.flatMap((p) => [p.name, ...p.aka]));

  const texts: string[] = [];
  const read = async (dir: string, match = /\.md$/) => {
    for (const f of await vault.files(dir, match)) texts.push((await vault.text(`${dir}/${f}`)) ?? "");
  };
  await read(PATHS.kinDir);
  await read(PATHS.conversations);
  await read(PATHS.practiceDir);
  await read(PATHS.projectsDir, /^Crossing .*\.md$/);
  texts.push((await vault.text(PATHS.home)) ?? "");

  const run = (args: string[]) => Bun.spawnSync(["git", ...args]).stdout.toString();
  const all = process.argv.includes("--all");
  const lines: Line[] = all
    ? run(["ls-files"])
        .split("\n")
        .filter((f) => f && !/\.(png|jpe?g|gif|ico|icns|woff2?|lockb)$/.test(f) && f !== "bun.lock")
        .flatMap((file) => {
          const text = run(["show", `:${file}`]);
          return text.split("\n").map((t, i) => ({ file, line: i + 1, text: t }));
        })
    : addedLines(run(["diff", "--cached", "-U0", "--no-color", "--diff-filter=AM"]));

  // The vault quotes Hearth too (its panels, its log headers). Words already in the repo
  // came from here, so on a commit only new copies count.
  const copied = shingles(texts);
  if (!all) {
    const tracked = run(["ls-files"]).split("\n").filter((f) => f.endsWith(".ts") || f.endsWith(".md") || f.startsWith("public/"));
    for (const s of shingles(tracked.map((f) => run(["show", `HEAD:${f}`])))) copied.delete(s);
  }

  const leaks = findLeaks(lines, { names, vault: copied });
  if (!leaks.length) return;
  console.error(`leak guard: ${leaks.length} line(s) look like they came from the vault:`);
  for (const l of leaks) console.error(`  ${l.file}:${l.line}  ${l.why}`);
  console.error("Invent the content instead. If it is really fine, commit with --no-verify.");
  process.exit(1);
}

if (import.meta.main) await main();
