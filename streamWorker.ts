// Owns the socket: crypto, parsing and batching stay off the UI thread.
import { deriveKey, nonce, open, seal } from "../lib/crypto";
import type { ClientMessage, LogEntry, ServerMessage } from "../types/system";

export type ToWorker = { do: "connect"; url: string; token: string } | { do: "send"; msg: ClientMessage } | { do: "close" };
export type FromWorker = ServerMessage | { kind: "closed" } | { kind: "latency"; ms: number };
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);
let send: (m: ClientMessage) => void = () => {};
let ws: WebSocket | null = null;
let buffer: LogEntry[] = [];
setInterval(() => { if (buffer.length) { post({ kind: "logs", entries: buffer }); buffer = []; } }, 100);

function connect(url: string, token: string) {
  const sock = (ws = new WebSocket(url)), mine = nonce();
  let key: CryptoKey | null = null, rx = 0, tx = 0, beat: ReturnType<typeof setInterval> | undefined;
  let inbox = Promise.resolve(), outbox = Promise.resolve();
  send = m => { outbox = outbox.then(async () => { if (key && sock.readyState === 1) sock.send(await seal(key, "c2s", tx++, m)); }); };
  sock.onopen = () => sock.send(JSON.stringify({ t: "hello", nonce: mine }));
  sock.onmessage = ev => {
    inbox = inbox.then(async () => {
      const frame = JSON.parse(ev.data as string);
      if (!key) { key = await deriveKey(token, mine, frame.nonce); return send({ kind: "auth" }); }
      const m = await open<ServerMessage>(key, "s2c", rx++, frame);
      if (m.kind === "logs") buffer = buffer.concat(m.entries).slice(-5000); // bounded: oldest dropped
      else if (m.kind === "heartbeat") post({ kind: "latency", ms: Math.round(performance.now() - m.sentAt) });
      else {
        if (m.kind === "ready") beat = setInterval(() => send({ kind: "heartbeat", sentAt: performance.now() }), 3000);
        post(m);
      }
    }).catch(() => sock.close());
  };
  sock.onclose = () => { clearInterval(beat); if (ws === sock) post({ kind: "closed" }); };
}
self.onmessage = (e: MessageEvent<ToWorker>) => {
  if (e.data.do === "connect") connect(e.data.url, e.data.token);
  else if (e.data.do === "send") send(e.data.msg);
  else ws?.close();
};
