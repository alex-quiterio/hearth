import { isDeepStrictEqual } from "node:util";
import { frontmatterOf } from "../shared/note";
import { sameName } from "../shared/names";
import type { IsoDate } from "../shared/dates";

// Hearth's own edits to Hearth.md, as text in and text out. Only two lists can change (pinned and
// watch), each change adds one dated line under ## Changes and bumps `updated:`. Everything else in
// the note is kept byte for byte, and an edit that would change anything else is refused.

export type HearthEdit =
  | { op: "watch"; name: string; why: string; until?: IsoDate }
  | { op: "unwatch"; name: string }
  | { op: "pin"; name: string; why: string }
  | { op: "unpin"; name: string };

type Entry = { name: string; why?: string; until?: string };

const FM = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/;
const KEY = (k: string) => new RegExp(`^${k}:(.*)$`);
const RESERVED = /^(true|false|yes|no|on|off|null|~|[-+]?\d[\d_.:eE+-]*)$/i;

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

const block = (key: string, list: Entry[]) =>
  list.length
    ? [
        `${key}:`,
        ...list.flatMap((e) => [
          `  - name: ${scalar(e.name)}`,
          ...(e.why ? [`    why: ${scalar(e.why)}`] : []),
          ...(e.until ? [`    until: ${e.until}`] : []),
        ]),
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

const listOf = (fm: Record<string, unknown>, key: string): Entry[] =>
  (Array.isArray(fm[key]) ? (fm[key] as unknown[]) : []).flatMap((e) =>
    e && typeof e === "object" && typeof (e as Entry).name === "string"
      ? [{ name: (e as Entry).name, why: typeof (e as Entry).why === "string" ? (e as Entry).why : undefined, until: dateText((e as Entry).until) }]
      : [],
  );

const dateText = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "string" ? v : undefined);

/** Hearth.md with one edit applied and logged. Throws, with a reason fit to show the model, when it cannot. */
export function editHearth(text: string, edit: HearthEdit, change: string, today: IsoDate): string {
  const m = text.match(FM);
  if (!m) throw new Error("Hearth.md has no frontmatter to edit");
  const before = frontmatterOf(text);
  if (before._error || !Object.keys(before).length) throw new Error("Hearth.md's frontmatter does not parse; fix it by hand first");
  if (!change.trim()) throw new Error("say in one line what changed and why, for ## Changes");

  const key = edit.op === "watch" || edit.op === "unwatch" ? "watch" : "pinned";
  const list = listOf(before, key);
  const i = list.findIndex((e) => sameName(e.name) === sameName(edit.name));
  let next: Entry[];
  if (edit.op === "unwatch" || edit.op === "unpin") {
    if (i < 0) throw new Error(`${edit.name} is not ${key === "watch" ? "watched" : "pinned"}`);
    next = list.filter((_, j) => j !== i);
  } else {
    const entry: Entry = { name: i >= 0 ? list[i]!.name : edit.name, why: edit.why.trim(), until: edit.op === "watch" ? edit.until : undefined };
    next = i >= 0 ? list.map((e, j) => (j === i ? entry : e)) : [...list, entry];
  }

  const lines = setUpdated(replaceKey(m[1]!.split(/\r?\n/), key, block(key, next)), today);
  const body = text.slice(m[0].length);
  const out = `---\n${lines.join("\n")}\n---\n${appendChange(body, today, change)}`;

  // The guarantee: the edited list reads back as intended, and nothing else moved.
  const after = frontmatterOf(out);
  if (after._error) throw new Error("the edit would break Hearth.md's frontmatter; nothing was written");
  const expect = next.map((e) => ({ name: e.name, ...(e.why ? { why: e.why } : {}), ...(e.until ? { until: e.until } : {}) }));
  const got = listOf(after, key).map((e) => ({ name: e.name, ...(e.why ? { why: e.why } : {}), ...(e.until ? { until: e.until } : {}) }));
  const rest = (fm: Record<string, unknown>) => {
    const { [key]: _, updated: __, ...others } = fm;
    return others;
  };
  if (!isDeepStrictEqual(got, expect) || !isDeepStrictEqual(rest(after), rest(before)))
    throw new Error("the edit would change more of Hearth.md than asked; nothing was written");
  return out;
}
