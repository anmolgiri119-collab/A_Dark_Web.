"use client";
import PasskeyAuth from './PasskeyAuth'
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Terminal from "../components/Terminal";
import VoiceVisualizer from "../components/VoiceVisualizer";
import { useEncryptedSocket } from "../hooks/useEncryptedSocket";
import { useVoiceCommand } from "../hooks/useVoiceCommand";
import { useStore } from "../store/useStore";
import type { LogCategory } from "../types/system";

const SecurityGate = dynamic(() => import("../components/security/SecurityGate"), { ssr: false });

function Bar({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex-1 text-xs">
      <div className="flex justify-between mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="text-cyan-400 font-mono">{value !== null ? `${value}%` : "n/a"}</span>
      </div>
      <div className="h-1.5 rounded bg-slate-800">
        <div className="h-full bg-cyan-500 rounded" style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const devices = useStore(s => s.devices);
  const voice = useStore(s => s.voice);
  const { connect, disconnect, send } = useEncryptedSocket();

  const [token, setToken] = useState("");
  const [command, setCommand] = useState("");
  const [inspect, setInspect] = useState<string | null>(null);

  const panel = useRef<HTMLElement>(null);
  const showLogs = useCallback(() => panel.current?.scrollIntoView({ behavior: "smooth" }), [panel]);
  const { listen, execute, analyser } = useVoiceCommand();
  const secure = conn === "secure";

  const exportLogs = () => {
    const { frozen, logs } = useStore.getState();
    const url = URL.createObjectURL(new Blob([JSON.stringify(logs, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "adw-stream.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const dock: [string, () => void][] = [
    ["Quick actions: status", () => execute("Quick actions: status")],
    ["Encryption", () => useStore.getState().toggleEncryption()],
    ["Export events", exportLogs],
    ["🎤 Microphone", () => void listen()],
    ["paused ? 'Resume stream' : 'Pause stream'", () => send({ kind: "command", intent: { type: conn === "paused" ? "unlock" : "lock" }})],
    ["Run load test", () => send({ kind: "command", intent: { type: "inspect", payload: { id: "" } }})],
    ["Lock session", () => send({ kind: "command", intent: { type: "lock" }})],
  ];

  return (
    <PasskeyAuth />
    <main className="mx-auto max-w-[1440px] p-4 space-y-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl text-cyan-400 font-bold">
          <span className="mr-2 inline-block {width:10,height:10,rx:2} fill-primary" />
          A DARK WEB
        </h1>
        <span role="status" className="rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
          secure ? "border-emerald-500 text-emerald-400 bg-emerald-500/10 motion-safe:animate-pulse" : "border-amber-500/60 text-amber-400 bg-amber-500/10"
        >
          {secure ? "ENCRYPTED LOCAL HOST" : "SESSION LOCKED"}
        </span>
        <span className="text-sm font-mono text-slate-400">
          {secure ? (
            <button className="btn flex items-center gap-1.5" onClick={() => { send({ kind: "command", intent: { type: conn === "paused" ? "unlock" : "lock" }}); setToken(""); }}>
              <Lock className="w-3.5 h-3.5" />
              {conn === "paused" ? "Unlock session" : "Lock session"}
            </button>
          ) : (
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); connect(token); setToken(""); }}>
              <input type="password" required placeholder="Session token" value={token} onChange={e => setToken(e.target.value)} className="btn w-full sm:w-64" />
              <button type="submit" className="btn bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30">Connect</button>
            </form>
          )}
        </span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-lg flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              Private connected devices
            </h2>
            <MoreHorizontal className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-xs text-slate-400">Unlock the session to see your devices.</p>
          <div className="space-y-3">
            {conn !== "gate" && devices.map((d) => (
              <article key={d.id} className="rounded-lg border border-slate-700/50 bg-white/5 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-mono text-sm font-medium">
                    <span className={`w-2 h-2 rounded-full ${d.online && !d.locked ? "bg-emerald-500 animate-pulse" : "bg-slate-600"}`} />
                    <span>{d.name}</span>
                  </div>
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">TLS 1.3</span>
                </div>
                {d.locked ? (
                  <p className="text-xs text-amber-400">Locked</p>
                ) : !d.online ? (
                  <p className="text-xs text-slate-500">Offline</p>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <Bar label="CPU" value={d.cpu} />
                    <Bar label="RAM" value={d.ram} />
                    <div className="flex justify-between pt-1 font-mono text-[11px] text-slate-400">
                      <span>Latency: {d.latencyMs ? `${d.latencyMs}ms` : "n/a"}</span>
                      <button className="text-cyan-400 hover:underline" onClick={() => send({ kind: "command", intent: { type: d.locked ? "unlock" : "lock", target: d.id }})}>
                        {d.locked ? "Unlock" : "Lock"}
                      </button>
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-1 pt-1 opacity-60 hover:opacity-100 transition-opacity">
                  <button className="btn text-[11px]" onClick={() => send({ kind: "command", intent: { type: "ping", target: d.id }})}>Ping</button>
                  <button className="btn text-[11px]" onClick={() => setInspect(inspect === d.id ? null : d.id)}>Inspect</button>
                  <button className="btn text-[11px]" onClick={() => send({ kind: "command", intent: { type: "stress", target: d.id }})}>Stress CPU</button>
                </div>
                {inspect === d.id && <pre className="p-2 bg-black/40 rounded font-mono text-[11px] text-slate-300 overflow-x-auto border border-white/5">{JSON.stringify(d, null, 2)}</pre>}
              </article>
            ))}
          </div>
        </section>

        <section className="card flex flex-col justify-between py-6 min-h-[340px]">
          <VoiceVisualizer analyser={voice.analyserRef.current} />
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (command.trim()) { execute(command); setCommand(""); }}}>
            <input type="text" value={command} onChange={(e) => setCommand(e.target.value)} placeholder="Type a command (e.g., 'status')..." className="btn flex-1" />
            <button type="submit" className="btn bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30">Run</button>
          </form>
          <div className="flex flex-wrap gap-2 pt-2 text-xs">
            {["Check server status", "Lock all nodes", "Ping workstation"].map(prompt => (
              <button key={prompt} className="btn text-slate-400 hover:text-slate-200" onClick={() => execute(prompt)}>"{prompt}"</button>
            ))}
          </div>
        </section>

        <section ref={panel} className="card flex flex-col h-[340px]">
          <Terminal />
          <nav aria-label="Control dock" className="flex flex-wrap gap-2 pt-2 border-t border-slate-700/40">
            {dock.map(([label, run]) => (
              <button key={label} className="btn text-xs" onClick={run}>{label}</button>
            ))}
          </nav>
        </section>
      </div>

      {conn === "gate" && <SecurityGate />}
    </main>
  );
}
