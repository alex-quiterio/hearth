// `bun run check` for the page: join the parts as the server does and let node check the syntax.
import { join } from "node:path";
import { tmpdir } from "node:os";
import { appScript } from "../src/http/app-script";

const out = join(tmpdir(), "hearth-app-check.js");
await Bun.write(out, await appScript(join(import.meta.dir, "../public")));
const r = Bun.spawnSync(["node", "--check", out], { stderr: "inherit" });
process.exit(r.exitCode ?? 1);
