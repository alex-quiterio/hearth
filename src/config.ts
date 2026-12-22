import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

// Every setting Hearth reads from the environment, in one place. Nothing else reads process.env,
// except the Beeper switch, which is checked per call so installing Beeper turns the Talk screen on.

const env = process.env;

export const config = {
  vault: {
    /** An explicit vault path; unset, the vault is found by name in Obsidian's own config. */
    path: env.HEARTH_VAULT ?? null,
    name: env.HEARTH_VAULT_NAME ?? "pandora",
    // Vault folders, set per machine. Note names inside them are fixed by the skills that write them.
    dirs: {
      kin: env.HEARTH_KIN_DIR ?? "4 - Archive/kin",
      conversations: env.HEARTH_CONVERSATIONS_DIR ?? "4 - Archive/conversations",
      practice: env.HEARTH_PRACTICE_DIR ?? "4 - Archive/practice",
      projects: env.HEARTH_PROJECTS_DIR ?? "4 - Archive/projects",
      rough: env.HEARTH_ROUGH_DIR ?? "1 - Rough Notes",
    },
  },
  server: {
    port: Number(env.HEARTH_PORT ?? 4747),
    /** Seconds of no input before ⏱ Auto-lock locks the page. */
    lockAfter: Number(env.HEARTH_LOCK_AFTER ?? 30),
  },
  beeper: {
    db: env.HEARTH_BEEPER_DB ?? join(homedir(), "Library/Application Support/BeeperTexts/index.db"),
    enabled: () => process.env.HEARTH_BEEPER !== "off",
  },
  /** Claude Code's own note of MCP servers that "need sign-in". Hearth drops Beeper's line from it before a chat starts. */
  signInFlagsFile: env.HEARTH_SIGN_IN_FLAGS_FILE ?? join(env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "mcp-needs-auth-cache.json"),
  pluginsDir: env.HEARTH_PLUGINS_DIR ?? join(homedir(), "code/alex-quiterio/buchecha/plugins"),
  nudge: {
    /** The daily notification to come and reflect; HEARTH_NUDGE=off turns it off. */
    enabled: env.HEARTH_NUDGE !== "off",
    /** Local time, "HH:MM". */
    at: env.HEARTH_NUDGE_AT ?? "09:00",
    presenceFile: env.HEARTH_PRESENCE_FILE ?? join(homedir(), ".config/hearth/presence.json"),
  },
  authFile: env.HEARTH_AUTH_FILE ?? join(homedir(), ".config/hearth/auth.json"),
  /** The folder chats run from, which is also where Claude Code files them: the demo and the eval point it at a
   *  temp folder, so their chats never join Alex's history. */
  chatDir: env.HEARTH_CHAT_DIR ?? process.cwd(),
  /** Which vault notes each chat wrote, by session: paths and dates only, outside the repo and the vault. */
  sessionsFile: env.HEARTH_SESSIONS_FILE ?? join(homedir(), ".config/hearth/sessions.json"),
  budget: {
    /** The most one turn may spend, in dollars (the SDK's estimate); the turn stops there. */
    turnUsd: Number(env.HEARTH_TURN_BUDGET_USD ?? 5),
    /** The most a day of turns may spend; past it new turns are refused until tomorrow. Unset: no daily cap. */
    dayUsd: env.HEARTH_DAY_BUDGET_USD ? Number(env.HEARTH_DAY_BUDGET_USD) : null,
  },
  /** Keep one Claude Code process started ahead of time, so a new conversation's first reply comes sooner: HEARTH_PREWARM=off to stop. */
  prewarm: env.HEARTH_PREWARM !== "off",
  /** Run the chat's shell commands in the macOS sandbox, walled off from the diary's folder: HEARTH_SANDBOX=on. */
  sandbox: {
    enabled: env.HEARTH_SANDBOX === "on",
    /** The folder the diary lives in, which sandboxed commands cannot read. */
    diaryDir: env.HEARTH_DIARY_DIR ?? join(homedir(), "Documents"),
  },
  /** One line per chat turn (model, time, tokens, tool names, cards, guards), never its words, outside the repo and the vault. */
  runsFile: env.HEARTH_RUNS_FILE ?? join(homedir(), ".config/hearth/runs.jsonl"),
  /** One line per run of the night and the morning (model, cost), beside the run log and apart from it. */
  aloneFile: env.HEARTH_ALONE_FILE ?? join(homedir(), ".config/hearth/alone.jsonl"),
  /** Each chat turn's events while it streams, so a reloaded page gets the rest of a reply; dropped once seen. */
  turnsDir: env.HEARTH_TURNS_DIR ?? join(homedir(), ".config/hearth/turns"),
  /** Hearth's night: once a day it reads yesterday's chats and run log and writes proposals, outside the vault. HEARTH_DREAM=on. */
  dream: {
    enabled: env.HEARTH_DREAM === "on",
    /** Local time, "HH:MM": it dreams about the day before. */
    at: env.HEARTH_DREAM_AT ?? "04:30",
    /** The dreaming model: reading a whole day and weighing it rewards the deepest one. */
    model: env.HEARTH_DREAM_MODEL ?? "fable",
    /** The most one night may spend, in dollars. */
    budgetUsd: Number(env.HEARTH_DREAM_BUDGET_USD ?? 2),
    dir: env.HEARTH_DREAM_DIR ?? join(homedir(), ".config/hearth/dreams"),
    /** How many days back a missed night is still dreamed, when Hearth was off. */
    catchUpDays: Number(env.HEARTH_DREAM_CATCH_UP_DAYS ?? 3),
  },
  /** Hearth's morning: a prep page before the day, drafts only, outside the vault. HEARTH_MORNING=on. */
  morning: {
    enabled: env.HEARTH_MORNING === "on",
    /** Local time, "HH:MM". */
    at: env.HEARTH_MORNING_AT ?? "08:30",
    /** Drafting first lines in Alex's voice: the everyday chat model is enough. */
    model: env.HEARTH_MORNING_MODEL ?? "opus",
    budgetUsd: Number(env.HEARTH_MORNING_BUDGET_USD ?? 1),
    dir: env.HEARTH_MORNING_DIR ?? join(homedir(), ".config/hearth/mornings"),
  },
  /** Who Alex set aside from Today, and until when: names and dates only, outside the repo and the vault. */
  setAsideFile: env.HEARTH_SET_ASIDE_FILE ?? join(homedir(), ".config/hearth/set-aside.json"),
  /** The Land screen: Baldio's open data (read only, no key), pulled at most once a day and kept outside the repo and the vault. */
  land: {
    baldio: env.HEARTH_BALDIO ?? "on",
    baldioApi: env.HEARTH_BALDIO_API ?? "https://baldio.eu/api/v1",
    cacheFile: env.HEARTH_BALDIO_CACHE ?? join(homedir(), ".config/hearth/baldio.json"),
    maxAgeHours: Number(env.HEARTH_BALDIO_MAX_AGE_HOURS ?? 24),
  },
  /** Read when first asked, so a test can point it elsewhere before it loads the attachments. */
  get attachDir() {
    return env.HEARTH_ATTACH_DIR ?? join(tmpdir(), "hearth-attachments");
  },
};
