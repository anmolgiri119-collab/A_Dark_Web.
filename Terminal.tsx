
"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store/useStore";
import type { LogCategory } from "../types/system";

const ROW_HEIGHT = 18;
const VIEW_HEIGHT = 480;
const BUFFER_ROWS = 10;

const FILTERS = [
  "all",
  "voice",
  "system",
  "security",
  "error",
] as const;

type FilterValue = "all" | LogCategory;

function Terminal() {
  // Read terminal logs from the global store.
  const logs = useStore((state) => state.frozen ?? state.logs);

  // Terminal filter state.
  const [filter, setFilter] = useState<FilterValue>("all");

  // Virtual scrolling state.
  const [scrollTop, setScrollTop] = useState(0);

  // References.
  const containerRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);

  // Filter logs.
  const displayedLogs = useMemo(() => {
    if (filter === "all") {
      return logs;
    }

    return logs.filter((log) => log.category === filter);
  }, [logs, filter]);

  // Automatically scroll to the latest log.
  useEffect(() => {
    const animationId = requestAnimationFrame(() => {
      const container = containerRef.current;

      if (followRef.current && container) {
        container.scrollTop = container.scrollHeight;
      }
    });

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [displayedLogs]);

  // Calculate visible rows.
  const firstRow = Math.max(
    0,
    Math.min(
      Math.floor(scrollTop / ROW_HEIGHT),
      displayedLogs.length - 1
    ) - 5
  );

  const visibleCount =
    Math.ceil(VIEW_HEIGHT / ROW_HEIGHT) + BUFFER_ROWS;

  const visibleLogs = displayedLogs.slice(
    firstRow,
    firstRow + visibleCount
  );

  // Clear terminal logs.
  const clearLogs = () => {
    useStore.setState((state) => ({
      logs: [],
      frozen: state.frozen ? [] : null,
    }));

    setScrollTop(0);

    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  };

  // Handle scrolling.
  const handleScroll = (
    event: React.UIEvent<HTMLDivElement>
  ) => {
    const element = event.currentTarget;

    const distanceFromBottom =
      element.scrollHeight -
      element.scrollTop -
      element.clientHeight;

    followRef.current =
      distanceFromBottom < ROW_HEIGHT * 2;

    setScrollTop(element.scrollTop);
  };

  return (
    <>
      <h2 className="font-semibold">
        Real-time event stream
      </h2>

      {/* Filter controls */}
      <div className="flex flex-wrap gap-1">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            className={`btn capitalize ${
              filter === item
                ? "text-cyan-400"
                : ""
            }`}
            onClick={() =>
              setFilter(item as FilterValue)
            }
          >
            {item === "error" ? "errors" : item}
          </button>
        ))}

        <button
          type="button"
          className="btn"
          onClick={clearLogs}
        >
          Clear
        </button>
      </div>

      {/* Terminal output */}
      <div
        ref={containerRef}
        style={{ height: VIEW_HEIGHT }}
        className="overflow-auto rounded-lg bg-black/40 px-3 font-mono text-xs"
        onScroll={handleScroll}
        role="log"
        aria-label="Real-time terminal event stream"
        aria-live="off"
      >
        {/* Virtual scrolling container */}
        <div
          style={{
            height: displayedLogs.length * ROW_HEIGHT,
            position: "relative",
          }}
        >
          {visibleLogs.map((log, index) => {
            const logText =
              JSON.stringify({
                type: log.category,
                message: log.message,
                ...log.data,
              }) ?? "";

            const isError =
              log.category === "error";

            return (
              <div
                key={log.id}
                title={logText}
                style={{
                  position: "absolute",
                  top:
                    (firstRow + index) *
                    ROW_HEIGHT,
                  height: ROW_HEIGHT,
                  lineHeight: `${ROW_HEIGHT}px`,
                  left: 0,
                  right: 0,
                }}
                className={`w-full truncate ${
                  isError
                    ? "text-rose-400"
                    : "text-slate-300"
                }`}
              >
                [{new Date(log.at).toLocaleTimeString(
                  "en-GB"
                )}]
                {" "}
                {logText}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

export default memo(Terminal);
