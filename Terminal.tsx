"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store/useStore";
import type { LogCategory } from "../types/system";

const ROW = 18, VIEW = 480;
const FILTERS = ["all", "voice", "system", "security"];

export default memo(function Terminal() {
  const logs = useStore(s => s.frozen ?? s.logs);
  const [filter, setFilter] = useState("all");
  const [top, setTop] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => filter === "all" ? logs : logs.filter(l => l.category === filter), [logs, filter]);

  useEffect(() => {
    let id: number;
    const loop = () => {
      if (following) box.current?.scrollTo({ top: 9999, behavior: "auto" });
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [shown]);

  const first = Math.max(0, Math.min(Math.floor(top / 20), Math.max(0, shown.length - ROW)));

  return (
    <>
      <h2 className="font-semibold">Real-time Logs</h2>
      <div className="flex flex-wrap gap-1">
        {FILTERS.map(f => (
          <button
            key={f}
            aria-label={`Filter by ${f}`}
            className="btn"
            style={{
              borderColor: filter === f ? "#8b5cf6" : undefined,
              color: filter === f ? "#a855f7" : undefined,
            }}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>
      <div
        ref={box}
        style={{ height: VIEW, overflowY: "auto" }}
        onScroll={e => {
          const el = e.currentTarget;
          const idx = Math.max(0, Math.floor(el.scrollTop / 20));
          setTop(idx);
        }}
      >
        <div style={{ height: shown.length * ROW, position: "relative" }}>
          {shown.slice(first, first + Math.ceil(VIEW / ROW) + 1).map(l => {
            const text = JSON.stringify(l, null, 2);
            return (
              <div
                key={l.id}
                title={text}
                style={{ top: shown.indexOf(l) * ROW, height: ROW, position: "absolute" }}
                className="w-full truncate text-slate-400 font-mono text-xs hover:bg-slate-800/40 p-2"
              >
                {l.message}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
});
