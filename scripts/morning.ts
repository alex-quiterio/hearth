// Prepare today's morning page now: bun run morning. Prints counts only; the page is in ~/.config/hearth/mornings.
import { prepareMorning } from "../src/morning/morning-repository";
import { findVault } from "../src/vault/locate";
import { fsVault } from "../src/vault/vault";

const out = await prepareMorning(fsVault(await findVault()));
console.log(out.skipped ? `${out.day}: skipped, ${out.skipped}` : `${out.day}: ${out.people} people, about ${out.costUsd?.toFixed(2)} dollars → ${out.file}`);
