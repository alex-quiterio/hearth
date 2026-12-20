import { today as todayIs } from "../shared/dates";

// A job Hearth runs once a day after a local time, tried once a day whatever happens (a failure waits for
// tomorrow, so a broken job never spends every minute). `done` says the day's result is already there.

/** Due: past `at` ("HH:MM", local), not tried today, and not already done. */
export function dailyDue(now: Date, at: string, triedOn: string | null, done: boolean): boolean {
  const [h, m] = at.split(":").map(Number);
  return !done && triedOn !== now.toLocaleDateString("sv-SE") && now.getHours() * 60 + now.getMinutes() >= h! * 60 + (m ?? 0);
}

export function startDaily(o: { name: string; at: string; done: () => Promise<boolean>; run: () => Promise<string>; everyMs?: number }) {
  let triedOn: string | null = null;
  async function tick(now = new Date()) {
    if (!dailyDue(now, o.at, triedOn, await o.done())) return;
    triedOn = todayIs();
    console.log(`${o.name}: ${await o.run()}`);
  }
  const timer = setInterval(() => tick().catch((e) => console.warn(`${o.name} failed`, e)), o.everyMs ?? 60_000);
  return { tick, stop: () => clearInterval(timer) };
}
