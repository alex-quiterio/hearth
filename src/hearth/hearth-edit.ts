import { isDeepStrictEqual } from "node:util";
import { frontmatterOf } from "../shared/note";
import { sameName } from "../shared/names";
import type { IsoDate } from "../shared/dates";
import { DEFAULT_PANELS } from "./hearth-config";

// Hearth's own edits to Hearth.md, as text in and text out. Five keys can change (pinned, watch,
// now, promises and panels), each change adds one dated line under ## Changes and bumps `updated:`.
// Everything else in the note is kept byte for byte, and an edit that would change anything else
// is refused.

export type HearthEdit =
  | { op: "watch"; name: string; why: string; until?: IsoDate }
  | { op: "unwatch"; name: string }
  | { op: "pin"; name: string; why: string }
  | { op: "unpin"; name: string }
  /** Add a Now item, or rewrite the one with this `what`: fields given replace, fields left out stay, "" drops one.
   *  A new item naming someone the list already names is refused unless `separate`. */
  | { op: "now"; what: string; why?: string; run?: string; until?: IsoDate | ""; separate?: boolean }
  | { op: "unnow"; what: string }
  /** Make a promise, or rewrite the one with this `what` (a new due is a renegotiation): fields given replace, left out stay, "" drops one. */
  | { op: "promise"; what: string; to?: string; due?: IsoDate; why?: string }
  /** Close a promise, by its `what`: kept, or let go out loud. Either way it leaves the list and ## Changes says which. */
  | { op: "unpromise"; what: string }
  /** The Kin screen's panels, in order. */
  | { op: "panels"; panels: string[] };

type Entry = Record<string, string>;

/** The fields of each list's items, in the order they are written. The first one names the item. */
const FIELDS = {
  pinned: ["name", "why"],
  watch: ["name", "why", "until"],
  now: ["what", "why", "run", "until"],
  promises: ["what", "to", "due", "why"],
} as const;
type ListKey = keyof typeof FIELDS;

const FM = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/;
const KEY = (k: string) => new RegExp(`^${k}:(.*)$`);
const RESERVED = /^(true|false|yes|no|on|off|null|~|[-+]?\d[\d_.:eE+-]*)$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A YAML scalar: plain when that reads back the same, otherwise double quoted (JSON is valid YAML). */
export function scalar(s: string): string {
  const plain =
    s === s.trim() &&
    s.length > 0 &&
    /^[\p{L}\p{N}(]/u.test(s) &&
    !/[:#]\s|\s#|:$|[\n\t]/.test(s) &&
    !/^[\[{&*!|>'%@`]/.test(s) &&
    !RESERVED.test(s);
  return plain ? s : JSON.stringify(s);
}

/** A date stays plain so YAML reads it as a date, as the skills write it. */
const value = (field: string, v: string) => ((field === "until" || field === "due") && DATE.test(v) ? v : scalar(v));

const block = (key: ListKey, list: Entry[]) =>
  list.length
    ? [
        `${key}:`,
        ...list.flatMap((e) =>
          FIELDS[key].filter((f) => e[f]).map((f, i) => `${i === 0 ? "  - " : "    "}${f}: ${value(f, e[f]!)}`),
        ),
      ]
    : [`${key}: []`];

/** The frontmatter lines with one top-level key's block replaced (or added before the end). */
function replaceKey(lines: string[], key: string, next: string[]): string[] {
  const at = lines.findIndex((l) => KEY(key).test(l));
  if (at < 0) return [...lines, ...next];
  let end = at + 1;
  while (end < lines.length && (lines[end] === "" || /^[\s-]/.test(lines[end]!))) end++;
  // Blank lines before the next key belong to the layout, not to this block.
  while (end > at + 1 && lines[end - 1] === "") end--;
  return [...lines.slice(0, at), ...next, ...lines.slice(end)];
}

const setUpdated = (lines: string[], today: IsoDate) => lines.map((l) => (/^updated:/.test(l) ? `updated: ${today}` : l));

/** Adds `- today · line` as the last item under ## Changes, making the section when there is none. */
export function appendChange(body: string, today: IsoDate, line: string): string {
  const entry = `- ${today} · ${line.replace(/\s*\n\s*/g, " ").trim()}`;
  const lines = body.split("\n");
  const at = lines.findIndex((l) => /^## changes\s*$/i.test(l));
  if (at < 0) return `${body.replace(/\s*$/, "")}\n\n## Changes\n\n${entry}\n`;
  let end = lines.findIndex((l, i) => i > at && /^## /.test(l));
  if (end < 0) end = lines.length;
  let last = end;
  while (last > at + 1 && lines[last - 1]!.trim() === "") last--;
  return [...lines.slice(0, last), entry, ...lines.slice(last)].join("\n");
}

const text = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined);

/** A list as plain entries: only the known fields, only the ones that are set. */
const listOf = (fm: Record<string, unknown>, key: ListKey): Entry[] => {
  const [id] = FIELDS[key];
  return (Array.isArray(fm[key]) ? (fm[key] as unknown[]) : []).flatMap((e) => {
    if (!e || typeof e !== "object" || typeof (e as Entry)[id] !== "string") return [];
    const out: Entry = {};
    for (const f of FIELDS[key]) {
      const v = text((e as Record<string, unknown>)[f]);
      if (v) out[f] = v;
    }
    return [out];
  });
};

const panelsOf = (fm: Record<string, unknown>) => (Array.isArray(fm.panels) ? (fm.panels as unknown[]).map(String) : null);
const sameWhat = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const words = (s: string) => s.match(/\p{L}{3,}/gu) ?? [];
const NOT_NAMES = new Set(["the", "one", "and", "for", "with", "before", "after"]);
/** Capitalised words, in lower case: near enough to the names in a Now item, for people off the Kin map too. */
const namesIn = (s: string) => words(s).filter((w) => /^\p{Lu}/u.test(w)).map((w) => w.toLowerCase()).filter((w) => !NOT_NAMES.has(w));
/** The same for prose, where a sentence's first word is capitalised without being a name. */
const namesInProse = (s: string) => namesIn(s.replace(/(^|[.!?:]\s+)["'(]*\p{L}+/gu, "$1"));

/** Now items that share a name with a new item's `what`, whichever of the two wrote it with a capital. */
function sharingName(list: Entry[], what: string): Entry[] {
  const said = new Set(words(what).map((w) => w.toLowerCase())), named = namesIn(what);
  return list.filter((e) => {
    const has = new Set(words(`${e.what} ${e.why ?? ""}`).map((w) => w.toLowerCase()));
    return named.some((n) => has.has(n)) || [...namesIn(e.what!), ...namesInProse(e.why ?? "")].some((n) => said.has(n));
  });
}

/** The key an edit changes and its new value, or a thrown reason. */
function apply(before: Record<string, unknown>, edit: HearthEdit): { key: ListKey; next: Entry[] } | { key: "panels"; next: string[] } {
  if (edit.op === "panels") {
    const next = edit.panels.map((p) => p.trim()).filter(Boolean);
    const unknown = next.filter((p) => !DEFAULT_PANELS.includes(p));
    if (unknown.length) throw new Error(`no panel called ${unknown.join(", ")}; the panels are ${DEFAULT_PANELS.join(", ")}`);
    if (new Set(next).size !== next.length) throw new Error("a panel is listed twice");
    if (!next.length) throw new Error("keep at least one panel");
    return { key: "panels", next };
  }
  if (edit.op === "now" || edit.op === "unnow") {
    if (!edit.what.trim()) throw new Error("a Now item needs its what");
    const list = listOf(before, "now");
    const i = list.findIndex((e) => sameWhat(e.what!, edit.what));
    if (edit.op === "unnow") {
      if (i < 0) throw new Error(`there is no Now item "${edit.what}"`);
      return { key: "now", next: list.filter((_, j) => j !== i) };
    }
    const near = i < 0 && !edit.separate ? sharingName(list, edit.what) : [];
    if (near.length) {
      const shown = near.map((e) => `"${e.what}"${e.until ? ` (until ${e.until})` : ""}${e.why ? `: ${e.why}` : ""}`).join("\n- ");
      throw new Error(`Now already names them:\n- ${shown}\nIf it is the same thing, rewrite that item by its exact \`what\`, or leave it be; if it is a different one, call again with separate: true`);
    }
    const entry: Entry = { ...(i >= 0 ? list[i] : {}), what: i >= 0 ? list[i]!.what! : edit.what.trim() };
    for (const f of ["why", "run", "until"] as const) {
      const v = edit[f];
      if (v === undefined) continue;
      if (v.trim()) entry[f] = v.trim();
      else delete entry[f];
    }
    return { key: "now", next: i >= 0 ? list.map((e, j) => (j === i ? entry : e)) : [...list, entry] };
  }
  if (edit.op === "promise" || edit.op === "unpromise") {
    if (!edit.what.trim()) throw new Error("a promise needs its what");
    const list = listOf(before, "promises");
    const i = list.findIndex((e) => sameWhat(e.what!, edit.what));
    if (edit.op === "unpromise") {
      if (i < 0) throw new Error(`there is no promise "${edit.what}"`);
      return { key: "promises", next: list.filter((_, j) => j !== i) };
    }
    const entry: Entry = { ...(i >= 0 ? list[i] : {}), what: i >= 0 ? list[i]!.what! : edit.what.trim() };
    for (const f of ["to", "due", "why"] as const) {
      const v = edit[f];
      if (v === undefined) continue;
      if (v.trim()) entry[f] = v.trim();
      else delete entry[f];
    }
    if (!entry.due) throw new Error("a promise needs a due date, YYYY-MM-DD: without one it can never come due");
    // Kept in the order they come due, so the note reads as a list of what is next.
    const next = (i >= 0 ? list.map((e, j) => (j === i ? entry : e)) : [...list, entry]).sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
    return { key: "promises", next };
  }
  const key = edit.op === "watch" || edit.op === "unwatch" ? "watch" : "pinned";
  const list = listOf(before, key);
  const i = list.findIndex((e) => sameName(e.name!) === sameName(edit.name));
  if (edit.op === "unwatch" || edit.op === "unpin") {
    if (i < 0) throw new Error(`${edit.name} is not ${key === "watch" ? "watched" : "pinned"}`);
    return { key, next: list.filter((_, j) => j !== i) };
  }
  const entry: Entry = { name: i >= 0 ? list[i]!.name! : edit.name, why: edit.why.trim() };
  if (edit.op === "watch" && edit.until) entry.until = edit.until;
  return { key, next: i >= 0 ? list.map((e, j) => (j === i ? entry : e)) : [...list, entry] };
}

/** Hearth.md with one edit applied and logged. Throws, with a reason fit to show the model, when it cannot. */
export function editHearth(text: string, edit: HearthEdit, change: string, today: IsoDate): string {
  const m = text.match(FM);
  if (!m) throw new Error("Hearth.md has no frontmatter to edit");
  const before = frontmatterOf(text);
  if (before._error || !Object.keys(before).length) throw new Error("Hearth.md's frontmatter does not parse; fix it by hand first");
  if (!change.trim()) throw new Error("say in one line what changed and why, for ## Changes");

  const done = apply(before, edit);
  const lines = m[1]!.split(/\r?\n/);
  const replaced =
    done.key === "panels"
      ? replaceKey(lines, "panels", [`panels: [${done.next.join(", ")}]`])
      : replaceKey(lines, done.key, block(done.key, done.next));
  const out = `---\n${setUpdated(replaced, today).join("\n")}\n---\n${appendChange(text.slice(m[0].length), today, change)}`;

  // The guarantee: the edited key reads back as intended, and nothing else moved.
  const after = frontmatterOf(out);
  if (after._error) throw new Error("the edit would break Hearth.md's frontmatter; nothing was written");
  const got = done.key === "panels" ? panelsOf(after) : listOf(after, done.key);
  const rest = (fm: Record<string, unknown>) => {
    const { [done.key]: _, updated: __, ...others } = fm;
    return others;
  };
  if (!isDeepStrictEqual(got, done.next) || !isDeepStrictEqual(rest(after), rest(before)))
    throw new Error("the edit would change more of Hearth.md than asked; nothing was written");
  return out;
}
