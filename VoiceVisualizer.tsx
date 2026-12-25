"use client";
import { useEffect, useRef } from "react";

export default function VoiceVisualizer({ analyser, label, notice, onClick }: { analyser: AnalyserNode | null; label: string; notice: string; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g) return;
    const bins = new Uint8Array(128);
    let frame = 0;
    const draw = () => {
      analyser?.getByteFrequencyData(bins);
      g.clearRect(0, 0, 640, 640);
      const grad = g.createLinearGradient(0, 0, 640, 640);
      grad.addColorStop(0, "#10B981"); grad.addColorStop(1, "#06B6D4");
      g.strokeStyle = grad; g.shadowColor = "#06B6D4"; g.shadowBlur = 30;
      g.lineWidth = 8; g.beginPath(); g.arc(320, 320, 230, 0, Math.PI * 2); g.stroke();
      g.shadowBlur = 0; g.lineWidth = 4;
      for (let i = 0; i < 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        const len = 8 + (analyser ? (bins[(i < 80 ? i : 159 - i) % 64] / 255) * 60 : 0);
        g.beginPath();
        g.moveTo(320 + Math.cos(a) * 244, 320 + Math.sin(a) * 244);
        g.lineTo(320 + Math.cos(a) * (244 + len), 320 + Math.sin(a) * (244 + len));
        g.stroke();
      }
      if (analyser) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [analyser]);
  return (
    <button onClick={onClick} aria-label="Toggle voice command" className="relative mx-auto block w-full max-w-80 aspect-square rounded-full focus-visible:outline-2 outline-cyan-400">
      <canvas ref={ref} width={640} height={640} className="size-full" />
      <span className="absolute inset-0 flex flex-col items-center justify-center px-14" aria-live="polite">
        <strong className="text-2xl">{label}</strong><span className="text-sm text-slate-400">{notice}</span>
      </span>
    </button>
  );
}
