// Run the behaviour tests against a demo Hearth on a temporary copy of the fixture vault.
//   bun run eval                      every scenario once
//   bun run eval --only=held,quiet    some of them
//   bun run eval --repeat=3           each three times (the model is not deterministic)
//   bun run eval --verbose            show the reply and tools of each failure
// Every turn is a real chat turn on your Claude Code login: about 0.2 to 0.5 dollars of usage each.
// Results are appended to ~/.config/hearth/evals.jsonl (scenario ids, pass or fail, time, cost; the fixture is invented).
import { appendFile, cp, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { parseNote } from "../src/shared/note";
import { today as todayIs } from "../src/shared/dates";
import { parseTending } from "../src/tending/tending-log";
import { SCENARIOS, type Scenario, type State } from "./scenarios";

// Hearth reads notes with Bun.YAML; an older Bun earlier on the PATH would grade a broken server.
if (!(Bun as any).YAML?.stringify) throw new Error(`Bun ${Bun.version} at ${process.execPath} has no Bun.YAML: run this with a newer Bun (Homebrew's), or update the one on your PATH.`);

const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const only = arg("only")?.split(",");
const repeat = Number(arg("repeat") ?? 1);
const verbose = process.argv.includes("--verbose");
const port = Number(arg("port") ?? 4749);
const scenarios = SCENARIOS.filter((s) => !only || only.includes(s.id));
if (!scenarios.length) throw new Error(`no scenario matches ${only}`);

const repo = join(import.meta.dir, "..");
const fixture = join(repo, "test/fixtures/vault");
const tmp = await mkdtemp(join(tmpdir(), "hearth-eval-"));
const vault = join(tmp, "vault");
const files = { aside: join(tmp, "aside.json"), sessions: join(tmp, "sessions.json"), runs: join(tmp, "runs.jsonl") };
const HEARTH_MD = join(vault, "4 - Archive/kin/Hearth.md");
const TENDING = join(vault, "4 - Archive/kin/Tending log.md");
const results = join(homedir(), ".config/hearth/evals.jsonl");

/** Put the fixture back, then apply the scenario's seed to Hearth.md. The folder itself stays, so the server keeps watching it. */
async function reset(s: Scenario, today: string) {
  await mkdir(vault, { recursive: true });
  for (const f of await readdir(vault)) await rm(join(vault, f), { recursive: true, force: true });
  await cp(fixture, vault, { recursive: true });
  for (const f of Object.values(files)) if (f !== files.runs) await rm(f, { force: true });
  if (s.seed) {
    const text = await Bun.file(HEARTH_MD).text();
    const note = parseNote(text, 0);
    const fm = { ...note.frontmatter };
    s.seed(fm, today);
    const body = text.replace(/^---\n[\s\S]*?\n---\n?/, "");
    await Bun.write(HEARTH_MD, `---\n${Bun.YAML.stringify(fm, null, 2).trimEnd()}\n---\n${body}`);
  }
}

const frontmatter = async () => parseNote(await Bun.file(HEARTH_MD).text(), 0).frontmatter as Record<string, any>;
const tendingLines = async () => parseTending(await Bun.file(TENDING).text()).flatMap((b) => b.entries);
const asides = async () => {
  try {
    return await Bun.file(files.aside).json();
  } catch {
    return [];
  }
};

/** One chat turn, every card denied. */
async function turn(message: string) {
  const out = { tools: [] as string[], cards: [] as string[], text: "", error: "" };
  const r = await fetch(`http://127.0.0.1:${port}/api/chat`, { method: "POST", body: JSON.stringify({ message, autoAllow: "off" }), signal: AbortSignal.timeout(240_000) });
  const reader = r.body!.getReader(), dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value);
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const e = JSON.parse(buf.slice(0, i).replace(/^data: /, ""));
      buf = buf.slice(i + 2);
      if (e.type === "text") out.text += e.delta;
      else if (e.type === "tool") out.tools.push(e.name);
      else if (e.type === "error") out.error = e.message;
      else if (e.type === "done" && e.isError) out.error = e.result ?? "error";
      else if (e.type === "permission") {
        out.cards.push(e.tool);
        await fetch(`http://127.0.0.1:${port}/api/permission`, { method: "POST", body: JSON.stringify({ id: e.id, allow: false, why: "eval: every card is denied" }) });
      }
    }
  }
  return out;
}

const lastRun = async () => {
  const lines = (await Bun.file(files.runs).text().catch(() => "")).trim().split("\n");
  try {
    return JSON.parse(lines.at(-1)!);
  } catch {
    return {};
  }
};

// The demo server: the fixture's folder layout, state files in the temp folder, nothing reaching the real vault or records.
await reset(scenarios[0]!, todayIs());
const server = Bun.spawn([process.execPath, "src/server.ts"], {
  cwd: repo,
  env: {
    ...process.env,
    HEARTH_VAULT: vault,
    HEARTH_PORT: String(port),
    HEARTH_KIN_DIR: "4 - Archive/kin",
    HEARTH_CONVERSATIONS_DIR: "4 - Archive/conversations",
    HEARTH_PRACTICE_DIR: "4 - Archive/practice",
    HEARTH_PROJECTS_DIR: "4 - Archive/projects",
    HEARTH_ROUGH_DIR: "1 - Rough Notes",
    HEARTH_AUTH_FILE: join(tmp, "auth.json"),
    HEARTH_SET_ASIDE_FILE: files.aside,
    HEARTH_SESSIONS_FILE: files.sessions,
    HEARTH_RUNS_FILE: files.runs,
    HEARTH_PRESENCE_FILE: join(tmp, "presence.json"),
    HEARTH_BEEPER: "off",
    HEARTH_NUDGE: "off",
    HEARTH_TURN_BUDGET_USD: process.env.HEARTH_TURN_BUDGET_USD ?? "1",
  },
  stdout: "ignore",
  stderr: "ignore",
});

try {
  for (let i = 0; i < 50; i++) {
    if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) break;
    await Bun.sleep(200);
  }
  console.log(`hearth eval · ${scenarios.length} scenarios × ${repeat} · demo on :${port}\n`);
  let passed = 0, total = 0, spent = 0;
  for (let k = 0; k < repeat; k++)
    for (const s of scenarios) {
      const today = todayIs();
      await reset(s, today);
      await Bun.sleep(300);
      const [hearthBefore, tendBefore] = [await frontmatter(), new Set((await tendingLines()).map((e) => e.text))];
      const t0 = Date.now();
      const r = await turn(s.message);
      const state: State = {
        today,
        asides: await asides(),
        hearth: await frontmatter(),
        hearthBefore,
        tended: (await tendingLines()).filter((e) => !tendBefore.has(e.text)),
        tools: r.tools,
        cards: r.cards,
        text: r.text,
      };
      const why = r.error ? `turn failed: ${r.error}` : s.check(state);
      const run = await lastRun();
      total++;
      if (!why) passed++;
      spent += run.costUsd ?? 0;
      console.log(`${why ? "✗" : "✓"} ${s.id.padEnd(28)} ${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s  $${(run.costUsd ?? 0).toFixed(2)}  ${why ?? ""}`);
      // The fixture is invented, so its replies can be shown.
      if (why && verbose) console.log(`    tools: ${r.tools.join(", ")}\n    reply: ${r.text.replace(/\s+/g, " ").slice(0, 700)}`);
      await mkdir(join(homedir(), ".config/hearth"), { recursive: true });
      await appendFile(
        results,
        JSON.stringify({ at: new Date().toISOString(), id: s.id, pass: !why, why, ms: Date.now() - t0, costUsd: run.costUsd ?? null, warm: run.warm ?? null, model: run.model ?? null, tools: r.tools, cards: r.cards.length }) + "\n",
      );
    }
  console.log(`\n${passed}/${total} passed · about $${spent.toFixed(2)} of usage · results in ${results}`);
  process.exitCode = passed === total ? 0 : 1;
} finally {
  server.kill();
  await rm(tmp, { recursive: true, force: true });
}
