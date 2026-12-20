import type { SandboxSettings } from "@anthropic-ai/claude-agent-sdk";

// The OS wall around the chat's shell commands (HEARTH_SANDBOX=on). macOS's sandbox keeps every Bash command
// out of the diary's folder however the path is spelled, which no pattern on the command can promise.
// A command can still ask to run outside it (dangerouslyDisableSandbox); the permission policy then always
// shows the card. Network for sandboxed commands goes through Claude Code's proxy, which asks for new domains.
// The obsidian CLI reaches the app through a socket, and the app can run code (obsidian eval), so the socket
// stays closed to sandboxed code. Instead a call made only of obsidian commands runs outside the sandbox
// (excludedCommands), and the permission policy decides which of those subcommands may run unasked.
// Pure: paths in, settings out.

export function sandboxSettings(o: { vault: string; diaryDir: string; writable?: string[] }): SandboxSettings {
  return {
    enabled: true,
    // A wall that silently is not there is worse than a chat that says so.
    failIfUnavailable: true,
    allowUnsandboxedCommands: true,
    excludedCommands: ["obsidian *"],
    filesystem: {
      denyRead: [o.diaryDir],
      // Bash may write in the vault (notes) besides the working folder; the diary folder stays out even if listed.
      allowWrite: [o.vault, ...(o.writable ?? [])].filter((p) => !p.startsWith(o.diaryDir)),
    },
  };
}
