import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterWrite } from "../src/talk/talk";
import { afterWriteBetween } from "../src/talk/talk-service";
import type { LineRow } from "../src/talk/beeper-index";
import { dreamPrompt } from "../src/dream/dream";

// Invented people and words only.
const KIN = [
  { name: "Wren Halloway", ring: "close" },
  { name: "Bastian", ring: "warm", aka: ["Basti Kowal"] },
  { name: "Juno", ring: "core" },
];
const T = Date.parse("2031-05-06T09:00:00");
const at = (min: number) => T + min * 60_000;
const row = (name: string, min: number, me: number, text: string | null = "hi", type = "TEXT"): LineRow => ({ name, at: at(min), me, type, text });

describe("after Write", () => {
  test("sent, replied and not sent", () => {
    const rows = [
      // Wren wrote first, then Alex sent, then two replies: only what came after the send counts as a reply.
      row("Wren Halloway", 0, 0, "morning!"),
      row("Wren Halloway", 30, 1, "thinking of the plum tree"),
      row("Wren Halloway", 45, 0, "it flowered"),
      row("Wren Halloway", 50, 0, null, "IMAGE"),
      // Bastian on another network under an alias: sent, no reply yet.
      row("Basti Kowal", 60, 1, "how did the move go?"),
      // Juno: only their own message, nothing sent.
      row("Juno", 70, 0, "are you around?"),
    ];
    const got = afterWrite(["Wren Halloway", "Bastian", "Juno"], rows, KIN);
    expect(got["Wren Halloway"]).toEqual({
      sentAt: at(30),
      replies: [
        { at: at(45), type: "TEXT", text: "it flowered" },
        { at: at(50), type: "IMAGE", text: "📷 photo" },
      ],
    });
    expect(got.Bastian).toEqual({ sentAt: at(60), replies: [] });
    expect(got.Juno).toEqual({ sentAt: null, replies: [] });
  });

  test("the first send of the day counts, and only the newest three replies show", () => {
    const rows = [row("Juno", 1, 1), row("Juno", 2, 1), ...[3, 4, 5, 6].map((m) => row("Juno", m, 0, `r${m}`))];
    const got = afterWrite(["Juno"], rows, KIN).Juno!;
    expect(got.sentAt).toBe(at(1));
    expect(got.replies.map((r) => r.text)).toEqual(["r4", "r5", "r6"]);
  });

  test("someone on the page but not on the kin map is matched by their Beeper name", () => {
    const got = afterWrite(["Odile Marchetti"], [row("Odile Marchetti", 5, 1), row("Someone Else", 6, 0)], KIN);
    expect(got["Odile Marchetti"]).toEqual({ sentAt: at(5), replies: [] });
  });

  test("a first name on the page finds the kin map person, not a stranger with the same first name", () => {
    const got = afterWrite(["Wren Halloway"], [row("Wren Pike", 5, 1)], KIN);
    expect(got["Wren Halloway"]!.sentAt).toBeNull();
  });
});

describe("after Write from Beeper's index", () => {
  test("reads only the day's direct messages, with their words", () => {
    const file = join(mkdtempSync(join(tmpdir(), "beeper-")), "index.db");
    const db = new Database(file);
    db.run(`create table threads (threadID text primary key, accountID text, thread json)`);
    db.run(`create table participants (account_id text, room_id text, id text, full_name text, nickname text, is_self int, is_network_bot int)`);
    db.run(`create table mx_room_messages (roomID text, timestamp int, isDeleted int, type text, isSentByMe int, text_content text, message json)`);
    const room = (id: string, name: string, type = "single") => {
      db.run(`insert into threads values (?, 'signal.1', ?)`, [id, JSON.stringify({ type })]);
      db.run(`insert into participants values ('signal.1', ?, 'me', 'Alex', null, 1, 0)`, [id]);
      db.run(`insert into participants values ('signal.1', ?, ?, ?, null, 0, 0)`, [id, `@${id}`, name]);
    };
    const msg = (r: string, min: number, me: number, text: string, deleted = 0, type = "TEXT") =>
      db.run(`insert into mx_room_messages values (?, ?, ?, ?, ?, null, ?)`, [r, at(min), deleted, type, me, JSON.stringify({ text })]);
    room("w", "Wren Halloway");
    room("g", "Pottery club", "group");
    msg("w", -24 * 60, 1, "yesterday's line"); // the day before: not today's send
    msg("w", 10, 1, "the plum tree?");
    msg("w", 20, 0, "gone", 1); // deleted
    msg("w", 25, 0, "👍", 0, "REACTION"); // not talking
    msg("w", 30, 0, "it flowered");
    msg("g", 15, 1, "group line");
    db.close();
    const got = afterWriteBetween(["Wren Halloway"], KIN, at(-60), at(23 * 60), file);
    expect(got).toEqual({ "Wren Halloway": { sentAt: at(10), replies: [{ at: at(30), type: "TEXT", text: "it flowered" }] } });
  });

  test("a missing index is an error, not a crash", () => {
    expect(afterWriteBetween(["Juno"], KIN, 0, 1, "/nonexistent/index.db")).toHaveProperty("error");
  });
});

describe("the morning card's button", () => {
  const card = async (draft: string, sentAt: number | null) => {
    const src = await Bun.file(join(import.meta.dir, "../public/app/night.js")).text();
    const inline = (await Bun.file(join(import.meta.dir, "../public/app/core.js")).text()).match(/const inline = .*\n/)![0];
    const S = { night: { nights: [], morning: { people: [{ name: "Juno", why: "Wrote on Monday.", draft }], promises: ["**Kiln shelf, to Juno** (due Friday)"], also: [], after: { Juno: { sentAt, replies: [] } } } } };
    const draw = new Function("S", "G", "plantOf", "esc", "kindChip", "document", `${inline}${src}\nreturn nightSection();`);
    return draw(S, { today: "2031-05-06" }, () => null, (s: string) => s, () => "", { addEventListener() {} }) as string;
  };
  test("Write starts from the first line until something goes out, then it is a plain Reply", async () => {
    const before = await card("how is the kiln?", null);
    expect(before).toContain("start from this morning's first line: \"how is the kiln?\"");
    expect(before).toContain(">Write</button>");
    expect(before).toContain("data-copy");
    const after = await card("how is the kiln?", at(10));
    expect(after).toContain('data-run="/beeper:thread-reply Juno">Reply</button>');
    expect(after).not.toContain("start from this morning");
    expect(after).not.toContain("data-copy");
  });
  test("the page's notes are markdown, a first line stays as it would be sent", async () => {
    const html = await card("the *blue* one", null);
    expect(html).toContain("<li><strong>Kiln shelf, to Juno</strong> (due Friday)</li>");
    expect(html).toContain("the *blue* one</blockquote>");
  });
  test("no first line, no empty quote", async () => {
    expect(await card("", null)).toContain('data-run="/beeper:thread-reply Juno">Write</button>');
  });
});

describe("the dream hears of unsent lines", () => {
  const base = { day: "2031-05-06", runs: [], chats: [], principles: null };
  test("named when there are some", () => {
    const p = dreamPrompt({ ...base, unsent: ["Juno", "Bastian"] });
    expect(p).toContain("## First lines from the morning page that did not go out");
    expect(p).toContain("Juno, Bastian");
  });
  test("no section when every line went out", () => {
    expect(dreamPrompt({ ...base, unsent: [] })).not.toContain("did not go out");
    expect(dreamPrompt(base)).not.toContain("did not go out");
  });
});
