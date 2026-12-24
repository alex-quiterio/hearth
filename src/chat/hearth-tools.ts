import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { WritableVault } from "../vault/vault";
import { asideFromChat, changeHearth, hearthNow, tendedFromChat } from "../app/hearth-commands";
import { heldFromChat, holdersNow } from "../app/holders";
import { PATHS } from "../vault/layout";
import { settleDream } from "../dream/dream-repository";
import { DEFAULT_PANELS } from "../hearth/hearth-config";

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
        "What Hearth says is alive today, as JSON: pinned, watched (with whether each is still open), the Now list, open promises (with whether each is late), drafts waiting to be sent, who is most worth reaching today and why (the page's Today ranking), and pinned or watched names that match nobody on the Kin map.",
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
        "hearth_now_set",
        "Add an item to the Inner screen's Now list, or rewrite the one with this `what`. Fields you leave out stay as they are; pass \"\" to drop one. A new item that names someone the list already names is not added: the existing items come back instead, to rewrite or to add beside with separate: true. Use this instead of editing Hearth.md's now list by hand.",
        {
          what: z.string().min(1).describe("The item, in a few words; also how an existing one is found"),
          why: z.string().optional().describe("Why it matters now, a line or two"),
          run: z.string().optional().describe("The prompt its button starts in the chat"),
          until: z.string().optional().describe("YYYY-MM-DD, when it stops being live, or \"\" to drop the date"),
          separate: z.boolean().optional().describe("true only after seeing the existing items about the same person, when this one is a different matter"),
          change,
        },
        (a) => run(() => changeHearth(vault, { op: "now", what: a.what, why: a.why, run: a.run, until: a.until, separate: a.separate }, a.change)),
      ),
      tool(
        "hearth_now_drop",
        "Take an item off the Now list, by its `what`.",
        { what: z.string().min(1), change },
        (a) => run(() => changeHearth(vault, { op: "unnow", what: a.what }, a.change)),
      ),
      tool(
        "hearth_promise",
        "Record an agreement Alex made, or rewrite the one with this `what`: something said to someone (\"before the 27th\", \"I'll send it Monday\") or a step Alex took on with a date. A new due on an existing promise is a renegotiation, so do it only after it was said out loud to whoever it was made to. Fields you leave out stay; \"\" drops one. Only on Alex's word or a message Alex sent, never on your own judgement.",
        {
          what: z.string().min(1).describe("The promise, in a few words; also how an existing one is found"),
          to: z.string().optional().describe("Who it was made to: their name as the Kin map writes it when they are on it, or any name; leave out for a promise to Alex themselves"),
          due: z.string().optional().describe("YYYY-MM-DD, when it comes due; required for a new promise"),
          why: z.string().optional().describe("Where it was made and what keeping it takes, a line"),
          change,
        },
        (a) => run(() => changeHearth(vault, { op: "promise", what: a.what, to: a.to, due: a.due, why: a.why }, a.change)),
      ),
      tool(
        "hearth_promise_close",
        "Close a promise, by its `what`, once Alex says it was kept, or that they let it go out loud with whoever it was made to. Say which in `change` (\"kept: …\" or \"let go, said to …\"). Never close one quietly because its date passed.",
        { what: z.string().min(1), change },
        (a) => run(() => changeHearth(vault, { op: "unpromise", what: a.what }, a.change)),
      ),
      tool(
        "hearth_panels",
        `Set which panels the Kin screen shows, in order. The panels: ${DEFAULT_PANELS.join(", ")}.`,
        { panels: z.array(z.string()).min(1), change },
        (a) => run(() => changeHearth(vault, { op: "panels", panels: a.panels }, a.change)),
      ),
      tool(
        "hearth_left_open",
        "Tell the next chat what this one leaves unfinished, in one line: a draft not sent, a question waiting on Alex, a step promised. It shows in the next chat's briefing under Lately. Call it again to change it, or with \"\" once nothing is left open. Never the content of a draft or anything from the diary: just what is open.",
        { open: z.string().max(300).describe("One line, or \"\" when nothing is left open") },
        async () => text("noted for the next chat"),
      ),
      tool(
        "hearth_set_aside",
        "Set someone aside from Today when Alex says not now about them: 1 day for not today, 3 for a few days, 14 for two weeks. When Alex gives no end (until we meet, until I say), leave days out and pass open_ended: true; it then holds until hearth_bring_back. The page, the ranking, the morning's page and your briefing all honour it. Only on Alex's word, never on your own judgement.",
        {
          name: who,
          days: z.number().int().min(1).max(30).optional().describe("How many days; leave out when open_ended"),
          open_ended: z.boolean().optional().describe("true for no end date: until Alex says to bring them back"),
          why: z.string().optional().describe("Alex's reason, in a few of their words, if they gave one"),
        },
        (a) =>
          run(() => {
            if (a.open_ended && a.days != null) throw new Error("give days or open_ended, not both");
            if (!a.open_ended && a.days == null) throw new Error("give days (1 to 30), or open_ended: true for no end date");
            return asideFromChat(vault, a.name, a.open_ended ? "open" : a.days!, a.why ?? "");
          }),
      ),
      tool("hearth_bring_back", "Bring someone set aside back onto Today before their date, or out of an open-ended set-aside.", { name: who }, (a) => run(() => asideFromChat(vault, a.name, null))),
      tool(
        "hearth_tended",
        "Mark someone on the Kin map tended today, in the Tending log, as the page's button does. Only when Alex says they reached them.",
        { name: who, note: z.string().optional().describe("A few words on how") },
        (a) => run(() => tendedFromChat(vault, a.name, a.note ?? "")),
      ),
      tool(
        "hearth_held",
        "Record that someone on the Kin map held Alex today: listened, stayed, helped, was told the hard thing. A Held line in the Tending log, the other direction of care; it feeds Hearth's reading of who holds Alex. Only when Alex says so plainly; if it is unclear, ask first.",
        { name: who, note: z.string().optional().describe("A few of Alex's own words on how, nothing private beyond that") },
        (a) => run(() => heldFromChat(vault, a.name, a.note ?? "")),
      ),
      tool(
        "hearth_holders",
        "Who holds Alex right now, as Hearth reads it, as JSON: each person with why (held lately, reached first), and every recorded time someone held Alex. Recomputed on every call.",
        {},
        async () => text(JSON.stringify(await holdersNow(vault), null, 1)),
        { annotations: { readOnlyHint: true } },
      ),
      tool(
        "hearth_dream_settle",
        "Tick one of the proposals from Hearth's night (in the briefing) once Alex has taken it (taken: true, after it was applied) or declined it (taken: false). Never on your own judgment, only on Alex's word. Not a vault write.",
        { proposal: z.string().describe("A few words that only this open proposal contains"), taken: z.boolean() },
        (a) => run(() => settleDream(a.proposal, a.taken)),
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
  if (/^hearth_((un)?(watch|pin)|now_set|now_drop|promise|promise_close|panels)$/.test(name)) return PATHS.hearth;
  if (name === "hearth_tended" || name === "hearth_held") return PATHS.tendingLog;
  return null;
}
