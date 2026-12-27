"use client";
import { useCallback, useEffect, useRef } from "react";
import { useStore } from "../store/useStore";
import type { ClientMessage } from "../types/system";
import type { FromWorker, ToWorker } from "../workers/streamWorker";

const wiped = { latency: null, devices: [], logs: [], frozen: null, voice: "IDLE" as const };

export function useEncryptedSocket() {
  const worker = useRef<Worker | null>(null);
  const tell = (m: ToWorker) => worker.current?.postMessage(m);
  const disconnect = useCallback(() => {
    worker.current?.terminate(); worker.current = null;
    useStore.setState({ ...wiped, conn: "locked" });
  }, []);

  const connect = useCallback((token: string) => {
    disconnect();
    useStore.setState({ conn: "connecting", gateError: "" });
    const w = new Worker(new URL("../workers/streamWorker.ts", import.meta.url));
    worker.current = w;
    w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
      if (m.kind === "ready") useStore.setState({ conn: "gate" });
      else if (m.kind === "session") useStore.setState(m.unlocked ? { conn: "secure", gateError: "" } : { ...wiped, conn: "gate", gateError: m.error ?? "" });
      else if (m.kind === "closed") {
        const failed = useStore.getState().conn === "connecting";
        disconnect();
        useStore.setState({ notice: failed ? "Could not connect. Check the token and that server.ts is running." : "Connection closed" });
      }
      else if (m.kind === "latency") useStore.setState({ latency: m.ms });
      else if (m.kind === "devices") useStore.setState({ devices: m.devices });
      else if (m.kind === "logs") useStore.setState(s => ({ logs: s.logs.concat(m.entries).slice(-5000) }));
      else if (m.kind === "receipt") {
        useStore.setState({ voice: "CONFIRMED", notice: m.summary });
        setTimeout(() => useStore.setState({ voice: "IDLE" }), 2000);
      }
    };
    w.postMessage({ do: "connect", url: `wss://${location.host}/ws`, token } satisfies ToWorker);
  }, [disconnect]);

  const send = useCallback((msg: ClientMessage) => tell({ do: "send", msg }), []);
  useEffect(() => disconnect, [disconnect]);
  return { connect, disconnect, send };
}
