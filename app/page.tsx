"use client";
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
  return <div className="flex-1 text-xs text-slate-400">{label} {value === null ? "n/a" : `${value}%`}
    <div className="h-1.5 rounded bg-slate-800"><div className="h-full rounded bg-emerald-500" style={{ width: `${value ?? 0}%` }} /></div></div>;
}

export default function Dashboard() {
  const devices = useStore(s => s.devices), conn = useStore(s => s.conn), latency = useStore(s => s.latency);
  const voice = useStore(s => s.voice), notice = useStore(s => s.notice), paused = useStore(s => s.frozen !== null);
  const { connect, disconnect, send } = useEncryptedSocket();
  const [token, setToken] = useState("");
  const [command, setCommand] = useState("");
  const [inspect, setInspect] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const showLogs = useCallback(() => panel.current?.scrollIntoView({ behavior: "smooth" }), []);
  const { listen, execute, analyser } = useVoiceCommand(send, showLogs);
  const secure = conn === "secure";
  const exportLogs = () => {
    const { frozen, logs } = useStore.getState();
    const url = URL.createObjectURL(new Blob([JSON.stringify(frozen ?? logs)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "a-dark-web-events.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const dock: [string, () => void][] = [
    ["Quick actions: status", () => execute("check server status")],
    ["Encryption", () => useStore.getState().addLog({ category: "security", message: "TLS 1.3 transport, AES-256-GCM payloads, HKDF session key" })],
    ["Export events", exportLogs],
    ["🎤 Microphone", () => void listen()],
    [paused ? "Resume stream" : "Pause stream", () => useStore.setState(s => ({ frozen: s.frozen ? null : s.logs }))],
    ["Run load test", () => send({ kind: "stress" })],
    ["Lock session", () => send({ kind: "lock" })],
  ];

  return (
    <main className="mx-auto max-w-[1440px] p-4 space-y-4">
      <header className="card flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold"><span className="text-cyan-400">A</span> DARK WEB</h1>
        <span role="status" className={`rounded-lg border px-4 py-1.5 text-sm ${secure ? "border-emerald-500 text-emerald-400" : "border-slate-600 text-slate-400"}`}>
          <span className={`mr-2 inline-block size-2 rounded-full bg-current ${secure ? "motion-safe:animate-pulse" : ""}`} />
          {secure ? "ENCRYPTED LOCAL HOST" : conn === "connecting" ? "CONNECTING" : "SESSION LOCKED"}
        </span>
        <span className="text-sm">WebSocket latency <b className="text-emerald-400">{latency === null ? "—" : `${latency}ms`}</b>{secure && <span className="ml-3 text-cyan-400">🔒 TLS 1.3</span>}</span>
        {secure ? <button className="btn" onClick={disconnect}>Lock session</button> : (
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); connect(token); setToken(""); }}>
            <input type="password" required minLength={32} value={token} onChange={e => setToken(e.target.value)} placeholder="Pairing token" aria-label="Pairing token" className="btn bg-transparent" />
            <button className="btn">Unlock session</button>
          </form>)}
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.05fr_1fr]">
        <section className="card space-y-3">
          <h2 className="font-semibold">Private connected devices</h2>
          {!devices.length && <p className="text-sm text-slate-400">Unlock the session to see your devices.</p>}
          {devices.map(d => (
            <article key={d.id} className="rounded-lg border border-slate-700/50 bg-white/5 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${d.online && !d.locked ? "bg-emerald-500" : "bg-slate-600"}`} />
                <h3 className="flex-1">{d.name}</h3>
                <span className="text-xs text-slate-400">{d.locked ? "Locked" : d.online ? `Online ${d.latencyMs}ms` : "Offline"}</span>
              </div>
              <div className="flex gap-4"><Bar label="CPU" value={d.cpu} /><Bar label="RAM" value={d.ram} /></div>
              <div className="flex gap-2">
                <button className="btn" disabled={d.locked} onClick={() => send({ kind: "command", intent: { type: "ping", deviceId: d.id } })}>Ping</button>
                <button className="btn" onClick={() => setInspect(inspect === d.id ? null : d.id)}>Inspect</button>
                <button className="btn" onClick={() => send({ kind: "command", intent: { type: d.locked ? "unlock" : "lock", deviceId: d.id } })}>{d.locked ? "Unlock" : "Lock"}</button>
              </div>
              {inspect === d.id && <p className="font-mono text-xs text-slate-400">{d.host}:{d.port}</p>}
            </article>))}
        </section>

        <section className="card flex flex-col justify-center gap-4 order-first lg:order-none">
          <VoiceVisualizer analyser={analyser} label={voice === "IDLE" ? "Tap to speak" : `${voice}`} notice={notice} onClick={listen} />
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (command.trim()) execute(command); setCommand(""); }}>
            <input value={command} onChange={e => setCommand(e.target.value)} placeholder="Or type: ping edge router" aria-label="Command" className="btn flex-1 bg-transparent" />
            <button className="btn">Run</button>
          </form>
          <div className="flex flex-wrap justify-center gap-2">
            {["Check server status", "Lock all nodes", "Show WebSocket logs", "Ping edge router"].map(c => <button key={c} className="btn" onClick={() => execute(c)}>{c}</button>)}
          </div>
        </section>

        <section ref={panel} className="card flex flex-col gap-3 min-w-0"><Terminal /></section>
      </div>
      <nav aria-label="Control dock" className="card flex flex-wrap justify-center gap-2">
        {dock.map(([label, run]) => <button key={label} className="btn" disabled={!secure} onClick={run}>{label}</button>)}
      </nav>
      {conn === "gate" && <SecurityGate send={send} cancel={disconnect} />}
    </main>
  );
}
