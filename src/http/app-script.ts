import { join } from "node:path";

// The page script lives in public/app/, one file per part of the page, and is served as one classic
// script at /app.js: the parts joined in this order. The browser runs one script, so top-level names
// are shared across parts exactly as they were in the single file. No build step: the parts are read
// and joined on every request, like the page itself.
export const APP_PARTS = [
  "core",
  "data",
  "fold",
  "render",
  "garden",
  "today",
  "night",
  "forecast",
  "practice",
  "spellbook",
  "talk",
  "land",
  "servers",
  "screens",
  "inner",
  "menu",
  "kin-log",
  "sheet",
  "live",
  "chat",
  "attachments",
  "send",
  "input",
  "settings",
  "usage",
  "resize",
] as const;

/** The whole page script, read fresh from `publicDir`/app. */
export async function appScript(publicDir: string): Promise<string> {
  return (await Promise.all(APP_PARTS.map((p) => Bun.file(join(publicDir, "app", `${p}.js`)).text()))).join("");
}
