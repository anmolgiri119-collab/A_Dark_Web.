"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseIntent } from "../lib/intents";
import { useStore } from "../store/useStore";
import type { ClientMessage, VoiceIntent } from "../types/system";

export function useVoiceCommand(send: (m: ClientMessage) => void, onShowLogs: () => void) {
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const rec = useRef<any>(null); // Web Speech API has no standard TS types
  const audio = useRef<{ ctx: AudioContext; stream: MediaStream } | null>(null);

  const stopAudio = useCallback(() => {
    audio.current?.stream.getTracks().forEach(t => t.stop());
    void audio.current?.ctx.close();
    audio.current = null; setAnalyser(null);
  }, []);

  const execute = useCallback((text: string) => {
    const { conn, addLog } = useStore.getState();
    useStore.setState({ voice: "PROCESSING" });
    const intent: VoiceIntent | null = parseIntent(text);
    const fail = (notice: string) => { useStore.setState({ voice: "IDLE", notice }); addLog({ category: "error", message: notice }); };
    if (conn !== "secure") return fail("Unlock the session first");
    if (!intent) return fail(`Not a known command: “${text}”`);
    addLog({ category: "voice", message: text });
    if (intent.type === "voiceLock") { send({ kind: "lock" }); useStore.setState({ voice: "IDLE" }); return; }
    if (intent.type === "showLogs") { onShowLogs(); useStore.setState({ voice: "IDLE" }); return; }
    if (intent.type === "lockAll" && !window.confirm("Lock all nodes?")) return void useStore.setState({ voice: "IDLE" });
    useStore.setState({ voice: "EXECUTING" });
    send({ kind: "command", intent });
  }, [send, onShowLogs]);

  const listen = useCallback(async () => {
    if (rec.current) return rec.current.stop();
    const w = window as any;
    const Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    // Refuse cloud recognition: many browsers send audio to a vendor server.
    if (!Speech || !("processLocally" in Speech.prototype))
      return useStore.setState({ notice: "No on-device speech here. Type a command instead." });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext(), node = ctx.createAnalyser();
      node.fftSize = 256; ctx.createMediaStreamSource(stream).connect(node);
      audio.current = { ctx, stream }; setAnalyser(node);
      const r = new Speech();
      r.lang = "en-US"; r.processLocally = true;
      r.onresult = (e: any) => execute(e.results[0][0].transcript);
      r.onerror = (e: any) => useStore.setState({ notice: `Voice error: ${e.error}. You can type instead.` });
      r.onend = () => { rec.current = null; stopAudio(); if (useStore.getState().voice === "LISTENING") useStore.setState({ voice: "IDLE" }); };
      rec.current = r; r.start();
      useStore.setState({ voice: "LISTENING", notice: "Speak a command" });
    } catch { stopAudio(); useStore.setState({ notice: "Microphone unavailable. Check browser permission." }); }
  }, [execute, stopAudio]);

  useEffect(() => () => { rec.current?.abort(); stopAudio(); }, [stopAudio]);
  return { listen, execute, analyser };
}
