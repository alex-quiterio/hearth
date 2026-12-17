import { PATHS } from "../vault/layout";
import type { Vault } from "../vault/vault";
import { byListenDate, EXPERIMENT_FILE, listenOn, type Experiment } from "./practice";
import { PROJECT_OUTPUT, ROUGH_OUTPUT, type Output } from "./outputs";

const OUTPUT_PLACES: [dir: string, file: RegExp][] = [
  [PATHS.roughNotes, ROUGH_OUTPUT],
  [PATHS.projectsDir, PROJECT_OUTPUT],
];

export async function loadExperiments(vault: Vault): Promise<Experiment[]> {
  const dir = PATHS.roughNotes;
  const files = await vault.files(dir, EXPERIMENT_FILE);
  return byListenDate(
    await Promise.all(
      files.map(async (f) => ({
        name: f.replace(/\.md$/, ""),
        listenOn: listenOn((await vault.text(`${dir}/${f}`)) ?? ""),
        mtime: await vault.mtime(`${dir}/${f}`),
      })),
    ),
  );
}

/** One output note by name, read only. Only a file that is listed in an output folder and matches that folder's
 *  pattern is ever read, so a name can never reach outside those folders. */
export async function readOutput(vault: Vault, name: string): Promise<{ name: string; text: string; mtime: number } | null> {
  if (!name || /[\\/]/.test(name)) return null;
  const file = `${name}.md`;
  for (const [dir, re] of OUTPUT_PLACES) {
    if (!re.test(file) || !(await vault.files(dir, re)).includes(file)) continue;
    const text = await vault.text(`${dir}/${file}`);
    if (text != null) return { name, text, mtime: await vault.mtime(`${dir}/${file}`) };
  }
  return null;
}

export async function loadOutputs(vault: Vault): Promise<Output[]> {
  const out: Output[] = [];
  for (const [dir, re] of OUTPUT_PLACES)
    for (const f of await vault.files(dir, re))
      out.push({ name: f.replace(/\.md$/, ""), kind: f.match(re)![1]!, mtime: await vault.mtime(`${dir}/${f}`) });
  return out;
}
