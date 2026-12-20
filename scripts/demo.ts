// The demo: Hearth on the made-up fixture vault at :4748, with its state and chats in a temp folder that goes when it stops.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoEnv, forgetDemoChats } from "./demo-env";

const repo = join(import.meta.dir, "..");
const state = await mkdtemp(join(tmpdir(), "hearth-demo-"));
const server = Bun.spawn([process.execPath, "src/server.ts"], { cwd: repo, env: { ...process.env, ...demoEnv(join(repo, "test/fixtures/vault"), state, 4748) }, stdout: "inherit", stderr: "inherit" });
const stop = async () => {
  server.kill();
  await forgetDemoChats(state);
  await rm(state, { recursive: true, force: true });
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
await server.exited;
await stop();
