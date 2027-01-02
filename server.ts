
"use client";

import { useCallback, useState } from "react";

import { useStore } from "./useStore";
import { useEncryptedSocket } from "./useEncryptedSocket";
import { useVoiceCommand } from "./useVoiceCommand";

export default function Page() {
  const { connect, disconnect, send } = useEncryptedSocket();

  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [phrase, setPhrase] = useState("");
  const [command, setCommand] = useState("");
  const [showLogs, setShowLogs] = useState(true);

  const conn = useStore((state) => state.conn);
  const devices = useStore((state) => state.devices);
  const logs = useStore((state) => state.logs);
  const notice = useStore((state) => state.notice);
  const gateError = useStore((state) => state.gateError);
  const voice = useStore((state) => state.voice);

  const onShowLogs = useCallback(() => {
    setShowLogs(true);
  }, []);

  const { listen, execute } = useVoiceCommand(
    send,
    onShowLogs
  );

  const handleConnect = () => {
    if (token.trim().length < 32) {
      alert("Enter your valid ADW_TOKEN.");
      return;
    }

    connect(token.trim());
  };

  const handleUnlock = () => {
    if (password.length < 12) {
      alert("Password must contain at least 12 characters.");
      return;
    }

    send({
      kind: "unlock",
      password,
      phrase,
    });
  };

  const handleCommand = () => {
    if (!command.trim()) return;

    execute(command.trim());
    setCommand("");
  };

  return (
    <main className="min-h-screen bg-slate-950 p-5 text-white">
      <div className="mx-auto max-w-6xl space-y-6">

        <header className="border-b border-cyan-900 pb-5">
          <h1 className="text-3xl font-bold text-cyan-400">
            A DARK WEB
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Device Management Dashboard
          </p>
        </header>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="text-xl font-semibold">
            Secure Connection
          </h2>

          <p className="mt-2 text-sm text-cyan-400">
            Connection: {conn.toUpperCase()}
          </p>

          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="ADW_TOKEN"
            className="mt-4 w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
          />

          <button
            onClick={handleConnect}
            className="mt-3 rounded-lg bg-cyan-700 px-5 py-3 font-semibold"
          >
            Connect Securely
          </button>

          {conn === "gate" && (
            <div className="mt-5 space-y-3">
              <h3 className="font-semibold">Unlock Session</h3>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="ADW_PASSWORD"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
              />

              <input
                type="password"
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                placeholder="ADW_PHRASE (if configured)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
              />

              <button
                onClick={handleUnlock}
                className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold"
              >
                Unlock Session
              </button>
            </div>
          )}

          {conn === "secure" && (
            <button
              onClick={disconnect}
              className="mt-4 rounded-lg bg-red-700 px-5 py-3 font-semibold"
            >
              Disconnect Session
            </button>
          )}

          {gateError && (
            <p className="mt-3 text-sm text-red-400">
              {gateError}
            </p>
          )}

          <p className="mt-3 text-sm text-slate-400">
            {notice}
          </p>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">
              Voice Command
            </h2>

            <span className="text-sm text-cyan-400">
              {voice}
            </span>
          </div>

          <button
            onClick={listen}
            disabled={conn !== "secure"}
            className="mt-4 rounded-lg bg-cyan-700 px-5 py-3 font-semibold disabled:opacity-40"
          >
            {voice === "LISTENING" ? "Stop Listening" : "Start Voice"}
          </button>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCommand();
              }}
              placeholder="Type a command, e.g. check status"
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 p-3"
            />

            <button
              onClick={handleCommand}
              disabled={conn !== "secure"}
              className="rounded-lg bg-indigo-700 px-5 py-3 font-semibold disabled:opacity-40"
            >
              Send Command
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Voice recognition works only if your browser supports on-device speech recognition.
          </p>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-cyan-400">
              Connected Devices
            </h2>

            <button
              onClick={() => execute("status")}
              disabled={conn !== "secure"}
              className="rounded-lg bg-slate-700 px-3 py-2 text-sm disabled:opacity-40"
            >
              Refresh Status
            </button>
          </div>

          {devices.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              No device information received yet.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {devices.map((device) => (
                <div
                  key={device.id}
                  className="rounded-lg border border-slate-700 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">
                        {device.name}
                      </h3>
                      <p className="text-xs text-slate-400">
                        {device.host}:{device.port}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className={device.online ? "text-emerald-400" : "text-red-400"}>
                        {device.online ? "ONLINE" : "OFFLINE"}
                      </p>
                      <p className="text-xs text-slate-400">
                        {device.locked ? "Locked" : "Unlocked"}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-slate-400">
                    Latency: {device.latencyMs ?? "N/A"} ms
                  </p>

                  <button
                    onClick={() =>
                      send({
                        kind: "command",
                        intent: {
                          type: device.locked ? "unlock" : "lock",
                          deviceId: device.id,
                        },
                      })
                    }
                    disabled={conn !== "secure"}
                    className="mt-3 rounded-lg bg-slate-700 px-4 py-2 text-sm disabled:opacity-40"
                  >
                    {device.locked ? "Unlock Node" : "Lock Node"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-cyan-400">
              System Logs
            </h2>

            <button
              onClick={() => setShowLogs((value) => !value)}
              className="rounded-lg bg-slate-700 px-3 py-2 text-sm"
            >
              {showLogs ? "Hide Logs" : "Show Logs"}
            </button>
          </div>

          {showLogs && (
            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {logs.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No logs received yet.
                </p>
              ) : (
                logs.slice(-100).reverse().map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg bg-slate-950 p-3 text-sm"
                  >
                    <span className="text-cyan-400">
                      {log.category.toUpperCase()}
                    </span>
                    <p className="mt-1">{log.message}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {new Date(log.at).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
