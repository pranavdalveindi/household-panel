"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";

const INTERVALS = [
  { value: "0", label: "Off" },
  { value: "10", label: "10 secs" },
  { value: "30", label: "30 secs" },
  { value: "60", label: "1 min" },
];

const CHANGE_EVENT = "hp-refresh-interval";

function subscribe(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
}

type RefreshControlProps = {
  /** Identifies the page; each page remembers its own interval. */
  id: string;
  /**
   * Reloads the data. When `silent` is true (auto-refresh), keep the current
   * data on screen and reject on failure instead of showing a page error.
   */
  onRefresh: (silent: boolean) => Promise<void>;
  loading: boolean;
  /** Holds auto-refresh, e.g. while the user has unsaved edits. */
  paused?: boolean;
  label?: string;
};

export function RefreshControl({
  id,
  onRefresh,
  loading,
  paused = false,
  label = "Refresh",
}: RefreshControlProps) {
  const storageKey = `hp_refresh_interval:${id}`;
  const stored = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(storageKey) ?? "0",
    () => "0"
  );
  const interval = INTERVALS.some((o) => o.value === stored) ? stored : "0";

  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const latest = useRef({ onRefresh, blocked: loading || paused });
  useEffect(() => {
    latest.current = { onRefresh, blocked: loading || paused };
  });

  // Chained timeouts, so a slow request never overlaps the next one. A manual
  // refresh or initial load restarts the countdown because `loading` changes.
  useEffect(() => {
    const seconds = Number(interval);
    if (!seconds || loading) return;

    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    const tick = async () => {
      if (!document.hidden && !latest.current.blocked) {
        setRefreshing(true);
        try {
          await latest.current.onRefresh(true);
          setFailed(false);
        } catch (err) {
          console.warn("Auto-refresh failed:", err);
          setFailed(true);
        } finally {
          setRefreshing(false);
        }
      }
      if (!stopped) timer = setTimeout(tick, seconds * 1000);
    };

    timer = setTimeout(tick, seconds * 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [interval, loading]);

  const handleIntervalChange = useCallback(
    (value: string) => {
      localStorage.setItem(storageKey, value);
      window.dispatchEvent(new Event(CHANGE_EVENT));
      setFailed(false);
    },
    [storageKey]
  );

  return (
    <div className="inline-flex shrink-0 items-center self-start rounded-lg border bg-card text-xs font-medium text-card-foreground shadow-sm sm:self-auto">
      <button
        type="button"
        onClick={() => {
          setFailed(false);
          void onRefresh(false);
        }}
        disabled={loading}
        className="inline-flex h-8 items-center gap-1.5 rounded-l-lg px-3 transition-colors hover:bg-muted disabled:opacity-50"
      >
        <RefreshCw className={`size-3.5 ${loading || refreshing ? "animate-spin" : ""}`} />
        {label}
      </button>
      <select
        aria-label="Auto-refresh interval"
        title={paused && interval !== "0" ? "Auto-refresh is paused while you edit" : "Auto-refresh interval"}
        value={interval}
        onChange={(e) => handleIntervalChange(e.target.value)}
        className="h-8 cursor-pointer rounded-r-lg border-l bg-card px-2 text-card-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        {INTERVALS.map((option) => (
          <option key={option.value} value={option.value} className="bg-card text-card-foreground">
            {option.label}
          </option>
        ))}
      </select>
      {failed && interval !== "0" && (
        <span
          role="status"
          title="The last auto-refresh failed. Showing earlier data; it will try again."
          className="inline-flex items-center px-2 text-amber-600 dark:text-amber-400"
        >
          <TriangleAlert className="size-3.5" />
          <span className="sr-only">Last auto-refresh failed. Showing earlier data.</span>
        </span>
      )}
    </div>
  );
}
