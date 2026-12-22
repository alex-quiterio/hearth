import type { IsoDate } from "../shared/dates";
import type { RunLine } from "../chat/run-log";

// Hearth's night: once a day it reads the day's chats and run log and writes a dream note proposing
// changes, each with its evidence. The dreaming session has no tools; Hearth writes the note, and nothing
// in it changes anything until Alex says yes in a chat. Pure: inputs in, prompt and note out.

export type DreamChat = {
  title: string;
  /** Local time the chat last moved, "HH:MM". */
  at: string;
  /** Prompts, replies and one line per tool, as the chat shows them. */
  lines: { kind: "user" | "assistant" | "tool"; text: string }[];
  /** Vault notes it wrote, by name. */
  wrote: string[];
  /** What it left open, if anything. */
  open?: string;
};

/** A proposal from an earlier night and what became of it: taken, declined, or still waiting for Alex. */
export type PastProposal = { day: IsoDate; state: "open" | "taken" | "declined"; kind: string; change: string };

/** logSince: the first day the run log has a line for (null when it is empty), so a day before it reads as unmeasured, not as idle. */
/** unsent: people the morning page drafted a first line for, to whom nothing went out on Beeper that day. */
export type DreamInputs = { day: IsoDate; runs: RunLine[]; chats: DreamChat[]; principles: string | null; past?: PastProposal[]; logSince?: IsoDate | null; unsent?: string[] };

/** How far back the dream remembers its own proposals. */
export const PAST_DAYS = 28;
const PAST_WORDS = { declined: "declined", taken: "taken", open: "still open" } as const;

/** Earlier nights' proposals, newest first, declined ones first within a night: one line each. */
export function pastText(past: PastProposal[]): string {
  if (!past.length) return "(none yet)";
  const order = { declined: 0, taken: 1, open: 2 };
  return [...past]
    .sort((a, b) => b.day.localeCompare(a.day) || order[a.state] - order[b.state])
    .map((p) => `- ${p.day} · ${PAST_WORDS[p.state]} · ${p.kind ? `${p.kind} · ` : ""}${p.change}`)
    .join("\n");
}

/** Room for the day's chats in the prompt, in characters; the longest chats are cut from the middle. */
export const CHAT_ROOM = 160_000;
export const MAX_PROPOSALS = 5;

/** The day's run log in a few lines: turns, cost, models, skills, cards, guards and failures. */
export function digest(runs: RunLine[], day?: IsoDate, logSince?: IsoDate | null): string {
  if (!runs.length && day && logSince !== undefined && (logSince === null || day < logSince))
    return "The run log had not started yet, so nothing was measured this day. That is not a fault.";
  if (!runs.length) return "No turns were logged.";
  const sum = (f: (r: RunLine) => number) => runs.reduce((n, r) => n + f(r), 0);
  const count = (xs: string[]) => Object.entries(xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})).map(([k, n]) => `${k} ×${n}`);
  // Skills Claude opened and skills Alex started with a slash command, added up, saying how many were typed.
  const used = new Map<string, { all: number; slash: number }>();
  for (const r of runs)
    for (const [t, n] of Object.entries(r.tools)) {
      const [, how, name] = t.match(/^(Skill|Slash):(.+)$/) ?? [];
      if (!name) continue;
      const u = used.get(name) ?? { all: 0, slash: 0 };
      used.set(name, { all: u.all + n, slash: u.slash + (how === "Slash" ? n : 0) });
    }
  const skills = [...used].map(([name, u]) => `${name} ×${u.all}${u.slash ? ` (${u.slash} by slash)` : ""}`);
  const failed = runs.filter((r) => r.outcome !== "success");
  const cost = sum((r) => r.costUsd ?? 0);
  return [
    `${runs.length} turns, ${runs.filter((r) => !r.resumed).length} new conversations, about ${cost.toFixed(2)} dollars.`,
    `Models: ${count(runs.map((r) => r.model ?? "unknown")).join(", ")}.`,
    skills.length ? `Skills: ${skills.join(", ")}.` : "No skills ran.",
    `Cards: ${sum((r) => r.cards.asked)} asked, ${sum((r) => r.cards.allowed)} allowed, ${sum((r) => r.cards.denied)} denied.`,
    `Guards: the diary asked ${sum((r) => r.guards.diary)} times; a note that stopped parsing was caught ${sum((r) => r.guards.frontmatter)} times.`,
    failed.length ? `Turns that did not finish: ${count(failed.map((r) => r.outcome)).join(", ")}.` : "Every turn finished.",
  ].join("\n");
}

/** A chat as plain text, cut from the middle when it is longer than room. */
export function chatText(c: DreamChat, room: number): string {
  const head = `### ${c.title} (${c.at})${c.wrote.length ? ` · wrote: ${c.wrote.join(", ")}` : ""}${c.open ? ` · left open: ${c.open}` : ""}`;
  const body = c.lines.map((l) => (l.kind === "user" ? `Alex: ${l.text}` : l.kind === "assistant" ? `Claude: ${l.text}` : `  [${l.text}]`)).join("\n\n");
  if (body.length <= room) return `${head}\n\n${body}`;
  const half = Math.floor((room - 40) / 2);
  return `${head}\n\n${body.slice(0, half)}\n\n[… the middle of this chat is left out …]\n\n${body.slice(-half)}`;
}

/** The day's chats, each given an even share of the room (a short chat's spare room goes to the others). */
export function chatsText(chats: DreamChat[], room = CHAT_ROOM): string {
  const sizes = chats.map((c) => chatText(c, Infinity).length);
  let left = room, n = chats.length;
  const share = new Map<number, number>();
  // Short chats first, so what they do not use is shared by the long ones.
  for (const i of sizes.map((_, i) => i).sort((a, b) => sizes[a]! - sizes[b]!)) {
    const give = Math.min(sizes[i]!, Math.floor(left / n--));
    share.set(i, give);
    left -= give;
  }
  return chats.map((c, i) => chatText(c, share.get(i)!)).join("\n\n---\n\n");
}

export const DREAM_SYSTEM = `You are Hearth's night. Once a day you read the day's chats between Alex and Claude inside Hearth, Alex's local dashboard for kin and inner work, and the harness's own numbers for the day. You propose what should change so tomorrow goes better. You cannot act: you have no tools, and nothing you write changes anything until Alex agrees in a chat. Alex uses they/them.

Write in plain, warm, short sentences. Return only the note's body in markdown, exactly these two sections:

## What I noticed
Two to five bullets: patterns across the day, never a summary of each chat.

## Proposals
At most ${MAX_PROPOSALS}, the most useful first, each one line in this form:
- [ ] **kind** · the change, concrete enough to apply · evidence: the chat's title and what happened, in your own words

kind is one of: principle (a line for Alex's principles note: how Claude should treat Alex or speak for them, from something Alex corrected or asked for), promise (an agreement Alex made in a chat that no tool recorded), watch (someone with a ball in play who should be watched), skill (something a buchecha skill got wrong, and how to change the skill), harness (something Hearth's tools, guards or briefing made harder than it should be).

Rules:
- Propose only what the evidence shows. Never invent, never stretch one moment into a pattern.
- Quote Alex at most a few words at a time, never a whole sentence. Nothing from the diary, ever.
- Skip what was already recorded: a promise a tool already wrote, a principle already in the principles note.
- Read "Proposals from earlier nights" first. Never propose again what Alex declined, in other words either, unless the day shows something new and clearly different; then say what is new in the evidence. Skip what was taken: it is done. Do not repeat one still open: it is already waiting for Alex.
- When nothing is worth proposing, write "Nothing to propose tonight." under Proposals. That is a good night too.`;

/** The day's material, for the dreaming session's prompt. */
export function dreamPrompt(i: DreamInputs): string {
  return [
    `# ${i.day}`,
    `## The harness's numbers\n\n${digest(i.runs, i.day, i.logSince)}`,
    `## Alex's principles as they stand\n\n${i.principles?.trim() || "(no principles note yet)"}`,
    `## Proposals from earlier nights (the last ${PAST_DAYS} days) and what Alex decided\n\n${pastText(i.past ?? [])}`,
    ...(i.unsent?.length ? [`## First lines from the morning page that did not go out\n\nThe morning drafted a first line for these people and nothing reached them on Beeper that day: ${i.unsent.join(", ")}. A line that stays unsent is a signal too (the wrong person, the wrong words, or too many people at once).`] : []),
    `## The day's chats\n\n${i.chats.length ? chatsText(i.chats) : "(no chats)"}`,
    "Write tonight's note now.",
  ].join("\n\n");
}

/** The open proposals in a dream note's body: the "- [ ]" lines under ## Proposals, as written. */
export function openProposals(body: string): string[] {
  const at = body.search(/^## Proposals\s*$/m);
  if (at < 0) return [];
  const rest = body.slice(at).split("\n").slice(1);
  const end = rest.findIndex((l) => /^## /.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).filter((l) => /^\s*- \[ \]/.test(l)).map((l) => l.trim());
}

/** The note Hearth writes: a little frontmatter, the dream's body, and where it came from. */
export function dreamNote(i: { day: IsoDate; body: string; model: string | null; chats: number; turns: number }): string {
  const body = i.body.trim().replace(/^---\n[\s\S]*?\n---\n?/, "");
  const proposals = openProposals(body).length;
  return `---\ntype: [hearth-dream]\nday: ${i.day}\nproposals: ${proposals}\nchats: ${i.chats}\nturns: ${i.turns}\nmodel: ${i.model ?? "default"}\n---\n# Hearth dream · ${i.day}\n\n${body}\n\n> Written by Hearth overnight from the day's chats and run log. Nothing here has changed anything. Tick a proposal once it is done, or delete it.\n`;
}

/** Tick one open proposal ([x] taken, [-] declined), found by a piece of its text that only one open proposal has. */
export function settleProposal(note: string, piece: string, taken: boolean): string {
  const q = piece.trim().toLowerCase();
  if (!q) throw new Error("say which proposal: a few words of it");
  const lines = note.split("\n");
  const hits = lines.flatMap((l, i) => (/^\s*- \[ \]/.test(l) && l.toLowerCase().includes(q) ? [i] : []));
  if (!hits.length) throw new Error(`no open proposal mentions "${piece}"`);
  if (hits.length > 1) throw new Error(`"${piece}" matches ${hits.length} open proposals; use more of its words`);
  lines[hits[0]!] = lines[hits[0]!]!.replace("- [ ]", taken ? "- [x]" : "- [-]");
  return lines.join("\n");
}

/** The briefing's lines for the recent dreams' open proposals, newest night first, or "" when none. */
export const dreamLines = (nights: { day: IsoDate; proposals: string[] }[] | null) =>
  (nights ?? [])
    .filter((d) => d.proposals.length)
    .map((d) => `From the night of ${d.day}:\n${d.proposals.map((p) => p.replace(/^- \[ \]\s*/, "- ")).join("\n")}`)
    .join("\n\n");

export type ProposalState = "open" | "taken" | "declined";
export type Proposal = { line: number; state: ProposalState; kind: string; change: string; evidence: string };

const PROPOSAL = /^\s*- \[([ x-])\]\s*(?:\*\*([^*]+)\*\*\s*·\s*)?(.*)$/;

/** Every proposal under ## Proposals, whatever its state, with its line in the note so it can be ticked. */
export function proposals(note: string): Proposal[] {
  const lines = note.split("\n");
  const at = lines.findIndex((l) => /^## Proposals\s*$/.test(l));
  if (at < 0) return [];
  const out: Proposal[] = [];
  for (let i = at + 1; i < lines.length && !/^## /.test(lines[i]!); i++) {
    const m = lines[i]!.match(PROPOSAL);
    if (!m) continue;
    const [change, evidence = ""] = m[3]!.split(/\s*·\s*evidence:\s*/i);
    out.push({ line: i, state: m[1] === "x" ? "taken" : m[1] === "-" ? "declined" : "open", kind: (m[2] ?? "").trim(), change: change!.trim(), evidence: evidence.trim() });
  }
  return out;
}

/** Tick the proposal on this line of the note, refusing if it is not an open proposal any more. */
export function settleAt(note: string, line: number, taken: boolean): string {
  const p = proposals(note).find((x) => x.line === line);
  if (!p) throw new Error("that line is not a proposal");
  if (p.state !== "open") throw new Error(`that proposal is already ${p.state}`);
  const lines = note.split("\n");
  lines[line] = lines[line]!.replace("- [ ]", taken ? "- [x]" : "- [-]");
  return lines.join("\n");
}

/** The "What I noticed" bullets of a dream note. */
export function noticed(note: string): string[] {
  const m = note.match(/^## What I noticed\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  return (m?.[1] ?? "").split("\n").filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => l.replace(/^\s*[-*]\s+/, "").trim());
}
