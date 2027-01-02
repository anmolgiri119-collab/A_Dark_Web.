
import {
  deriveKey,
  nonce,
  open,
  seal,
} from "./crypto";

import type {
  ClientMessage,
  LogEntry,
  ServerMessage,
} from "./types/system";

interface Envelope {
  t: "data";
  seq: number;
  iv: string;
  body: string;
}

export type ToWorker =
  | {
      do: "connect";
      url: string;
      token: string;
    }
  | {
      do: "send";
      message: ClientMessage;
    };

export type FromWorker =
  | ServerMessage
  | {
      kind: "error";
      message: string;
    };

const post = (message: FromWorker) => {
  self.postMessage(message);
};

let ws: WebSocket | null = null;
let buffer: LogEntry[] = [];
let active = false;

setInterval(() => {
  if (buffer.length > 0) {
    post({
      kind: "logs",
      entries: buffer.splice(0, buffer.length),
    });
  }
}, 1000);

function connect(url: string, token: string) {
  if (ws) {
    active = false;
    ws.close();
  }

  const sock = new WebSocket(url);
  ws = sock;
  active = true;

  let key: CryptoKey | null = null;
  let rx = 0;
  let tx = 0;

  const clientNonce = nonce();

  let inbox = Promise.resolve();
  let outbox = Promise.resolve();

  function send(message: ClientMessage) {
    outbox = outbox
      .then(async () => {
        if (
          !active ||
          ws !== sock ||
          sock.readyState !== WebSocket.OPEN
        ) {
          return;
        }

        if (!key) {
          throw new Error("Encryption key is not ready");
        }

        const frame = await seal(
          key,
          "c2s",
          tx++,
          message
        );

        if (
          active &&
          ws === sock &&
          sock.readyState === WebSocket.OPEN
        ) {
          sock.send(frame);
        }
      })
      .catch(() => {
        if (active && ws === sock) {
          post({
            kind: "error",
            message: "Failed to send encrypted message",
          });
        }
      });
  }

  sock.onopen = () => {
    sock.send(
      JSON.stringify({
        t: "hello",
        nonce: clientNonce,
      })
    );
  };

  sock.onmessage = (event: MessageEvent) => {
    inbox = inbox
      .then(async () => {
        if (!active || ws !== sock) return;

        if (typeof event.data !== "string") {
          throw new Error("Invalid WebSocket message");
        }

        const frame = JSON.parse(event.data);

        if (!key) {
          if (
            frame.t !== "challenge" ||
            typeof frame.nonce !== "string"
          ) {
            throw new Error("Invalid server challenge");
          }

          key = await deriveKey(
            token,
            clientNonce,
            frame.nonce
          );

          send({ kind: "auth" });
          return;
        }

        const message = await open<ServerMessage>(
          key,
          "s2c",
          rx++,
          frame as Envelope
        );

        if (message.kind === "logs") {
          buffer.push(...message.entries);
          return;
        }

        post(message);
      })
      .catch((error: unknown) => {
        if (!active || ws !== sock) return;

        post({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "Message processing failed",
        });

        sock.close(4003, "rejected");
      });
  };

  sock.onerror = () => {
    if (active && ws === sock) {
      post({
        kind: "error",
        message: "WebSocket error",
      });
    }
  };

  sock.onclose = () => {
    if (ws === sock) {
      active = false;
      ws = null;
    }

    post({
      kind: "error",
      message: "WebSocket closed",
    });
  };

  return send;
}

let workerSend:
  | ((message: ClientMessage) => void)
  | null = null;

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;

  if (message.do === "connect") {
    workerSend = connect(
      message.url,
      message.token
    );
    return;
  }

  if (message.do === "send" && workerSend) {
    workerSend(message.message);
  }
};
