"use client";
import { useEffect, useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import type { ClientMessage } from "../../types/system";

/* Password and passphrase are checked by the server. Face presence is a local convenience check only. No fingerprint. */
export default function SecurityGate({ send, cancel }: { send: (m: ClientMessage) => void; cancel: () => void }) {
  const error = useStore(s => s.gateError);
  const [password, setPassword] = useState(""), [phrase, setPhrase] = useState("");
  const [face, setFace] = useState<"todo" | "scanning" | "seen" | "unavailable" | "failed">("todo");
  const [voiceNote, setVoiceNote] = useState("");
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), alive = useRef(true);
  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; };
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); }; }, []);

  async function scan() {
    const Detector = (window as any).FaceDetector;
    if (!Detector) return setFace("unavailable");
    setFace("scanning");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: true });
      if (!alive.current) return stop();
      video.current!.srcObject = stream.current; await video.current!.play();
      const detector = new Detector(), xs: number[] = [];
      for (let i = 0; i < 20 && alive.current; i++) {
        const faces = await detector.detect(video.current);
        if (faces.length === 1) xs.push(faces[0].boundingBox.x);
        await new Promise(r => setTimeout(r, 200));
      }
      // Presence plus slight movement. This is not identity or anti-spoofing.
      setFace(xs.length >= 10 && Math.max(...xs) - Math.min(...xs) > 4 ? "seen" : "failed");
    } catch { setFace("failed"); }
    stop();
  }
  function speak() {
    const w = window as any, Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Speech || !("processLocally" in Speech.prototype)) return setVoiceNote("No on-device speech here. Type the passphrase.");
    const r = new Speech(); r.lang = "en-US"; r.processLocally = true;
    r.onresult = (e: any) => { setPhrase(e.results[0][0].transcript); setVoiceNote("Passphrase captured"); };
    r.onerror = () => setVoiceNote("Didn’t catch that. Try again or type it.");
    r.start(); setVoiceNote("Listening…");
  }
  const faceOk = face === "seen" || face === "unavailable";
  return (
    <div role="dialog" aria-modal="true" aria-label="Security lock" className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-4 overflow-auto">
      <form className="card w-full max-w-sm space-y-3" onSubmit={e => { e.preventDefault(); send({ kind: "unlock", password, phrase }); setPassword(""); setPhrase(""); }}>
        <h2 className="text-lg font-semibold">Session locked</h2>
        <video ref={video} muted playsInline className={face === "scanning" ? "w-full rounded-lg" : "hidden"} />
        <button type="button" className="btn w-full" disabled={face === "scanning"} onClick={scan}>Scan face (camera stays on this device)</button>
        <p className="text-xs text-slate-400" aria-live="polite">{{ todo: "Not scanned yet", scanning: "Move your head slightly", seen: "Face detected", unavailable: "Face detection isn’t supported here, so this step is skipped", failed: "No single moving face found. Try again." }[face]}</p>
        <button type="button" className="btn w-full" onClick={speak}>Speak passphrase</button>
        <input type="password" value={phrase} onChange={e => setPhrase(e.target.value)} placeholder="Passphrase (if set)" aria-label="Passphrase" className="btn w-full bg-transparent" />
        <p className="text-xs text-slate-400">{voiceNote}</p>
        <input type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" aria-label="Password" className="btn w-full bg-transparent" />
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        <div className="flex gap-2"><button className="btn flex-1" disabled={!faceOk}>Unlock</button><button type="button" className="btn" onClick={cancel}>Disconnect</button></div>
      </form>
    </div>
  );
}
