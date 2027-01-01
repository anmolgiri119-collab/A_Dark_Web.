
export interface DeviceNode {
  id: string;
  name: string;
  host: string;
  port: number;
  online: boolean;
  locked: boolean;
  latencyMs: number | null;
  cpu: number | null;
  ram: number | null;
}

export type LogCategory =
  | "voice"
  | "system"
  | "security"
  | "error";

export interface LogEntry {
  id: string;
  at: number;
  category: LogCategory;
  message: string;
  data?: Record<string, unknown>;
}

export type VoiceState =
  | "IDLE"
  | "LISTENING"
  | "PROCESSING"
  | "EXECUTING"
  | "CONFIRMED";

export type VoiceIntent =
  | { type: "status" }
  | { type: "lockAll" }
  | { type: "showLogs" }
  | { type: "voiceLock" }
  | {
      type: "ping" | "lock" | "unlock";
      deviceId: string;
    };

export type ClientMessage =
  | { kind: "auth" }
  | {
      kind: "unlock";
      password: string;
      phrase: string;
    }
  | { kind: "lock" }
  | { kind: "stress" }
  | {
      kind: "heartbeat";
      sentAt: number;
    }
  | {
      kind: "command";
      intent: Exclude<
        VoiceIntent,
        { type: "showLogs" | "voiceLock" }
      >;
    };

export type ServerMessage =
  | { kind: "ready" }
  | {
      kind: "session";
      unlocked: boolean;
      error?: string;
    }
  | {
      kind: "logs";
      entries: LogEntry[];
    }
  | {
      kind: "heartbeat";
      sentAt: number;
    }
  | {
      kind: "devices";
      devices: DeviceNode[];
    }
  | {
      kind: "receipt";
      ok: boolean;
      summary: string;
    };

export interface Envelope {
  t: "data";
  seq: number;
  iv: string;
  body: string;
}

export type Handshake = {
  t: "hello" | "challenge";
  nonce: string;
};
