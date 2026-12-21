import type { IsoDate } from "../shared/dates";

// The crossing, as homestead:the-crossing writes it: one block per month in the Crossing ledger,
// five threads scored 0 to 5, the thread that holds the rest back, and the one step agreed for the
// next 30 days. Pure: text in, values out.

export const THREADS = ["Hands", "Place", "Runway", "People", "Readiness"] as const;
export type ThreadName = (typeof THREADS)[number];

export type Thread = { name: ThreadName; score: number | null; note: string };

export type Crossing = {
  /** The block's month, as the ledger heads it: "2026-12". */
  month: string;
  threads: Thread[];
  bottleneck: string | null;
  /** The agreed step, as the ledger words it, without its "Step (agreed …):" label. */
  step: string | null;
  agreed: IsoDate | null;
  /** The day the step is checked: yes or no. */
  check: IsoDate | null;
  /** The monthly page's name, from the block's Detail link. */
  detail: string | null;
};

const field = (block: string, label: RegExp) => block.split("\n").find((l) => label.test(l))?.replace(label, "").trim() || null;

/** One thread's score from the ledger's score line ("Hands 0 →", "Readiness not scored (diary not read)"). */
function thread(line: string, name: ThreadName): Thread {
  const part = line.split("·").map((p) => p.trim()).find((p) => p.toLowerCase().startsWith(name.toLowerCase()));
  if (!part) return { name, score: null, note: "" };
  const rest = part.slice(name.length).trim();
  const n = rest.match(/^(\d)/);
  return { name, score: n ? Number(n[1]) : null, note: n ? rest.slice(1).trim() : rest };
}

/** Every crossing in the ledger, oldest first. */
export function crossings(ledger: string): Crossing[] {
  const blocks = ledger.split(/^### /m).slice(1);
  const out: Crossing[] = [];
  for (const raw of blocks) {
    const [head = "", ...rest] = raw.split("\n");
    const month = head.trim();
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const block = rest.join("\n").split(/^## /m)[0]!;
    const scoreLine = block.split("\n").find((l) => THREADS.some((t) => l.trim().startsWith(t))) ?? "";
    const stepLine = block.split("\n").find((l) => /^Step\b/.test(l)) ?? "";
    const agreed = stepLine.match(/agreed (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
    const check = stepLine.match(/Check (\d{4}-\d{2}-\d{2})/i)?.[1] ?? null;
    out.push({
      month,
      threads: THREADS.map((t) => thread(scoreLine, t)),
      bottleneck: field(block, /^Bottleneck:/),
      step: stepLine ? stepLine.replace(/^Step[^:]*:\s*/, "").trim() || null : null,
      agreed,
      check,
      detail: block.match(/^Detail:\s*\[\[([^\]|]+)/m)?.[1] ?? null,
    });
  }
  return out;
}

/** The newest crossing in the ledger, or null when there is none yet. */
export const latestCrossing = (ledger: string | null | undefined): Crossing | null => (ledger ? crossings(ledger).at(-1) ?? null : null);
