
import { create } from "zustand";

import type {
  DeviceNode,
  LogEntry,
  VoiceState,
} from "./types/system";

export type Conn = "locked" | "connecting" | "gate" | "secure";

interface State {
  devices: DeviceNode[];
  logs: LogEntry[];
  conn: Conn;
  latency: number | null;
  voice: VoiceState;
  notice: string;
  frozen: LogEntry[] | null;
  gateError: string;
  addLog: (e: Omit<LogEntry, "id" | "at">) => void;
}

export const useStore = create<State>((set) => ({
  devices: [],
  logs: [],
  conn: "locked",
  latency: null,
  voice: "IDLE",
  notice: "Ready for command",
  frozen: null,
  gateError: "",

  addLog: (e) =>
    set((s) => ({
      logs: [
        ...s.logs,
        {
          ...e,
          id: crypto.randomUUID(),
          at: Date.now(),
        },
      ].slice(-5000),
    })),
}));
