
// Owns the socket: crypto, parsing and batching stay off the UI thread.

import {
  deriveKey,
  nonce,
  open,
  seal,
} from "../crypto";

import type {
  ClientMessage,
  LogEntry,
  ServerMessage,
} from "./types";

interface Envelope {
  t: "data";
  seq: number;
  iv: string;
  body: string;
}

export type ToWorker = {
  do: "connect";
  url: string;
  token: string;
};

export type FromWorker =
  | ServerMessage
  | { kind: "error"; message: string };

const post = (m: FromWorker) => {
  (self as unknown as Worker).postMessage(m);
};

let send: (m: ClientMessage) => void = () => {};

let ws: WebSocket | null = null;
let buffer: LogEntry[] = [];

let active = false;

setInterval(() => {
  if (buffer.length) {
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

  active = true;

  const sock = (ws = new WebSocket(url));

  let key: CryptoKey | null = null;
  let clientNonce = "";
  let rx = 0;
  let tx = 0;

  let inbox = Promise.resolve();
  let outbox = Promise.resolve();

  send = (m: ClientMessage) => {
    outbox = outbox.then(async () => {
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
        m
      );

      if (
        active &&
        ws === sock &&
        sock.readyState === WebSocket.OPEN
      ) {
        sock.send(frame);
      }
    }).catch(() => {
      post({
        kind: "error",
        message: "Failed to send encrypted message",
      });
    });
  };

  sock.onopen = () => {
    clientNonce = nonce();

    sock.send(
      JSON.stringify({
        t: "hello",
        nonce: clientNonce,
      })
    );
  };

  sock.onmessage = (ev: MessageEvent) => {
    inbox = inbox.then(async () => {
      if (!active || ws !== sock) return;

      if (typeof ev.data !== "string") {
        throw new Error("Unexpected WebSocket message format");
      }

      const frame = JSON.parse(ev.data);

      // Initial unencrypted server challenge.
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

        // Server expects an encrypted auth message.
        send({
          kind: "auth",
        } as ClientMessage);

        return;
      }

      // All subsequent server messages use the
      // shared AES-256-GCM envelope protocol.
      const message = await open<ServerMessage>(
        key,
        "s2c",
        rx++,
        frame as Envelope
      );

      if (message.kind === "logs") {
        buffer.push(...message.entries);
      } else {
        post(message);
      }
    }).catch(() => {
      if (active && ws === sock) {
        post({
          kind: "error",
          message: "WebSocket message verification failed",
        });

        sock.close(4003, "rejected");
      }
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
      send = () => {};

      post({
        kind: "error",
        message: "WebSocket closed",
      });
    }
  };
}

self.onmessage = (ev: MessageEvent<ToWorker>) => {
  const msg = ev.data;

  if (msg?.do === "connect") {
    if (!msg.url || !msg.token) {
      post({
        kind: "error",
        message: "Missing connection URL or token",
      });

      return;
    }

    connect(msg.url, msg.token);
  }
};
