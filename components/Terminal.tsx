"use client";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store/useStore";
import type { LogCategory } from "../types/system";

const ROW = 18, VIEW = 480;
const FILTERS = ["all", "voice", "system", "security", "error"] as const;

function Terminal() {
  const logs = useStore(s => s.frozen ?? s.logs);
  const [filter, setFilter] = useState<"all" | LogCategory>("all");
  const [top, setTop] = useState(0);
  const box = useRef<HTMLDivElement>(null), follow = useRef(true);
  const shown = useMemo(() => filter === "all" ? logs : logs.filter(l => l.category === filter), [logs, filter]);
  useEffect(() => {
    const id = requestAnimationFrame(() => { if (follow.current && box.current) box.current.scrollTop = box.current.scrollHeight; });
    return () => cancelAnimationFrame(id);
  }, [shown]);
  const first = Math.max(0, Math.min(Math.floor(top / ROW), shown.length - 1) - 5);
  return (<>
    <h2 className="font-semibold">Real-time event stream</h2>
    <div className="flex flex-wrap gap-1">
      {FILTERS.map(f => <button key={f} aria-pressed={filter === f} className={`btn capitalize ${filter === f ? "text-cyan-400" : ""}`} onClick={() => setFilter(f)}>{f === "error" ? "errors" : f}</button>)}
      <button className="btn" onClick={() => useStore.setState(s => ({ logs: [], frozen: s.frozen ? [] : null }))}>Clear</button>
    </div>
    <div ref={box} style={{ height: VIEW }} className="overflow-auto rounded-lg bg-black/40 px-3 font-mono text-xs"
      onScroll={e => { const el = e.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < ROW * 2; setTop(el.scrollTop); }}>
      <div style={{ height: shown.length * ROW, position: "relative" }}>
        {shown.slice(first, first + Math.ceil(VIEW / ROW) + 10).map((l, i) => {
          const text = JSON.stringify({ type: l.category, message: l.message, ...l.data });
          return <div key={l.id} title={text} style={{ position: "absolute", top: (first + i) * ROW, height: ROW }}
            className={`w-full truncate ${l.category === "error" ? "text-rose-400" : "text-slate-300"}`}>[{new Date(l.at).toLocaleTimeString("en-GB")}] {text}</div>;
        })}
      </div>
    </div>
  </>);
}
export default memo(Terminal);
