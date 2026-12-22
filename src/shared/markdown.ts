import { config } from "../config";

// Presentation only: the domain keeps markdown, the read model renders it at the edge.

export type Html = string;

/** A numbered list written straight under a paragraph, starting at 0 or mid-count, gets the blank line that makes it a list.
 *  Strict markdown only lets a list that starts at 1 interrupt a paragraph, so "0. First..." would run into the text above it. */
export function looseLists(src: string): string {
  const out: string[] = [];
  let fenced = false;
  for (const line of src.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const prev = out.at(-1) ?? "";
    const startsList = /^\d{1,2}[.)]\s+\S/.test(line) && !/^1[.)]\s/.test(line);
    const prevIsProse = prev.trim() !== "" && !/^\s*(\d+[.)]\s|[-*+]\s|#{1,6}\s|>|\|)/.test(prev) && !/^\s{2,}/.test(prev);
    if (!fenced && startsList && prevIsProse) out.push("");
    out.push(line);
  }
  return out.join("\n");
}

/** Markdown to HTML, with [[wiki links]] opening the note in Obsidian. */
export function md(src: string, vaultName = config.vault.name): Html {
  if (!src.trim()) return "";
  const linked = src.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target: string, label?: string) => {
    const url = `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(target)}`;
    return `[${label ?? target}](${url})`;
  });
  return Bun.markdown.html(looseLists(linked));
}
