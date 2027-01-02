
"use client";

import { useCallback, useEffect, useRef } from "react";

import { useStore } from "./store/useStore";

import type {
  ClientMessage,
  DeviceNode,
  LogEntry,
} from "./types/system";

import type {
  FromWorker,
  ToWorker,
} from "./workers/streamWorker";

const wiped = {
  latency: null,
  devices: [] as DeviceNode[],
  logs: [] as LogEntry[],
  frozen: null,
  voice: "IDLE" as const,
};

export function useEncryptedSocket() {
  const worker = useRef<Worker | null>(null);

  const tell = useCallback((message: ToWorker) => {
    worker.current?.postMessage(message);
  }, []);

  const disconnect = useCallback(() => {
    const currentWorker = worker.current;

    worker.current = null;

    if (currentWorker) {
      currentWorker.terminate();
    }

    useStore.setState({
      ...wiped,
      conn: "locked",
    });
  }, []);

  const connect = useCallback(
    (token: string) => {
      disconnect();

      useStore.setState({
        conn: "connecting",
        gateError: "",
      });

      const currentWorker = new Worker(
        new URL("./workers/streamWorker.ts", import.meta.url)
      );

      worker.current = currentWorker;

      currentWorker.onmessage = (
        event: MessageEvent<FromWorker>
      ) => {
        if (worker.current !== currentWorker) return;

        const message = event.data;

        if (!message) return;

        switch (message.kind) {
          case "ready":
            useStore.setState({
              conn: "gate",
            });
            break;

          case "session":
            if (message.unlocked) {
              useStore.setState({
                conn: "secure",
                gateError: "",
              });
            } else {
              useStore.setState({
                ...wiped,
                conn: "gate",
                gateError: message.error ?? "",
              });
            }
            break;

          case "closed":
            disconnect();
            break;

          case "heartbeat":
            useStore.setState({
              latency: Math.max(
                0,
                Date.now() - message.sentAt
              ),
            });
            break;

          case "devices":
            useStore.setState({
              devices: message.devices,
            });
            break;

          case "logs":
            useStore.setState((state) => ({
              logs: [
                ...state.logs,
                ...message.entries,
              ].slice(-5000),
            }));
            break;

          case "receipt":
            useStore.setState({
              voice: "CONFIRMED",
              notice: message.summary,
            });

            setTimeout(() => {
              if (worker.current === currentWorker) {
                useStore.setState({
                  voice: "IDLE",
                });
              }
            }, 2000);
            break;

          case "error":
            useStore.setState({
              gateError: message.message,
            });
            break;
        }
      };

      currentWorker.onerror = () => {
        if (worker.current !== currentWorker) return;

        useStore.setState({
          gateError: "Worker failed to load or execute.",
        });
      };

      currentWorker.postMessage({
        do: "connect",
        url: `wss://${location.host}/ws`,
        token,
      } satisfies ToWorker);
    },
    [disconnect]
  );

  const send = useCallback(
    (message: ClientMessage) => {
      tell({
        do: "send",
        msg: message,
      });
    },
    [tell]
  );

  useEffect(() => {
    return () => {
      const currentWorker = worker.current;
      worker.current = null;
      currentWorker?.terminate();
    };
  }, []);

  return {
    connect,
    disconnect,
    send,
  };
}
