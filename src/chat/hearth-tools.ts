import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { WritableVault } from "../vault/vault";
import { changeHearth, hearthNow, tendedFromChat } from "../app/hearth-commands";
import { PATHS } from "../vault/layout";

// Hearth's own tools for the chat: its state as data, and the few changes it makes itself, each
// checked before anything is written. They run in this process, as mcp__hearth__*.

const text = (s: string) => ({ content: [{ type: "text" as const, text: s }] });
const failed = (e: unknown) => ({ content: [{ type: "text" as const, text: `Not done: ${(e as Error).message}` }], isError: true });
const run = (f: () => Promise<string>) => f().then(text, failed);

const who = z.string().min(1).describe("Their name as the Kin map writes it");
const why = z.string().min(1).describe("Why, in a line or two: what is live and whose move it is");
const change = z.string().min(1).describe("One line for ## Changes in Hearth.md: what changed and why");

export const hearthTools = (vault: WritableVault) =>
  createSdkMcpServer({
    name: "hearth",
    version: "1.0.0",
    tools: [
      tool(
        "hearth_now",
        "What Hearth says is alive today, as JSON: pinned, watched (with whether each is still open), the Now list, drafts waiting to be sent, and pinned or watched names that match nobody on the Kin map.",
        {},
        async () => text(JSON.stringify(await hearthNow(vault), null, 1)),
        { annotations: { readOnlyHint: true } },
      ),
      tool(
        "hearth_watch",
        "Watch someone on the Kin map, or rewrite why and until if they are already watched. Use this instead of editing Hearth.md's watch list by hand.",
        { name: who, why, until: z.string().optional().describe("YYYY-MM-DD, when this stops being live"), change },
        (a) => run(() => changeHearth(vault, { op: "watch", name: a.name, why: a.why, until: a.until }, a.change)),
      ),
      tool("hearth_unwatch", "Stop watching someone.", { name: who, change }, (a) => run(() => changeHearth(vault, { op: "unwatch", name: a.name }, a.change))),
      tool(
        "hearth_pin",
        "Pin someone on the Kin map (held close, no task), or rewrite why if already pinned. Use this instead of editing Hearth.md's pinned list by hand.",
        { name: who, why, change },
        (a) => run(() => changeHearth(vault, { op: "pin", name: a.name, why: a.why }, a.change)),
      ),
      tool("hearth_unpin", "Unpin someone.", { name: who, change }, (a) => run(() => changeHearth(vault, { op: "unpin", name: a.name }, a.change))),
      tool(
        "hearth_tended",
        "Mark someone on the Kin map tended today, in the Tending log, as the page's button does. Only when Alex says they reached them.",
        { name: who, note: z.string().optional().describe("A few words on how") },
        (a) => run(() => tendedFromChat(vault, a.name, a.note ?? "")),
      ),
    ],
  });

/** The vault note a Hearth tool call wrote, or null: none for hearth_now, none when the tool refused. */
export function toolWrites(tool: string, response: unknown): string | null {
  const name = tool.replace(/^mcp__hearth__/, "");
  let refused = false;
  try {
    refused = JSON.stringify(response ?? "").includes("Not done:");
  } catch {}
  if (refused) return null;
  if (/^hearth_(un)?(watch|pin)$/.test(name)) return PATHS.hearth;
  if (name === "hearth_tended") return PATHS.tendingLog;
  return null;
}
