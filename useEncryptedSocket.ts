
"use client";

import {
  useCallback,
  useEffect,
  useRef,
} from "react";

import { useStore } from "./useStore";

import type {
  ClientMessage,
} from "./types/system";

import type {
  FromWorker,
  ToWorker,
} from "./streamWorker";

export function useEncryptedSocket() {
  const worker = useRef<Worker | null>(null);

  const tell = useCallback((message: ToWorker) => {
    worker.current?.postMessage(message);
  }, []);

  const disconnect = useCallback(() => {
    const currentWorker = worker.current;
    worker.current = null;

    currentWorker?.terminate();

    useStore.setState({
      devices: [],
      logs: [],
      conn: "locked",
      latency: null,
      voice: "IDLE",
      frozen: null,
      gateError: "",
      notice: "Session disconnected",
    });
  }, []);

  const connect = useCallback(
    (token: string) => {
      disconnect();

      useStore.setState({
        conn: "connecting",
        gateError: "",
        notice: "Connecting securely...",
      });

      const currentWorker = new Worker(
        new URL("./streamWorker.ts", import.meta.url)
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
              notice: "Connection ready. Unlock session.",
            });
            break;

          case "session":
            if (message.unlocked) {
              useStore.setState({
                conn: "secure",
                gateError: "",
                notice: "Secure session unlocked",
              });
            } else {
              useStore.setState({
                devices: [],
                logs: [],
                conn: "gate",
                latency: null,
                voice: "IDLE",
                frozen: null,
                gateError: message.error ?? "",
                notice: "Session locked",
              });
            }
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

            break;

          case "error":
            useStore.setState({
              gateError: message.message,
              notice: "Connection error",
            });
            break;
        }
      };

      currentWorker.onerror = () => {
        if (worker.current !== currentWorker) return;

        useStore.setState({
          conn: "locked",
          gateError: "Worker failed to load or execute.",
          notice: "Worker error",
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
        message,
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
