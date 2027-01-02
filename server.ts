import { createServer } from "node:https";
import { readFileSync } from "node:fs";
import { connect } from "node:net";
import os from "node:os";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import next from "next";
import { WebSocketServer, type WebSocket } from "ws";
import { deriveKey, nonce, open, seal } from "./crypto";
import type {
  ClientMessage,
  DeviceNode,
  LogCategory,
  LogEntry,
  ServerMessage,
} from "./types/system";

const token = process.env.ADW_TOKEN ?? "";
if (token.length < 32) {
  throw new Error("Set ADW_TOKEN to at least 32 random characters");
}

const password = process.env.ADW_PASSWORD ?? "";
if (password.length < 12) {
  throw new Error("Set ADW_PASSWORD to at least 12 characters");
}

const salt = randomBytes(16);

const hash = (p: string) => scryptSync(p, salt, 32);

const norm = (p: string) =>
  p.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();

const passHash = hash(password);

const phraseHash = process.env.ADW_PHRASE
  ? hash(norm(process.env.ADW_PHRASE))
  : null;

delete process.env.ADW_PASSWORD;
delete process.env.ADW_PHRASE;

let failures = 0;
let blockedUntil = 0;

const port = Number(process.env.PORT ?? 3000);
const bind = process.env.HOST ?? "0.0.0.0";

const origins = (process.env.ALLOWED_ORIGINS ?? `https://localhost:${port}`)
  .split(",")
  .map((origin) => origin.trim());

const devices: DeviceNode[] = (
  JSON.parse(
    readFileSync("devices.json", "utf8")
  ) as Pick<DeviceNode, "id" | "name" | "host" | "port">[]
).map((d) => ({
  ...d,
  online: false,
  locked: false,
  latencyMs: null,
  cpu: null,
  ram: null,
}));

const clients = new Map<WebSocket, (m: ServerMessage) => void>();

const broadcast = (m: ServerMessage) => {
  clients.forEach((send) => send(m));
};

let queue: LogEntry[] = [];

const entry = (
  category: LogCategory,
  message: string,
  data?: Record<string, unknown>
): LogEntry => ({
  id: crypto.randomUUID(),
  at: Date.now(),
  category,
  message,
  data,
});

const log = (...a: Parameters<typeof entry>) => {
  queue.push(entry(...a));
};

setInterval(() => {
  if (queue.length) {
    broadcast({ kind: "logs", entries: queue });
    queue = [];
  }
}, 100);

function probe(d: DeviceNode): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const s = connect({ host: d.host, port: d.port });

    let completed = false;

    const done = (up: boolean) => {
      if (completed) return;
      completed = true;

      d.online = up;
      d.latencyMs = up
        ? Math.round(performance.now() - start)
        : null;

      s.destroy();
      resolve();
    };

    s.setTimeout(1500, () => done(false));

    s.once("connect", () => done(true));

    s.once("error", () => done(false));
  });
}

let last = os.cpus();

function hostMetrics() {
  const now = os.cpus();

  let idle = 0;
  let total = 0;

  now.forEach((c, i) => {
    if (!last[i]) return;

    const sum = (t: typeof c.times) =>
      Object.values(t).reduce((a, b) => a + b, 0);

    idle += c.times.idle - last[i].times.idle;
    total += sum(c.times) - sum(last[i].times);
  });

  last = now;

  const self = devices.find((d) => d.id === "workstation");

  if (self) {
    self.cpu = total
      ? Math.round(100 * (1 - idle / total))
      : 0;

    self.ram = Math.round(
      100 * (1 - os.freemem() / os.totalmem())
    );
  }
}

async function refresh() {
  hostMetrics();

  await Promise.all(
    devices.filter((d) => !d.locked).map(probe)
  );

  broadcast({
    kind: "devices",
    devices,
  });
}

async function run(
  msg: Extract<ClientMessage, { kind: "command" }>
): Promise<{ ok: boolean; summary: string }> {
  const i = msg.intent;

  if (i.type === "status") {
    await refresh();

    return {
      ok: true,
      summary: `${devices.filter((d) => d.online && !d.locked).length}/${devices.length} nodes online`,
    };
  }

  if (i.type === "lockAll") {
    devices.forEach((d) => {
      d.locked = true;
    });

    return {
      ok: true,
      summary: "All nodes locked in this console",
    };
  }

  const d = devices.find((x) => x.id === i.deviceId);

  if (!d) {
    return {
      ok: false,
      summary: "Unknown device",
    };
  }

  if (i.type === "ping") {
    if (d.locked) {
      return {
        ok: false,
        summary: `${d.name} is locked`,
      };
    }

    await probe(d);

    return {
      ok: d.online,
      summary: d.online
        ? `${d.name}: ${d.latencyMs}ms`
        : `${d.name} unreachable`,
    };
  }

  if (i.type === "lock" || i.type === "unlock") {
    d.locked = i.type === "lock";

    return {
      ok: true,
      summary: `${d.name} ${i.type}ed`,
    };
  }

  return {
    ok: false,
    summary: "Unsupported command",
  };
}

const app = next({
  dev: process.env.NODE_ENV !== "production",
});

await app.prepare();

const handle = app.getRequestHandler();
const upgrade = app.getUpgradeHandler();

const server = createServer(
  {
    key: readFileSync("certs/key.pem"),
    cert: readFileSync("certs/cert.pem"),
    minVersion: "TLSv1.3",
  },
  (q, r) => handle(q, r)
);

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: 16 * 1024,
});

server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/ws") {
    return void upgrade(req, socket, head);
  }

  if (!origins.includes(req.headers.origin ?? "")) {
    return void socket.destroy();
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws);
  });
});

wss.on("connection", (ws: WebSocket) => {
  let key: CryptoKey | null = null;
  let rx = 0;
  let tx = 0;
  let authed = false;
  let unlocked = false;
  let stressing = false;

  let inbox = Promise.resolve();
  let outbox = Promise.resolve();

  const send = (m: ServerMessage) => {
    outbox = outbox.then(async () => {
      if (key && ws.readyState === 1) {
        ws.send(await seal(key, "s2c", tx++, m));
      }
    });
  };

  const timer = setTimeout(() => {
    if (!authed) {
      ws.close(4001, "auth timeout");
    }
  }, 5000);

  ws.on("message", (raw) => {
    inbox = inbox
      .then(async () => {
        const frame = JSON.parse(raw.toString());

        if (!key) {
          if (
            frame.t !== "hello" ||
            typeof frame.nonce !== "string"
          ) {
            throw new Error("bad hello");
          }

          const mine = nonce();

          key = await deriveKey(token, frame.nonce, mine);

          return ws.send(
            JSON.stringify({
              t: "challenge",
              nonce: mine,
            })
          );
        }

        const msg = await open<ClientMessage>(
          key,
          "c2s",
          rx++,
          frame
        );

        if (!authed) {
          if (msg.kind !== "auth") {
            throw new Error("auth required");
          }

          authed = true;
          send({ kind: "ready" });
        } else if (msg.kind === "heartbeat") {
          send(msg);
        } else if (msg.kind === "unlock") {
          if (Date.now() < blockedUntil) {
            return send({
              kind: "session",
              unlocked: false,
              error: "Too many attempts. Wait 60 seconds.",
            });
          }

          const passOk = timingSafeEqual(
            hash(String(msg.password)),
            passHash
          );

          const phraseOk =
            !phraseHash ||
            timingSafeEqual(
              hash(norm(String(msg.phrase))),
              phraseHash
            );

          if (!passOk || !phraseOk) {
            if (++failures >= 5) {
              blockedUntil = Date.now() + 60_000;
              failures = 0;
            }

            log("security", "Unlock failed");

            return send({
              kind: "session",
              unlocked: false,
              error: "Password or passphrase is wrong",
            });
          }

          failures = 0;
          unlocked = true;

          clients.set(ws, send);

          send({
            kind: "session",
            unlocked: true,
          });

          log("security", "Session unlocked", {
            tls: "1.3",
            cipher: "AES-256-GCM",
          });

          void refresh();
        } else if (msg.kind === "lock") {
          unlocked = false;
          clients.delete(ws);

          send({
            kind: "session",
            unlocked: false,
          });

          log("security", "Session locked");
        } else if (!unlocked) {
          return;
        } else if (msg.kind === "stress") {
          if (stressing) return;

          stressing = true;

          void (async () => {
            try {
              for (
                let b = 0;
                b < 100 && unlocked && ws.readyState === 1;
                b++
              ) {
                while (
                  ws.bufferedAmount > 1_000_000 &&
                  ws.readyState === 1
                ) {
                  await new Promise((r) =>
                    setTimeout(r, 20)
                  );
                }

                send({
                  kind: "logs",
                  entries: Array.from(
                    { length: 500 },
                    (_, i) =>
                      entry("system", "load-test", {
                        n: b * 500 + i,
                      })
                  ),
                });

                await new Promise((r) =>
                  setTimeout(r, 10)
                );
              }
            } finally {
              stressing = false;
            }
          })();
        } else if (msg.kind === "command") {
          const result = await run(msg);

          log(
            result.ok ? "system" : "error",
            result.summary,
            { intent: msg.intent }
          );

          send({
            kind: "receipt",
            ...result,
          });

          broadcast({
            kind: "devices",
            devices,
          });
        }
      })
      .catch(() => {
        ws.close(4003, "rejected");
      });
  });

  ws.on("close", () => {
    clearTimeout(timer);
    clients.delete(ws);
  });
});

setInterval(() => {
  void refresh();
}, 5000);

server.listen(port, bind, () => {
  console.log(
    `A Dark Web on https://localhost:${port} (bound ${bind})`
  );
});
