// Claude Code keeps a note of MCP servers that "need sign-in" and does not try them again while they are
// on it. A flag can outlive its reason: the saved sign-in works, yet every new chat skips the server.
// Dropping one server's line makes the next session try the saved sign-in; a sign-in that is really gone
// is flagged again on that try. The file is Claude Code's own and undocumented, so anything unexpected
// in it means: leave it alone.

/** The note's text without this server's flag, or null when there is nothing to drop or the shape is not the one we know. */
export function withoutFlag(text: string, server: string): string | null {
  let note: unknown;
  try {
    note = JSON.parse(text);
  } catch {
    return null;
  }
  if (!note || typeof note !== "object" || Array.isArray(note) || !Object.hasOwn(note, server)) return null;
  const flag = (note as Record<string, unknown>)[server];
  if (!flag || typeof flag !== "object" || typeof (flag as { timestamp?: unknown }).timestamp !== "number") return null;
  const { [server]: _dropped, ...rest } = note as Record<string, unknown>;
  return JSON.stringify(rest);
}
