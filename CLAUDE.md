# hearth

Local dashboard over the Obsidian vault `pandora` (kin and inner work) with a Claude Agent SDK chat pane. See README.md.

- Bun only: `bun start`, `bun run check`. No framework, no build step; the frontend is plain `public/*.{html,js,css}`.
- Domain-driven layout: one folder per bounded context (`kin`, `conversations`, `tending`, `garden`, `inner`, `hearth`, `forecast`, `talk`, `chat`, `skills`, `attachments`, `access`). README "Code layout" has the map.
- Domain files are pure: they take text or rows and return values, with no IO, no `process.env` and no HTML. IO lives in `*-repository.ts` files behind the `Vault` port (`src/vault/vault.ts`) and in `talk/beeper-index.ts`. Env is read only in `src/config.ts`.
- The vault is read only, with two writes, both through `WritableVault`: marking someone tended or recording that someone held Alex (`app/tend.ts`, `app/holders.ts`, into the Tending log only), and the chat's Hearth tools changing the `pinned`, `watch`, `now`, `promises` and `panels` keys of Hearth.md (`app/hearth-commands.ts` and `hearth/hearth-edit.ts`, which add one line under `## Changes` and refuse any edit that would touch anything else in the note).
- `src/app/dashboard.ts` assembles the read model and `app/views.ts` renders markdown at that edge. The JSON shape is the contract the page script reads (`public/app/*.js`, joined in the order of `src/http/app-script.ts` and served as `/app.js`), so keep it stable. `src/http/routes.ts` stays thin, and `src/server.ts` is the composition root.
- The dashboard's config is the vault note `4 - Archive/kin/Hearth.md`, not a file in this repo. Skills in `~/code/alex-quiterio/buchecha` edit it.
- Never store vault content in this repo, tests and fixtures included: invent the people and the words. The pre-commit leak guard (`scripts/leak-guard.ts`, on via `git config core.hooksPath .githooks`) blocks Kin map names and text copied from the vault. The server binds to 127.0.0.1 only.
- Beeper tools that change anything must go through the Allow/Deny card. The one exception: with Auto-allow all the way on (not "Beeper asks"), sending a message goes straight through.
