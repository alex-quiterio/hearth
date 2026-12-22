import { recentDreams, settleDreamAt } from "../dream/dream-repository";
import { morningForChat, nightView } from "../app/night";
import { dreamLines } from "../dream/dream";
import { join } from "node:path";
import { config } from "../config";
import type { WritableVault } from "../vault/vault";
import { dashboard, findPerson, kinIdentities, todayPicks } from "../app/dashboard";
import { landScreen } from "../app/land";
import { putAside } from "../tending/set-aside-repository";
import { AWAY_DAYS, awayDays } from "../nudge/nudge";
import { tend } from "../app/tend";
import { chat, listModels, stop } from "../chat/session";
import { usagePanel } from "../app/usage";
import { answerPermission } from "../chat/permission-bridge";
import type { liveTurns, Followed } from "../chat/live-turns";
import { validRunId } from "../chat/turn-repository";
import { autoAllowOf } from "../chat/permission-policy";
import { sessions, transcript, forget } from "../chat/history";
import { saveAttachment, vaultFile, type Attachment } from "../attachments/attachments";
import { authed, login, logout, onThisMac } from "../access/auth";
import { menu } from "../skills/catalog";
import { readOutput } from "../inner/inner-repository";
import { loadBriefing } from "../hearth/briefing-repository";
import { todayLines } from "../garden/today";
import { holdersBriefing } from "../app/holders";
import { hearthTools } from "../chat/hearth-tools";
import { latelyFor } from "../chat/session-record-repository";
import { outputView } from "../app/views";
import { beeperOn, talk, shifts, unread, rhythms } from "../talk/talk-service";
import type { VaultChanged } from "../vault/watcher";
import { appScript } from "./app-script";

// The HTTP interface: thin adapters from requests to the application services. No domain logic here.

const PUBLIC = join(import.meta.dir, "../../public");

// The app version: the checkout's commit, read on every page load so a refresh shows the latest.
// A trailing + means uncommitted changes. The page is read fresh each time too; `bun run dev` restarts the server when src/ changes.
const version = () =>
  Bun.spawnSync(["git", "describe", "--always", "--abbrev=5", "--dirty=+"], { cwd: import.meta.dir }).stdout.toString().trim() || "?";
const page = async (name: string) =>
  new Response((await Bun.file(join(PUBLIC, name)).text()).replace("<!--SHA-->", version()), { headers: { "content-type": "text/html; charset=utf-8" } });
const asset = (name: string, init?: ResponseInit) => () => new Response(Bun.file(join(PUBLIC, name)), init);

// Everything except the login page and what it needs is behind the password.
// The app's manifest, icons and service worker are open too: Android fetches them without the cookie, and they hold nothing private.
const APP_FILES = ["manifest.webmanifest", "sw.js", "icon-192.png", "icon-512.png", "icon-maskable.png", "apple-touch-icon.png"];
const APP_HEADERS: Record<string, ResponseInit> = {
  "manifest.webmanifest": { headers: { "content-type": "application/manifest+json" } },
  "sw.js": { headers: { "cache-control": "no-cache" } },
};
// ember.js is the small game at the bottom of the login page; it holds nothing private.
const OPEN = new Set(["/login", "/style.css", "/ember.js", "/favicon.svg", "/favicon.ico", ...APP_FILES.map((f) => `/${f}`)]);

type Handler = (req: any) => Response | Promise<Response>;
function guard(h: Handler): Handler {
  return (req: Request) => {
    if (authed(req)) return h(req);
    if (new URL(req.url).pathname.startsWith("/api/")) return Response.json({ error: "log in first" }, { status: 401 });
    return Response.redirect("/login", 303);
  };
}
function guardAll<T extends Record<string, Handler | Record<string, Handler>>>(routes: T): T {
  const out: Record<string, unknown> = {};
  for (const [path, r] of Object.entries(routes)) {
    out[path] = OPEN.has(path) ? r
      : typeof r === "function" ? guard(r)
      : Object.fromEntries(Object.entries(r).map(([m, h]) => [m, guard(h)]));
  }
  return out as T;
}

const sse = (e: unknown) => `data: ${JSON.stringify(e)}\n\n`;
const sseHeaders = { "content-type": "text/event-stream", "cache-control": "no-cache" };
/** A Beeper read: 404 when Beeper is off here, 503 when its index could not be read. */
const beeper = async (read: () => object | Promise<object>) => {
  if (!beeperOn()) return Response.json({ error: "Beeper is off on this machine" }, { status: 404 });
  const r = await read();
  return Response.json(r, { status: "error" in r ? 503 : 200 });
};
const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);

export type RouteDeps = {
  vault: WritableVault;
  hasPassword: boolean;
  onVaultChange: (l: VaultChanged) => () => void;
  /** Someone on the kin map wrote on Beeper, or was written to. Optional: without it the page hears of the vault only. */
  onBeeperChange?: (l: (at: number) => void) => () => void;
  /** Stamps a visit and returns when the one before it was. */
  visit?: (now?: number) => Promise<number | null>;
  /** Chat turns in flight and just finished, which a reloaded page can follow again. */
  turns: ReturnType<typeof liveTurns>;
};

/** A turn's events as server-sent events. Closing the page stops the reading, never the turn. */
function followStream(events: AsyncGenerator<Followed>) {
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream({
      async pull(c) {
        const { value, done } = await events.next();
        if (done) c.close();
        else c.enqueue(enc.encode(sse(value)));
      },
      cancel() {
        void events.return(undefined);
      },
    }),
    { headers: sseHeaders },
  );
}

export function routes({ vault, hasPassword, onVaultChange, onBeeperChange, visit, turns }: RouteDeps) {
  return guardAll({
    "/login": {
      GET: (req) => (authed(req) ? Response.redirect("/", 303) : page("login.html")),
      POST: login,
    },
    "/logout": { POST: logout },

    "/": () => page("index.html"),
    "/app.js": async () => new Response(await appScript(PUBLIC), { headers: { "content-type": "text/javascript; charset=utf-8" } }),
    "/ember.js": asset("ember.js"),
    "/style.css": asset("style.css"),
    "/favicon.svg": asset("favicon.svg"),
    "/favicon.ico": asset("favicon.svg", { headers: { "content-type": "image/svg+xml" } }),
    ...Object.fromEntries(APP_FILES.map((f) => [`/${f}`, asset(f, APP_HEADERS[f])])),

    "/api/state": async (req) => {
      // The page says "seen" only when it is open and in front; a reload in a background tab is not a visit.
      const now = Date.now();
      const away = visit && new URL(req.url).searchParams.has("seen") ? awayDays(await visit(now), now) : 0;
      const [d, night] = await Promise.all([dashboard(vault), nightView(vault).catch(() => ({ morning: null, nights: [] }))]);
      return Response.json({ ...d, night, auth: hasPassword, lockAfter: config.server.lockAfter, local: onThisMac(req), beeper: beeperOn(), away, refresh: away >= AWAY_DAYS });
    },
    "/api/menu": async () => Response.json(await menu()),
    // One note from "Lately thought and made", read only, for the page that opens in its own window.
    "/note": () => page("note.html"),
    "/api/note": async (req) => {
      const o = await readOutput(vault, new URL(req.url).searchParams.get("name") ?? "");
      return o ? Response.json({ ...outputView(o), vaultName: config.vault.name }) : Response.json({ error: "not found" }, { status: 404 });
    },

    // The Land screen: the crossing's step and threads, Baldio near the base, the newest scout brief. ?fresh pulls Baldio again (at most hourly).
    "/api/land": async (req) => Response.json(await landScreen(vault, undefined, new URL(req.url).searchParams.has("fresh"))),

    "/api/talk": (req) => beeper(() => talk(Math.min(3650, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 90)))),
    // Who is warming, cooling, gone quiet or waiting on a reply, matched against the kin map.
    "/api/shifts": () => beeper(async () => shifts(await kinIdentities(vault))),
    // When each kin person writes and how fast each side answers, from timestamps only.
    "/api/rhythms": () => beeper(async () => rhythms(await kinIdentities(vault))),
    // Direct chats with unread messages, and the newest unread lines in each.
    "/api/unread": () => beeper(async () => unread(await kinIdentities(vault))),

    "/api/events": (req) => {
      let off = () => {};
      const stream = new ReadableStream({
        start(c) {
          const offVault = onVaultChange((at) => c.enqueue(sse({ type: "vault", at })));
          const offBeeper = onBeeperChange?.((at) => c.enqueue(sse({ type: "beeper", at })));
          off = () => (offVault(), offBeeper?.());
          c.enqueue(": hello\n\n");
          req.signal.addEventListener("abort", () => off());
        },
        cancel() {
          off();
        },
      });
      return new Response(stream, { headers: sseHeaders });
    },

    "/api/models": async () => {
      try {
        return Response.json(await listModels());
      } catch (e) {
        return Response.json({ error: (e as Error).message }, { status: 502 });
      }
    },

    "/api/chat": {
      POST: async (req) => {
        const { message, sessionId, model, autoAllow, runId: asked } = (await req.json()) as Record<string, unknown>;
        if (typeof message !== "string" || !message.trim()) return Response.json({ error: "empty message" }, { status: 400 });
        const runId = validRunId(asked) ? asked : crypto.randomUUID();
        if (turns.has(runId)) return Response.json({ error: "that turn is already running" }, { status: 409 });
        const turn = {
          message,
          vault: vault.root,
          briefing: await Promise.all([latelyFor(text(sessionId)), todayPicks(vault).catch(() => []), holdersBriefing(vault).catch(() => ""), recentDreams().catch(() => []), morningForChat(vault).catch(() => "")])
            .then(([lately, picks, held, dreamt, morning]) => loadBriefing(vault, { lately, reach: todayLines(picks), held, dreamed: dreamLines(dreamt), morning }))
            .catch(() => ""),
          mcpServers: { hearth: hearthTools(vault) },
          sessionId: text(sessionId),
          model: model && model !== "default" ? text(model) : undefined,
          autoAllow: autoAllowOf(autoAllow),
          runId,
        };
        turns.start(runId, message, chat(turn));
        return followStream((await turns.follow(runId))!);
      },
    },
    // A page that reloaded mid-reply follows its turn again: what came, then the rest. 404 once it is gone and seen.
    "/api/chat/:runId": async (req) => {
      const from = Math.max(0, Number(new URL(req.url).searchParams.get("from")) || 0);
      const events = await turns.follow(req.params.runId, from);
      return events ? followStream(events) : Response.json({ error: "no such turn" }, { status: 404 });
    },

    // Multipart "file" fields are copied to the attachments folder; "obsidian" fields are vault links.
    "/api/attach": {
      POST: async (req) => {
        const form = await req.formData();
        const out: Attachment[] = [];
        try {
          for (const f of form.getAll("file")) if (typeof f !== "string") out.push(await saveAttachment(f));
          for (const uri of form.getAll("obsidian")) {
            const hit = await vaultFile(String(uri), vault.root, config.vault.name);
            if (!hit) return Response.json({ error: `not a note in ${config.vault.name}: ${uri}` }, { status: 404 });
            out.push(hit);
          }
        } catch (e) {
          return Response.json({ error: (e as Error).message }, { status: 413 });
        }
        return Response.json(out);
      },
    },

    "/api/water": {
      POST: async (req) => {
        const { name, note } = (await req.json()) as { name?: string; note?: string };
        if (!(await tend(vault, name ?? "", note ?? ""))) return Response.json({ ok: false, error: `${name} is not on the kin map` }, { status: 404 });
        return Response.json({ ok: true });
      },
    },

    // "Not today" on the page: kept by Hearth, so every device and the chat honour it.
    "/api/set-aside": {
      POST: async (req) => {
        const { name, days, why } = (await req.json()) as { name?: string; days?: number; why?: string };
        if (!name || !(await findPerson(vault, name))) return Response.json({ ok: false, error: `${name} is not on the kin map` }, { status: 404 });
        await putAside(name, Number(days) || 1, typeof why === "string" ? why : "");
        return Response.json({ ok: true });
      },
    },

    // Decline (or mark taken) one of the night's proposals from the page. Taking one goes through the chat, which applies it first.
    "/api/night/settle": {
      POST: async (req) => {
        const { day, line, taken } = (await req.json()) as { day?: string; line?: number; taken?: boolean };
        try {
          await settleDreamAt(String(day), Number(line), taken === true);
          return Response.json({ ok: true });
        } catch (e) {
          return Response.json({ ok: false, error: (e as Error).message }, { status: 400 });
        }
      },
    },
    "/api/permission": {
      POST: async (req) => {
        const { id, allow, why } = (await req.json()) as { id: string; allow: boolean; why?: string };
        const ok = answerPermission(id, !!allow, typeof why === "string" ? why : "");
        if (ok) turns.answered(id, !!allow);
        return Response.json({ ok });
      },
    },

    "/api/sessions": async () => Response.json(await sessions()),
    "/api/sessions/:id": {
      GET: async (req) => Response.json(await transcript(req.params.id)),
      DELETE: async (req) => {
        await forget(req.params.id);
        return Response.json({ ok: true });
      },
    },

    // What Hearth's own use comes to, read from the logs when the Usage panel opens. ?session is the open conversation.
    "/api/usage": async (req) => Response.json(await usagePanel(new URL(req.url).searchParams.get("session"))),

    "/api/shutdown": {
      // Only from the Mac itself: from the phone there is no Hearth.app to light it again.
      POST: (req) => {
        if (!onThisMac(req)) return Response.json({ error: "stop the server from the Mac" }, { status: 403 });
        console.log("stopped from the page");
        setTimeout(() => process.exit(0), 200);
        return Response.json({ ok: true });
      },
    },

    "/api/stop": {
      POST: async (req) => {
        const { runId } = (await req.json().catch(() => ({}))) as { runId?: unknown };
        stop(text(runId));
        return Response.json({ ok: true });
      },
    },
  });
}
