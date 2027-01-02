// Owns the socket: crypto, parsing and batching stay off the UI thread.
import { deriveKey, nonce, open, seal } from "../lib/crypto";
import type { ClientMessage, LogEntry, ServerMessage } from "./types";

export type ToWorker = { do: "connect"; url: string; token: string };
export type FromWorker = ServerMessage | { kind: "error"; message: string };

const post = (m: FromWorker) =&gt; (self as unknown as Worker).postMessage(m);
let send: (m: ClientMessage) =&gt; void = () =&gt; {};
let ws: WebSocket | null = null;
let buffer: LogEntry[] = [];

setInterval(() =&gt; {
  if (buffer.length) {
    post({ kind: "logs", entries: buffer.splice(0, buffer.length) });
  }
}, 1000);

function connect(url: string, token: string) {
  const sock = (ws = new WebSocket(url));
  let key: CryptoKey | null = null, rx = 0, tx = 0;
  let inbox = Promise.resolve(), outbox = Promise.resolve();

  send = m =&gt; {
    outbox = outbox.then(async () =&gt; {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      if (!key) {
        sock.send(JSON.stringify(m));
        return;
      }
      const plain = new TextEncoder().encode(JSON.stringify(m));
      const n = await nonce(++tx);
      const cipher = await seal(key, n, plain);
      sock.send(cipher);
    });
  };

  sock.onopen = () =&gt; sock.send(JSON.stringify({ kind: "auth", token }));

  sock.onmessage = ev =&gt; {
    inbox = inbox.then(async () =&gt; {
      const data = ev.data;
      if (typeof data === "string") {
        const m = JSON.parse(data) as ServerMessage;
        if (m.kind === "welcome") {
          key = await deriveKey(token, m.salt);
        }
        if (m.kind === "logs") buffer.push(...m.entries);
        post(m);
      } else {
        if (!key) return;
        const buf = data instanceof ArrayBuffer ? data : await data.arrayBuffer();
        const n = await nonce(++rx);
        const plain = await open(key, n, buf);
        const m = JSON.parse(new TextDecoder().decode(plain)) as ServerMessage;
        if (m.kind === "logs") buffer.push(...m.entries);
        post(m);
      }
    });
  };

  sock.onerror = () =&gt; post({ kind: "error", message: "WebSocket error" });
  sock.onclose = () =&gt; post({ kind: "error", message: "WebSocket closed" });
}

self.onmessage = ev =&gt; {
  const msg = ev.data as ToWorker;
  if (msg.do === "connect") {
    connect(msg.url, msg.token);
  }
};
