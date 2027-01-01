
import type { VoiceIntent } from "./types/system";

const ALIASES: [RegExp, string][] = [
  [/workstation/, "workstation"],
  [/server/, "server"],
  [/mobile|phone/, "mobile"],
  [/router/, "router"],
];

/** Allow-list only: speech is never turned into shell commands. */
export function parseIntent(text: string): VoiceIntent | null {
  const s = text.toLowerCase().trim().replace(/[.!?]+$/, "");

  if (/^engage voice lock$/.test(s)) {
    return { type: "voiceLock" };
  }

  if (/^lock (all|every)( nodes| devices)?$/.test(s)) {
    return { type: "lockAll" };
  }

  if (/^show (websocket |the )?logs$/.test(s)) {
    return { type: "showLogs" };
  }

  if (/^(check )?(server |system )?status$|^check server status$/.test(s)) {
    return { type: "status" };
  }

  const m = s.match(/^(ping|lock|unlock) (?:the )?(?:home |edge )?(.+?)(?: node)?$/);

  const deviceId = m
    ? ALIASES.find(([r]) => r.test(m[2]))?.[1]
    : undefined;

  return m && deviceId
    ? {
        type: m[1] as "ping" | "lock" | "unlock",
        deviceId,
      }
    : null;
}
