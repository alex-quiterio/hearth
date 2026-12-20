// Dream once now, about a given day (default yesterday): bun run dream [YYYY-MM-DD]
// Prints counts only; the note is in ~/.config/hearth/dreams (or HEARTH_DREAM_DIR).
import { dream } from "../src/dream/dream-repository";
import { findVault } from "../src/vault/locate";
import { fsVault } from "../src/vault/vault";

const out = await dream(fsVault(await findVault()), process.argv[2]);
console.log(out.skipped ? `${out.day}: skipped, ${out.skipped}` : `${out.day}: ${out.proposals} proposals from ${out.chats} chats and ${out.turns} turns, about ${out.costUsd?.toFixed(2)} dollars → ${out.file}`);
