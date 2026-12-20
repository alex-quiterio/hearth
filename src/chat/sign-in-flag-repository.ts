import { rename } from "node:fs/promises";
import { config } from "../config";
import { withoutFlag } from "./sign-in-flag";

/** Before a chat starts: drop Beeper's "needs sign-in" flag so the session tries the saved sign-in. Never throws,
 *  and never reads the sign-in itself. True when a flag was dropped. */
export async function clearSignInFlag(server = "beeper", file = config.signInFlagsFile): Promise<boolean> {
  try {
    const f = Bun.file(file);
    if (!(await f.exists())) return false;
    const next = withoutFlag(await f.text(), server);
    if (next === null) return false;
    // Written beside the note and moved over it, so Claude Code never reads half a file.
    const tmp = `${file}.hearth-${process.pid}.tmp`;
    await Bun.write(tmp, next);
    await rename(tmp, file);
    console.log(`hearth · dropped a "needs sign-in" flag for ${server}, so this chat tries the saved sign-in`);
    return true;
  } catch {
    return false;
  }
}
