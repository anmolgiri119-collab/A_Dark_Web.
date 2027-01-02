
import { deriveKey, nonce, open, seal } from "./crypto";
import type { ClientMessage, LogEntry, ServerMessage } from "./types";

export type ToWorker = {
  do: "connect";
  url: string;
  token: string;
};

export type FromWorker =
  | ServerMessage
  | { kind: "error"; message: string };

interface Envelope {
  t: "data";
  seq: number;
  iv: string;
  body: string;
}

const post = (message: FromWorker) => {
  self.postMessage(message);
};

let send: (message: ClientMessage) => void = () => {};
let ws: WebSocket | null = null;
let buffer: LogEntry[] = [];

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
    ws.close();
  }

  const sock = new WebSocket(url);
  ws = sock;

  let key: CryptoKey | null = null;
  let rx = 0;
  let tx = 0;

  const clientNonce = nonce();

  let inbox = Promise.resolve();
  let outbox = Promise.resolve();

  send = (message: ClientMessage) => {
    outbox = outbox.then(async () => {
      if (sock.readyState !== WebSocket.OPEN || !key) {
        return;
      }

      const frame = await seal(
        key,
        "c2s",
        tx++,
        message
      );

      if (sock.readyState === WebSocket.OPEN) {
        sock.send(frame);
      }
    });
  };

  sock.onopen = () => {
    sock.send(
      JSON.stringify({
        t: "hello",
        nonce: clientNonce,
      })
    );
  };

  sock.onmessage = (event: MessageEvent) => {
    inbox = inbox.then(async () => {
      if (typeof event.data !== "string") {
        throw new Error("Unexpected WebSocket message format");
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

        send({ kind: "auth", token } as ClientMessage);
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
      }

      post(message);
    }).catch((error: unknown) => {
      post({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Message processing failed",
      });

      sock.close();
    });
  };

  sock.onerror = () => {
    post({
      kind: "error",
      message: "WebSocket error",
    });
  };

  sock.onclose = () => {
    if (ws === sock) {
      ws = null;
    }

    post({
      kind: "error",
      message: "WebSocket closed",
    });
  };
}

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const message = event.data;

  if (message.do === "connect") {
    connect(message.url, message.token);
  }
};
