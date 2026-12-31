
"use client";

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { UIEvent } from "react";

import { useStore } from "./store/useStore";
import type { LogCategory } from "./types/system";

const ROW_HEIGHT = 18;
const VIEW_HEIGHT = 480;
const BUFFER_ROWS = 10;

type FilterValue = "all" | LogCategory;

const FILTERS: FilterValue[] = [
  "all",
  "voice",
  "system",
  "security",
  "error",
];

function Terminal() {
  // Get logs from global store.
  const logs = useStore(
    (state) => state.frozen ?? state.logs
  );

  // Filter state.
  const [filter, setFilter] =
    useState<FilterValue>("all");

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

    return logs.filter(
      (log) => log.category === filter
    );
  }, [logs, filter]);

  // Automatically follow latest logs.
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
      Math.max(0, displayedLogs.length - 1)
    ) - 5
  );

  const visibleCount =
    Math.ceil(VIEW_HEIGHT / ROW_HEIGHT) + BUFFER_ROWS;

  const visibleLogs = displayedLogs.slice(
    firstRow,
    firstRow + visibleCount
  );

  // Calculate spacer heights.
  const topSpacerHeight = firstRow * ROW_HEIGHT;

  const bottomSpacerHeight =
    Math.max(
      0,
      displayedLogs.length - firstRow - visibleLogs.length
    ) * ROW_HEIGHT;

  // Clear terminal logs.
  const clearLogs = () => {
    useStore.setState((state) => ({
      logs: [],
      frozen: state.frozen !== null
        ? []
        : null,
    }));

    setScrollTop(0);
    followRef.current = true;

    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  };

  // Handle scrolling.
  const handleScroll = (
    event: UIEvent<HTMLDivElement>
  ) => {
    const element = event.currentTarget;

    const distanceFromBottom =
      element.scrollHeight -
      element.scrollTop -
      element.clientHeight;

    // Follow logs only when near the bottom.
    followRef.current =
      distanceFromBottom <= ROW_HEIGHT * 2;

    // Update virtual scrolling position.
    setScrollTop(element.scrollTop);
  };

  // Render terminal.
  return (
    <div className="flex flex-col w-full gap-2">
      {/* Terminal controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setFilter(item);
                setScrollTop(0);

                if (containerRef.current) {
                  containerRef.current.scrollTop = 0;
                }

                followRef.current = true;
              }}
              className={`px-2 py-1 text-xs rounded ${
                filter === item
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-300"
              }`}
            >
              {item.toUpperCase()}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={clearLogs}
          className="px-3 py-1 text-xs rounded bg-red-600 text-white"
        >
          Clear Logs
        </button>
      </div>

      {/* Terminal output */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="w-full overflow-y-auto overflow-x-auto rounded bg-black text-green-400 font-mono text-xs"
        style={{
          height: VIEW_HEIGHT,
          overflowAnchor: "none",
        }}
      >
        {/* Top virtual spacer */}
        <div
          style={{
            height: topSpacerHeight,
          }}
        />

        {/* Visible logs */}
        {visibleLogs.map((log, index) => (
          <div
            key={firstRow + index}
            style={{
              height: ROW_HEIGHT,
              lineHeight: `${ROW_HEIGHT}px`,
              whiteSpace: "pre",
            }}
          >
            {JSON.stringify(log)}
          </div>
        ))}

        {/* Bottom virtual spacer */}
        <div
          style={{
            height: bottomSpacerHeight,
          }}
        />
      </div>
    </div>
  );
}

export default memo(Terminal);
