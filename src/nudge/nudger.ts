// Once a day, a notification on this Mac to come and reflect or do something. Skipped on a day Hearth was already opened.
import { awayDays, localDay, nudgeDue, nudgeText, type NudgeFacts } from "./nudge";
import type { PresenceStore } from "./presence-repository";

export type Notify = (title: string, body: string, url: string) => Promise<void> | void;

/** terminal-notifier when installed (a click opens Hearth), else a plain macOS notification. */
export const macNotify: Notify = async (title, body, url) => {
  if (process.platform !== "darwin") return;
  const tn = Bun.which("terminal-notifier");
  const cmd = tn
    ? [tn, "-title", title, "-message", body, "-open", url, "-group", "hearth"]
    : ["osascript", "-e", `display notification ${JSON.stringify(body)} with title ${JSON.stringify(title)}`];
  await Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore" }).exited;
};

export function startNudger(opts: {
  presence: PresenceStore;
  /** "HH:MM", local time. */
  at: string;
  url: string;
  facts: () => Promise<Omit<NudgeFacts, "away">>;
  notify?: Notify;
  everyMs?: number;
}) {
  const { presence, at, url, facts, notify = macNotify, everyMs = 60_000 } = opts;
  async function tick(now = Date.now()) {
    const p = await presence.read();
    if (!nudgeDue(p, now, at)) return false;
    // Marked first, so a failing notifier does not try again every minute.
    await presence.nudged(localDay(now));
    const { title, body } = nudgeText({ away: awayDays(p.lastVisit, now), ...(await facts()) });
    await notify(title, body, url);
    return true;
  }
  const timer = setInterval(() => tick().catch((e) => console.warn("nudge failed", e)), everyMs);
  return { tick, stop: () => clearInterval(timer) };
}
