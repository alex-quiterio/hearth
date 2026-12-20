import { config } from "./config";
import { findVault } from "./vault/locate";
import { fsVault } from "./vault/vault";
import { WATCHED } from "./vault/layout";
import { watchVault } from "./vault/watcher";
import { watchBeeper } from "./talk/beeper-watcher";
import { beeperPulse, dashboard } from "./app/dashboard";
import { presenceStore } from "./nudge/presence-repository";
import { startNudger } from "./nudge/nudger";
import { sweepAttachments } from "./attachments/attachments";
import { loadAuth, AUTH_FILE } from "./access/auth";
import { routes } from "./http/routes";
import { startSpares } from "./chat/spare";
import { hearthTools } from "./chat/hearth-tools";
import { startDreamer } from "./dream/dreamer";

// The composition root: find the vault, wire the adapters to the application, serve.

const vault = fsVault(await findVault());
const watcher = await watchVault(vault, WATCHED);
const beeper = watchBeeper(() => beeperPulse(vault));

sweepAttachments();
setInterval(sweepAttachments, 3600 * 1000);

const hasPassword = await loadAuth();

// A Claude Code process started ahead of time, so a new conversation's first reply comes sooner.
if (config.prewarm) startSpares({ vault: vault.root, sandboxed: config.sandbox.enabled, mcpServers: () => ({ hearth: hearthTools(vault) }) });

// Hearth's night: once a day, proposals from the day before, which change nothing until Alex agrees.
if (config.dream.enabled) startDreamer(vault, config.dream.at);

const presence = presenceStore();
const url = `http://127.0.0.1:${config.server.port}`;
if (config.nudge.enabled)
  startNudger({
    presence,
    at: config.nudge.at,
    url,
    facts: async () => {
      const d = await dashboard(vault);
      return { question: !!d.inner.question, drafts: d.drafts.length };
    },
  });

Bun.serve({
  hostname: "127.0.0.1", // never off this machine: the vault holds inner work
  port: config.server.port,
  idleTimeout: 0,
  routes: routes({ vault, hasPassword, onVaultChange: watcher.subscribe, onBeeperChange: beeper.subscribe, visit: presence.visit }),
  fetch: () => new Response("not found", { status: 404 }),
});

console.log(`hearth · vault ${vault.root}\n        ${url}`);
if (!hasPassword) console.log(`        no password set (${AUTH_FILE}): run \`bun run password\` before sharing it beyond this Mac`);
