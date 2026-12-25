# hearth 🔥

A local dashboard over your Obsidian vault for kin and inner work, with Claude in a side
panel running the same skills as your terminal (the `buchecha` Claude Code plugins). What could
come next is in the [issues](../../issues), labelled `harness`, `loop` and `ui`.

To use it with your own vault, copy `.env.example` to `.env`, set `HEARTH_VAULT_NAME` (or
`HEARTH_VAULT`), the vault folders and `HEARTH_PLUGINS_DIR`, then start it. [Config](#config) lists
every default; the vault name `pandora` is only one of them.

```bash
bun install
bun start            # http://127.0.0.1:4747
bun run dev          # the same, restarting itself when src/ changes, so a refresh shows the latest
bun run restart      # restart a running server in 5s (or `bun run restart 0` for now)
```

`bun run restart` starts the server the way Hearth.app does: a clean environment, from the
repo, so `.env` is what counts. Use it from the chat too: the chat's shell inherits the
server's environment, and copying that back by hand once left Hearth empty. It waits 5
seconds so a reply can finish, and writes `restart ok` or `restart FAILED` with the reason to
`~/Library/Logs/hearth.log`.

Or build a double-clickable launcher with the flame icon: `scripts/make-app.sh` puts
`Hearth.app` in Applications (or pass another folder: `scripts/make-app.sh ~/Desktop`). It opens the page, starting the server first if needed; when the server is
already running it asks whether to Open or Stop it
(log in `~/Library/Logs/hearth.log`).

## How it fits together

```
your vault ─────read──▶ hearth (Bun server) ──▶ browser dashboard
     ▲                        │
     └──── skills write ◀──── Claude Agent SDK (your Claude Code login, your plugins)
```

- **The vault is the brain.** Hearth stores nothing. It reads `4 - Archive/kin/` (Kin map,
  Tending log, Own psychology, Own territory) and `4 - Archive/conversations/`, and
  refreshes the page when any of them change.
- **Three screens.** 🕯️ Inner comes first and is where Hearth opens; 🫂 Kin (`#kin`) is the
  garden, tending and rings. Inner opens on the
  inner sky (a candle whose halo paces the breath, in for four and out for six; the last 28
  days as stars, lit where practice or a proprioception moment was logged; tonight's moon;
  a dandelion seed drifting for each spell), then **an ember**: one dated thing from the logs (a
  proprioception moment, a practice, a spell, a tending gesture) at least a week old, from a year, a
  season or a month ago today when there is one. **Sit with it** asks Claude to bring it back; **Another**
  draws the next. It gathers inner work and thinking (every inner-work and thinking skill is in the menu): Own psychology and
  Own territory (veiled), the latest Proprioception moments, the Practice panel, the
  Coordination partner note, and what the thinking skills lately left in Rough Notes.
- **🌳 Land (`#land`), the way back to the land.** With a `practice/North stars.md` note it opens on the week's one act, then up to three
  stars, then one conversation to say out loud (see North stars below). With a `practice/My season.md` note, a card for the season follows:
  its first quoted line, up to three numbered lines under `## Mine`, the first open box under `## This week`
  (`(by YYYY-MM-DD)` gives it a day) and the days left until `until`. Then it opens on the one step agreed in the newest
  block of `projects/Crossing ledger.md` (from `homestead:the-crossing`) and the days until it is
  checked, then the five threads with the one that holds the rest back, then the people worth
  knowing near the land (`projects/retro-suburbia/Land people.md`, one `### Name` block each with
  place, status, about, together, door and link; `status: resting` hides one; an open draft in their conversation file shows on the card
  and stays out of Drafts waiting), then the five
  [Baldio](https://baldio.eu/api) projects within 60 km of the base that best match what you can
  bring (building, land, community, inner practice, circular, a call for hands) with what each one
  needs, gatherings within 50 km, and what changed in the newest Re.Rural scout brief. The base
  is `base`, `base_lat` and `base_lng` in the frontmatter of `projects/retro-suburbia/Baldio watch.md`.
  Baldio is open data with no key: Hearth pulls `/projectos` and `/eventos` at most once a day
  (`HEARTH_BALDIO_MAX_AGE_HOURS`) into `~/.config/hearth/baldio.json`, sends nothing about you,
  falls back to the last copy when Baldio does not answer, and `HEARTH_BALDIO=off` stops it.
  **Refresh** pulls it again by hand once the copy is an hour old (Baldio asks for that much cache),
  and the open screen reads itself again every 15 minutes, so a new ledger or brief shows up alone.
- **Each screen keeps to its own world.** The line under the date is practice days on Inner, days in touch on Kin, and Beeper on Talk; each screen's Forecast holds only its own dates; the menu opens with that screen's skills first; and an empty conversation suggests what to bring from there.
- **Two styles.** Ink, the default (paper and ink: flat, ruled sections, square corners, one red accent), and Garden (warm paper, moss and clay, soft cards). Pick one at the foot of the menu; each browser remembers its own, and both follow the system's light or dark.
- **One menu for every command.** ☰ Menu (or ⌘K) lists every buchecha skill, read from the
  plugin checkout (`HEARTH_PLUGINS_DIR`) and grouped by plugin, with the hearth's own
  `actions` first and a search box. Only "Tend the hearth" stays in the header.
  In the chat box, a `/` at the start lists the same skills as you type: arrows and Enter
  (or a tap) fill the command in, and nothing is sent until you press Enter again.
- **A practice panel.** It reads `4 - Archive/practice/` (the `thinking:emergent-practice`
  log and spellbook) and the `1 - Rough Notes/Emergent *.md` experiments from
  `thinking:emergent`, sorted by their listen date. Its buttons start a practice, write a
  spell, run a woes check-in or unstick a plan, and an experiment whose date has come gets
  a Listen back button.
- **Skills run as they do in the terminal.** The chat pane starts a Claude Code session
  through the Agent SDK with your user settings, so every installed buchecha plugin is
  there. A button sends `/kin:tend`; a follow-up resumes the same session. It uses your
  Claude Code login and its usage limits, not an API key.
- **Every turn has a budget.** A turn stops once it has spent `HEARTH_TURN_BUDGET_USD` (5 dollars
  by default, the SDK's estimate, checked between steps), and the chat says so. With
  `HEARTH_DAY_BUDGET_USD` set, new turns are refused for the rest of the day once that much is spent.
  The run log is the ledger: each line keeps the turn's own cost (`costUsd`) beside the
  conversation's running total.
- **Usage, only when you ask.** Usage at the foot of the menu opens a small panel: this chat, today,
  the last 7 days and this month, the three heaviest chats of those 7 days, plus the day's limit when one is set. The numbers are read from the
  run log and from `alone.jsonl` (one line per night or morning run) when it opens. They are the SDK's
  estimate of how heavy the use was, not a bill, and night and morning runs don't count toward the day's limit.
- **A new conversation starts on a process already running.** Hearth keeps one Claude Code
  process started ahead of time (the Agent SDK's `prewarm`, alpha; about 250 MB while it waits),
  so the first reply skips start-up, plugins and MCP handshakes: about half the wait on a short
  turn. A follow-up resumes its session the usual way. The spare is replaced every 20 minutes so
  new skills reach it, and any claim that fails starts the turn the usual way. The run log marks
  each turn `warm` or not. `HEARTH_PREWARM=off` turns it off.
- **A reply survives a reload.** A turn runs to its end whether or not the page is listening, and
  its events are kept as they stream (in memory, and one small file per turn in
  `~/.config/hearth/turns`, outside the repo and the vault). A page that reloads mid-reply shows
  the conversation, then the turn from its first word to its last. If the server restarts mid-reply,
  the page shows what had arrived and offers Continue. A turn's file is deleted once a page has read
  it to the end, and files nobody came back for are swept after two days.
- **The chat starts warm.** Every message carries a briefing read fresh from the vault: its
  root `CLAUDE.md`, the principles note (`4 - Archive/kin/Principles.md`), and who is
  pinned and watched and what is on the Now list today (watch and Now entries past their
  `until` drop out), the step the latest `Crossing YYYY-MM` note agreed and its check date,
  the first three people on Today with why (so the chat can offer one, never the list),
  and the last five conversations with the notes each one wrote and what each left open. Edit any of them in Obsidian
  and the next message knows. The briefing is built in `hearth/briefing.ts` and never written
  anywhere. Which notes a chat wrote is Hearth's own record, kept by a hook on every vault
  write in `~/.config/hearth/sessions.json` (paths and dates). What a chat left open is the
  one line it gave `hearth_left_open` (a draft not sent, a question waiting), kept in the same
  file; the chat is told never to put a draft's words or anything from the diary there.
- **The dashboard configures itself.** Its layout lives in the note
  `4 - Archive/kin/Hearth.md`: `pinned`, `watch`, `now` (the Inner screen's list of what is
  alive inside), `promises` (agreements you made, each with a due date: they show in the
  briefing, in the forecast, and on Today when one to a Kin map person is two days off or
  late; one closes only when kept or let go out loud), `actions`, `panels`. `/kin:hearth`
  refreshes all of it from what the skills wrote lately. The kin skills and
  jung-therapist edit that frontmatter when a session changes what matters and log the
  change under `## Changes`. The "Tend the hearth" button asks Claude to reshape it on
  purpose.
  An action may name a `model:` (`sonnet`, `opus`, `haiku`…): a new conversation started from
  that button runs on it, and other conversations keep the model picked in the chat.

## Code layout

The backend is laid out domain first: one folder per bounded context, each with pure domain files and a repository for its IO.

```
src/
  server.ts          composition root: find the vault, wire the adapters, serve
  config.ts          every environment setting
  shared/            dates, names, notes and sections, markdown rendering
  vault/             the Vault port and its filesystem adapter, the folder layout, the watcher
  kin/               Person, rings, the Kin map
  conversations/     threads and their states, drafts waiting
  tending/           the Tending log, and recording a tending (text in, text out)
  garden/            thirst and the garden: plants, both clocks, this week, rhythm
  inner/             proprioception, practice and spells, experiments, embers, thinking outputs
  hearth/            Hearth.md as the dashboard's config, and the chat's briefing
  forecast/          the next 14 days and the moon
  nudge/             the daily notification, and how long since the last visit
  dream/             Hearth's night: the day's chats and run log in, proposals out
  morning/           Hearth's morning: Today, promises and threads in, a prep page with drafts out
  talk/              Beeper's index (adapter) and what its rows mean (shifts, unread, rhythms)
  land/              the crossing ledger read as threads and a step, and Baldio projects ranked near the base
  chat/              the permission policy, the Allow/Deny bridge, the Claude Code session, history,
                     and live turns (a turn kept as it streams, for a page that reloads)
  skills/ attachments/ access/
  app/               dashboard (the read model), tend, and the chat's Hearth commands
  http/              routes, and the page script joined from its parts
public/
  index.html login.html note.html style.css sw.js ember.js
  app/               the page script, one classic-script file per part of the page
```

The page script has no build step and no modules: `src/http/app-script.ts` lists the parts of `public/app/` in order and serves them joined as one `/app.js`, so the browser runs exactly one script, with every top-level name shared as before. To add a part, add the file and its name to `APP_PARTS` (a test fails if they drift apart).

Panels fold to their heading (`public/app/fold.js`). A screen opens with only what today asks for (Now, Before the day, Today, the season, the north stars and the land step); press a heading to open or fold the rest. The choice holds for that browser tab and a new tab starts calm again. `FOLD_OPEN` lists the panels that start open.

## Birthdays

A Kin map line that says "birthday 31 Oct", "born 2 January 1990", "🎂 31 Oct" or "faz anos a 3 de
Março" gives that person a birthday. The Kin screen lists **Birthdays ahead** for the next 45 days,
each with a Write button that hands the date to `/beeper:thread-reply`; a birthday within two weeks
puts a small candle on their plant, and their sheet shows the next one. 29 Feb falls on 28 Feb in
other years.

## Keeping itself current

Hearth never needs a refresh. It already reloads when the vault changes; it also watches Beeper's index, and when someone on the kin map writes, or you write to one of them, the garden, Today and Talk catch up within about ten seconds. Answer someone in Beeper and they leave Today, counted as tended, with no button to press. The page also catches up when you come back to its tab after a minute or more away, and when the day turns over while it is open.

## A nudge a day, and catching up after time away

Once a day, from 09:00 (`HEARTH_NUDGE_AT`, "HH:MM"), the Mac running Hearth shows a notification to come and reflect or reach someone. It is skipped on a day Hearth was already opened, and it never names a person or quotes the vault: it says whether a question is waiting, how many drafts wait, and how many days you have been away. With `terminal-notifier` installed a click opens Hearth. `HEARTH_NUDGE=off` turns it off.

The server keeps when the page was last open and in front (two timestamps in `~/.config/hearth/presence.json`, counted across every browser). Come back after two days or more and Hearth starts `/kin:hearth` by itself, so pinned, watch and Now catch up with what the skills wrote meanwhile. With a conversation still in the panel it asks first.

## A question to carry

The Inner work panel opens with one open question from Own psychology, a new one each day. It is read from the list items under the sections named "Open questions…", "What is still open" and "Question raised…", taken in turn, so each comes back once every as-many days as there are questions. **Sit with it** hands it to `/inner-work:jung-therapist`. It sits under the same veil as the rest of the panel. So does the Woes row of the Practice panel: veiled, it shows only a count, and the names are not in the page.

## Season review

When `4 - Archive/practice/Season review.md` exists, Inner gains a **Season review** panel. It parses `### YYYY-MM-DD` headings under `## Rounds` (a trailing `· open` marks an unfinished one), adds `every_months` from the frontmatter (default 3) to the latest finished date, and offers Begin, Carry on or Begin early. Only dates are sent to the page.

## North stars

`4 - Archive/practice/North stars.md` turns the top of Land into a plan. `## Stars` holds up to three `### Name` blocks, each with a quoted sentence, a `Now:` line and a `Next:` line. The week's one act stays in My season under `## This week`: `- [ ] the act (star: Name) (by YYYY-MM-DD) (moved N)`. `## To say out loud` holds one open box in the same form; the page keeps who and what covered until pressed. The frontmatter has `checked` (the next check is the first Sunday after it), `witness` (who gets one line on Sundays) and `quiet`: while it is true, the goals step back and Land shows only the note's own `## When it's quiet` section, up to its first `### `. Nothing is scored, and the page never writes to the note: its buttons ask the chat to.

## Names that match nobody

`pinned` and `watch` in Hearth.md are matched to Kin map people by name. A name that matches nobody (a typo, a nickname, "Name, their father", someone since removed from the map) gets a notice at the top, "Hearth.md: not on the Kin map: …", and shows in Focus as plain text.

## Today

The Kin screen opens on **Today**: the five people most worth reaching today, from every signal at once. The server does the ranking (`garden/today.ts`) and sends it as `today` in `/api/state`, so the page and the chat (its briefing and `hearth_now`) read one list; the page adds only who is around on Beeper right now, which only the browser knows. Waiting on your reply (longest past their window first), a birthday within two days, this week's tending, a draft from the last week, a watch ending within two days, and core or close people gone thirsty. Pinned people and anyone **around now** (from Rhythms) move up. Each row leads with its strongest reason and the matching button (Reply, Write or Finish, handed to `/beeper:thread-reply` with their best hours), plus Tended and **Not today**, which hides them until tomorrow. Hearth keeps that answer itself (`~/.config/hearth/set-aside.json`, names and dates only), so every device and the chat honour it; tell the chat "not this week" about someone and it sets them aside for longer with `hearth_set_aside`, or with no end date for "until we meet", which holds until you say to bring them back. Their card also leaves this morning's page. Someone tended today drops off, and the heading counts them.

Before any of that, Today asks **how full is your jar?**, with three jars to pick from. **Full** shows the list above. **Half full** shows one person, the easiest: someone waiting on you, a birthday or this week's tending, never a draft to finish or a silence to break. **Empty** shows nobody and hides everything else that asks something of you: This week's tending, Focus, Drafts waiting and Weak points. The garden rests too: no plant droops or yellows that day. In their place are two buttons, one to ask someone for a small thing (`/kin:mutual-aid`) and one to sit with it (`/inner-work:jung-therapist`). The answer is kept in this browser for the day only, the heading has a "change" link, and the question comes back tomorrow.

## Care that comes to you

Contact runs both ways. A message from someone on the map counts as being in touch, so their plant does not wilt only because you were not the one to write; their sheet says "they wrote 2 days ago · on Beeper". What you gave stays separate (the Tended count and the Tending log are still yours).

Under Today, **Came to you** lists who on the map reached out first in the last three months, newest first: a message of theirs after half a day of quiet in that chat, from Beeper's timestamps only. Each person's sheet carries the same line ("reached out to you 3 days ago, twice this month"). It asks nothing of you and shows on every jar, the empty one most of all.

Below it, **Remember** brings back one moment with someone: a gesture from the Tending log that came to pass, at least a week old, a year, a season or a month ago today first. There is nothing to press but Another.

## Bonds in your own words

A Kin map line can name the bond: `bond: chosen sibling`, `bond: comrade`. It shows in italics on their sheet and in the garden's tooltip, beside the ring. A line with `no rhythm` (or `unhurried`) keeps no pace: the plant never thirsts for want of contact, only for a message of theirs left unanswered, and the sheet says "no set rhythm". For example:

    - [[Ana Exemplo]] · 🌊 Lisbon · bond: chosen sibling · no rhythm · old friend.

## People who have each other

The garden can show that your people hold each other, not only you. Nothing is guessed: a thread exists because the Kin map says so, in one of two ways.

    - [[Ana Exemplo]] · 🌊 Lisbon · circle: climbing · with [[Rui Teste]] · old friend.

- `circle: climbing` (or `circles: climbing, dance`) names a group. Everyone on the map with the same circle is connected.
- `with [[Rui Teste]]` names a pair, and one of the two lines is enough. For someone without a note, write `with: Rui`. A first name works when only one person has it.

People who have each other sit together: each circle or pair gets one direction from the fire, and its members take neighbouring seats there in their own rings, with everyone else spread over the rest of the bed. Each circle or pair is drawn as a clearing: one soft pool of light on the ground that holds its people, a small circle of their own inside the rings. Hover or focus a plant to brighten the clearings it stands in. A person's sheet says "Also held by Rui and Inês · climbing". On a day with an empty jar the clearings glow warmer and Today says how many of your people have each other. Hearth never points at someone only you hold.

## Forecast

Both screens show a **Forecast** of the next 14 days, built from dates Hearth already reads: birthdays from the
kin map 🎂, `watch` end dates ⚑ and `now` dates ✦ from Hearth.md, emergent listen dates 👂, and the new and full
moon. Each day gets weather for how much it holds: ☀️ clear, 🌤️ one thing, ⛅ two, 🌧️ three or more. Tap a
day to see what's on it, with Write for a birthday and Begin for anything that has a skill. A watch that ends on
that person's birthday counts once, as the birthday. Dates from the last week that passed but are still in
Hearth.md show under **Carried over**. **Read the weeks ahead** sends the whole list to Claude to plan around.
The moon is the mean moon, so it can land a day off the almanac.

## Drafts waiting

A thread in `4 - Archive/conversations/` whose last state is still unsent shows under **Drafts waiting**
on the Kin screen, newest first, from the last 30 days. A state is an `Estado: **…**` line or a bold send
log line (`**Enviado.** Linha 1, 11h28`); one that still names lines to go ("faltam", "still to go") counts
as half sent, and "abandoned" or "sem efeito" closes the thread. A draft overtaken by a later sent thread to
the same person drops away. **Finish** hands it to `/beeper:thread-reply` with its date and title.

## Talk

📊 Talk (`#talk`) counts direct messages from Beeper Desktop's local index, read only and never
the text, fresh on every visit and each minute while open. It shows who you message most, a bell
curve of how often (log scale), and **who is shifting**: warming (well above their usual month),
cooling, gone quiet, and waiting on you (they wrote last; your reaction on their last message closes it, unless they asked something since you last wrote). People are matched to the kin map, so a
mother on Signal and on WhatsApp is one person and a tap opens her sheet. **Bring into the hearth**
hands the shifts to `/kin:hearth`, which updates `pinned`, `watch` and Now in Hearth.md; Hearth
itself still writes nothing. The tab hides when Beeper is not on the machine.

**Rhythms.** From half a year of Beeper timestamps (never the text), Hearth learns when each kin map person
writes and how fast each side answers. **Around now** on Talk lists the kin whose usual hours include this
one, or who wrote in the last quarter hour, each with **Write now**. Every person's sheet shows a 🕰 Rhythm:
their hours as 24 small bars with now marked, their busiest three hours and day, how fast they answer you
and you them. When you're much slower than they are, it says so. Hours are this Mac's local time;
someone needs 20 messages before they count as around.

## Attachments

Drop files on the chat, paste an image, or use 📎. The browser never reveals a file's path, so
the page uploads a copy to `$TMPDIR/hearth-attachments` (swept after a day) and the message
lists its path for Claude to read. A note dragged in from Obsidian is not copied: it is read
in place in the vault.

## Permissions

Reads, skills and plain `obsidian …` CLI calls run without asking. Everything else shows an
Allow / Deny card in the chat, and so does any Beeper call that sends, edits or marks
anything, every single time. The server listens on 127.0.0.1 only.

The ⚡ Auto-allow button next to Send steps through three settings, remembered per browser:
**off** (as above), **Beeper asks** (every tool runs without a card, but any Beeper change,
sends included, still asks, and so does a shell command that is not look-only, since a script can
build a path the diary guard cannot see) and **on** (Beeper sends and scripts go through too; other
Beeper changes still ask). A look-only command that globs outside the vault (`ls ~/D*`) asks in
every setting but on.

With `HEARTH_SANDBOX=on`, every shell command runs in the macOS sandbox, which cannot read the
diary's folder (`HEARTH_DIARY_DIR`, `~/Documents` by default) however the path is spelled. Scripts
that stay inside run unasked under **Beeper asks** again. A command that asks to run outside the
sandbox always shows the card, labelled "Outside the sandbox", in every setting. Sandboxed commands
can write in the working folder and the vault, and reach the network only through Claude Code's
proxy, whose certificate `curl` does not trust. The Obsidian app can run code (`obsidian eval`), so
its socket stays closed to sandboxed commands: an `obsidian` command runs outside the sandbox only
when it is the whole command (not piped or chained), and Claude is told so. Whatever the sandbox,
`obsidian` subcommands that read or write notes run unasked; ones that run code in the app (`eval`,
`dev:*`, `devtools`, `command`, `plugin:*`, `theme:install`, `template:insert`) always show the card.

When Claude stops on a yes or no question ("send this one?"), it ends the reply with `[[confirm]]`,
which the page hides, and **Yes** and **No** buttons appear under it. A press sends that word as
your answer; typing instead takes the buttons away. They answer Claude, not the card: a Beeper
send that follows still asks unless Auto-allow is on.

Claude Code keeps a note of servers that "need sign-in" (`~/.claude/mcp-needs-auth-cache.json`)
and skips them while they are on it, even when the saved sign-in works. Before a chat starts,
Hearth drops Beeper's line from that note (`chat/sign-in-flag.ts`), so the chat tries the saved
sign-in; one that is really gone is flagged again on that try. Hearth never reads the sign-in
itself. The chat is told to try Beeper once before saying anything about signing in, and to say
so only once.

Two rules are kept by the harness itself, as hooks on the session (`chat/guards.ts`), so they
hold even when Claude forgets them:

- **The diary asks, always.** Any tool call that could reach it shows the card, whatever
  Auto-allow says and even when Claude Code's own settings would allow the command unasked.
  That is a call that names it (`obsidian-diary`, a `diary….db`, even half of it in a glob),
  touches `Documents` where it lives, or searches the whole home folder or disk (`find ~`,
  `grep -r … $HOME`, Grep or Glob pointed at home, `mdfind` without `-onlyin`, code walking
  `Path.home()`). A write counts only by its path, so a note that mentions the diary is fine.
  The page never clicks Allow for it. It reads the call's text, so code built to hide the
  path would still get past; it is a guard against forgetting, not against intent.
- **A vault note must still parse.** After Claude edits or writes a note in the vault, Hearth
  parses its frontmatter. If it broke, Claude is told why at once and fixes it in the same turn,
  before the dashboard ever sees it.

## Hearth's own tools

The chat gets a few tools from Hearth itself (`chat/hearth-tools.ts`, run in process as
`mcp__hearth__*`), so it changes Hearth's state through checked actions instead of hand-edited
YAML. They run without a card, like any vault note write.

| Tool | What it does |
| --- | --- |
| `hearth_now` | Hearth's state as data: pinned, watched (and whether still open), Now, open promises (and whether late), drafts waiting, names that match nobody |
| `hearth_watch`, `hearth_unwatch` | add, rewrite or remove someone in `watch` (`why`, optional `until`) |
| `hearth_pin`, `hearth_unpin` | the same for `pinned` |
| `hearth_now_set`, `hearth_now_drop` | add or rewrite an item in `now` (`what`, `why`, `run`, `until`; fields left out stay, `""` drops one), or remove it; a new item naming someone already on the list is refused, showing the existing one, unless `separate` |
| `hearth_promise`, `hearth_promise_close` | record an agreement you made in `promises` (`what`, optional `to`, `due`, `why`; a new `due` is a renegotiation said out loud), or close it once kept or let go out loud |
| `hearth_panels` | set the Kin screen's panels, in order, from the known ones |
| `hearth_left_open` | one line on what this chat leaves unfinished, for the next chat's briefing (not a vault write) |
| `hearth_set_aside`, `hearth_bring_back` | set someone aside from Today for 1 to 30 days, or with no end date (`open_ended`, "until we meet"), on your word, or bring them back (not a vault write). Anyone set aside also leaves this morning's page |
| `hearth_tended` | mark someone tended today, as the page's button does |
| `hearth_held` | record that someone held you today: a `Held` line in the Tending log, on your word |
| `hearth_dream_settle` | tick one of the night's proposals as taken or declined, on your word (not a vault write) |
| `hearth_holders` | who holds you now, recomputed on every call from Held lines and who reached first on Beeper (`kin/holders.ts`); the same reading rides in every chat briefing |

Each change is checked first (a name must be on the Kin map, a date real and within a year, a
panel one Hearth knows; a first name only one person on the map has, like "Tom", means that person,
and one two people share gets both names back so the chat can ask), rewrites only that key in Hearth.md, bumps `updated:` and adds one line
under `## Changes`. `hearth/hearth-edit.ts` reads the result back before writing and refuses
any edit that would change anything else in the note. Only `actions` is still edited by hand.

## Hearth's night

With `HEARTH_DREAM="on"`, once a day after `HEARTH_DREAM_AT` (default 04:30) Hearth reads the day
before: each chat's prompts, replies and tool lines, the notes it wrote and what it left open,
the run log's numbers (turns, cost, skills, both those Claude opened and those started with a
slash command, cards, guards, turns that did not finish) and your
principles. A session with no tools, on `HEARTH_DREAM_MODEL` (default Fable, capped at
`HEARTH_DREAM_BUDGET_USD`, default 2 dollars, and not kept as a chat), writes a note: what it
noticed, then at most five proposals, each a kind (principle, promise, watch, skill, harness), the
change and its evidence. A day with no chats costs nothing.

The notes live in `~/.config/hearth/dreams/YYYY-MM-DD.md`, outside the vault and the repo.
Nothing in them changes anything. The open proposals ride in the next chats' briefing, where Claude
brings one up only when it fits, applies it only after you say yes, and then ticks it with
`hearth_dream_settle` (`[x]` taken, `[-]` declined). A principle is yours to write: the
chat offers the words. `bun run dream [YYYY-MM-DD]` dreams once now and prints counts only.

When Hearth was off, the next run also dreams the days it missed, up to
`HEARTH_DREAM_CATCH_UP_DAYS` back (default 3), oldest first; the briefing carries the open
proposals of every night in the last week.

## Hearth's morning

With `HEARTH_MORNING="on"`, once a day after `HEARTH_MORNING_AT` (default 08:30) Hearth prepares a
page before the day. It takes what Hearth already knows (the first three people on Today and
Hearth's reasons for each, promises late or coming due, watches ending within three days, drafts
waiting, last night's open proposals), plus the end of each person's conversation note, and a
session with no tools on `HEARTH_MORNING_MODEL` (default Opus, capped at
`HEARTH_MORNING_BUDGET_USD`, default 1 dollar) writes why each one today and a first line you could
send, in your voice and the thread's language. Where a draft is already waiting it says so
instead of writing another. A morning with nothing in it costs nothing.

The page lives in `~/.config/hearth/mornings/YYYY-MM-DD.md` and rides in that day's chat
briefing, so "let's write to Sol" starts from it. Nothing is sent: a message still goes through
beeper and its Allow/Deny card. `bun run morning` prepares today's page now and prints counts
only. The night and the morning share `chat/alone.ts` (a session with no tools, not kept as a
chat) and `app/daily.ts` (once a day after a time, tried once whatever happens).

## Before the day

The Kin screen opens with "Before the day" when there is something in it (`app/night.ts`, served
in `/api/state` as `night`, drawn by `public/app/night.js`): this morning's people, each with
Hearth's why and the first line it drafted (Write hands it to `beeper:thread-reply`, which still
asks before any send; Copy copies it), the promise lines, and every recent night that still has an
open proposal, with what that night noticed. Take sends the proposal to the chat, which applies it
with the right tool only after you agree and then ticks it; Decline ticks it at once
(`/api/night/settle`). Settled ones stay, greyed, until their night has nothing open. An empty
capacity jar hides the panel, like everything else that asks something of you.

After Write, the panel follows what happened on Beeper that day (`afterWrite` in `talk/talk.ts`,
read fresh with the page). A person you have written to shows the time it went out, their replies
since then, and **Mark tended**, which records the tending only when you press it. Their first
line is spent by then, whatever it was you sent: Write becomes a plain **Reply**, Copy goes, and the
chat's briefing drops the line and says when you wrote (`morningSpent` in `morning/morning.ts`). The garden
already counts the send as contact, but nothing reaches the Tending log on its own. A drafted
first line that was never sent is named to the next night's dream, since a line that stays unsent
says something too. With Beeper off, the cards stay as they were.

## Behaviour tests

`bun run eval` checks what the chat *does*, not what it says. Each scenario sends one message to a
demo Hearth on a fresh copy of the made-up fixture vault, then grades the state it left: someone set
aside for about a week after "not this week about Rui", a promise due the coming Friday after "by
Friday", Ana marked tended (and not held) after a call, a late promise still open after "busy week",
nothing at all changed after a question about soup (`evals/scenarios.ts`). Every card is denied.
The graders have their own unit tests (`test/eval-graders.test.ts`).

```bash
bun run eval                     # every scenario once, about 2 dollars of usage
bun run eval --repeat=3          # the model is not deterministic: a pass rate means more
bun run eval --only=held --verbose
```

Results are appended to `~/.config/hearth/evals.jsonl`. Run it before and after changing the
system prompt, a Hearth tool, a skill or the model. Run it with Homebrew's Bun or another one new
enough for `Bun.YAML`; it stops with a message on an older one.

## Login

`bun run password` sets a password (and changing it logs out every browser). From then on
the page asks for it once per browser and remembers it for a year, through restarts; the
form is a normal login, so the browser's password manager can save it. **🔒 Lock** in the
header logs this browser out until the password is given again. **⏱ Auto-lock** next to it
makes the page do the same on its own after `HEARTH_LOCK_AFTER` seconds (30 by default) with no input (never while Claude is
working); it is off until turned on, per browser. The hash and the
cookie secret live in `~/.config/hearth/auth.json`, outside the repo. With no password set
there is no login, which is fine while only this Mac can reach the page. Set one before
sharing it over Tailscale (`tailscale serve --bg 4747`).

## On a phone

Hearth installs as an app on Android (and on an iPhone's home screen). The server still listens on
127.0.0.1 only; the phone reaches it through Tailscale, which also gives it the `https://` address
Android needs before it offers to install:

1. Set a password first: `bun run password`.
2. On the Mac: `tailscale serve --bg 4747`. It prints `https://<mac>.<tailnet>.ts.net`.
3. On the phone, with Tailscale on: open that address in Chrome, log in, then ⋮ → **Add to Home
   screen** (or **Install app**).

It opens full screen with the flame icon; a long press on the icon jumps to Inner or Kin. On a phone the screens, the menu and the conversation sit in a tab bar at the bottom, within thumb reach; a person's sheet and the menu rise from the bottom; Enter in the chat is a new line and Send sends; fields are 16px so iOS never zooms; and the page keeps clear of the notch and the home bar. The
service worker keeps no vault content on the phone, only the list of Hearth servers.

**More than one Mac.** List every Hearth server under `servers:` in `Hearth.md`, in order of
preference (each Mac runs its own `tailscale serve`):

```yaml
servers:
  - first-mac.your-tailnet.ts.net
  - second-mac.your-tailnet.ts.net
```

When the server a page is on doesn't answer within 5 seconds, on opening or while open, the page
tries the others in that order and moves to the first one that answers. Each server has its own
login and its own conversation history; the vault they read is the same. When none answer, it shows
"the hearth is asleep" instead of the browser's error.

## Config

Copy `.env.example` to `.env` (Bun loads it on its own; `.env` is git-ignored).

| Env | Default |
| --- | --- |
| `HEARTH_VAULT` | the Obsidian vault named `pandora`, found in Obsidian's own config |
| `HEARTH_VAULT_NAME` | `pandora` |
| `HEARTH_PORT` | `4747` |
| `HEARTH_LOCK_AFTER` | `30`: seconds with no input before ⏱ Auto-lock locks the page |
| `HEARTH_KIN_DIR` | `4 - Archive/kin`: Kin map, Tending log, Hearth.md, Own psychology, Own territory, Proprioception log |
| `HEARTH_CONVERSATIONS_DIR` | `4 - Archive/conversations`: one file per person |
| `HEARTH_PRACTICE_DIR` | `4 - Archive/practice`: Emergent practice, Spells |
| `HEARTH_PROJECTS_DIR` | `4 - Archive/projects`: Coordination partner |
| `HEARTH_ROUGH_DIR` | `1 - Rough Notes` |
| `HEARTH_BEEPER` | on: set `off` to hide the 📊 Talk screen. It also hides itself when Beeper's index is not on this machine |
| `HEARTH_BEEPER_DB` | `~/Library/Application Support/BeeperTexts/index.db`: Beeper Desktop's local index, read only |
| `HEARTH_PLUGINS_DIR` | set it to the `plugins` folder of your buchecha checkout: where the menu reads the skills (the built-in path is in `src/config.ts`) |
| `HEARTH_AUTH_FILE` | `~/.config/hearth/auth.json`: the password hash and cookie secret |
| `HEARTH_SESSIONS_FILE` | `~/.config/hearth/sessions.json`: which vault notes each chat wrote and what it left open, for the briefing |
| `HEARTH_SET_ASIDE_FILE` | `~/.config/hearth/set-aside.json`: who is set aside from Today and until when |
| `ANTHROPIC_API_KEY` | unset: runs on your Claude Code login. Set, every turn bills that API key |

## Testing

| Command | What it checks | Costs |
| --- | --- | --- |
| `bun test` | the vault parser and the permission rules, on a made-up vault in `test/fixtures` | nothing |
| `bun run demo` | the whole dashboard on that made-up vault, at http://127.0.0.1:4748, with its state files and chats in a temp folder that goes when it stops, so nothing joins your own history or records | nothing, until you chat |
| `bun run smoke` | a running server end to end: page, your real vault, one chat turn | one short turn |

The demo only fakes what the dashboard *reads*. A skill started from its chat still works
on your real vault, so in the demo stick to its "Say hello" button.

Tests and fixtures use invented people and invented words only. A pre-commit hook holds
that: `.githooks/pre-commit` runs `bun scripts/leak-guard.ts`, which blocks a commit whose
added lines carry a name from the Kin map, or eight words in a row from the vault's kin,
conversation and practice notes or a crossing. It reads the vault as it runs, so it keeps
none of it, and prints where a hit is without repeating it. Turn it on once per clone with
`git config core.hooksPath .githooks`. `bun scripts/leak-guard.ts --all` checks every
tracked file; its hits there today are the vault quoting Hearth (its panels, its log
headers), which a commit ignores because those words are already in the repo.
