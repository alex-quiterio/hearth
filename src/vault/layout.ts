import { basename } from "node:path";
import { config } from "../config";

// Where each note lives in the vault. Folders come from config; note names are fixed by the skills that write them.

const DIRS = config.vault.dirs;

export const PATHS = {
  /** The vault's own instructions for Claude, at its root. */
  home: "CLAUDE.md",
  principles: `${DIRS.kin}/Principles.md`,
  kinDir: DIRS.kin,
  kinMap: `${DIRS.kin}/Kin map.md`,
  tendingLog: `${DIRS.kin}/Tending log.md`,
  hearth: `${DIRS.kin}/Hearth.md`,
  psychology: `${DIRS.kin}/Own psychology.md`,
  territory: `${DIRS.kin}/Own territory.md`,
  conversations: DIRS.conversations,
  proprioception: `${DIRS.kin}/Proprioception log.md`,
  coordination: `${DIRS.projects}/Coordination partner.md`,
  projectsDir: DIRS.projects,
  practiceDir: DIRS.practice,
  practiceLog: `${DIRS.practice}/Emergent practice.md`,
  spells: `${DIRS.practice}/Spells.md`,
  seasonReview: `${DIRS.practice}/Season review.md`,
  mySeason: `${DIRS.practice}/My season.md`,
  northStars: `${DIRS.practice}/North stars.md`,
  roughNotes: DIRS.rough,
  /** The Land screen: the crossing's ledger and monthly pages, and the retro-suburbia folder (scout briefs, Baldio watch). */
  crossingLedger: `${DIRS.projects}/Crossing ledger.md`,
  retroDir: `${DIRS.projects}/retro-suburbia`,
  baldioWatch: `${DIRS.projects}/retro-suburbia/Baldio watch.md`,
  landPeople: `${DIRS.projects}/retro-suburbia/Land people.md`,
};

/** The folders whose changes refresh the page. */
export const WATCHED = [PATHS.kinDir, PATHS.conversations, PATHS.practiceDir, PATHS.projectsDir, PATHS.retroDir];

/** A note's name as Obsidian shows it: the file name without .md. */
export const noteName = (rel: string) => basename(rel).replace(/\.md$/, "");
