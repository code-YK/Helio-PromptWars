"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { fetchStatus } from "@/lib/api";
import { getMode, setModeStore, useMode } from "@/lib/stores";
import type { DataMode, Status } from "@/lib/types";

const POLL_MS = 60_000;

interface DataCtx {
  status: Status | null;
  mode: DataMode;
  setMode: (m: DataMode) => void;
  refresh: () => Promise<void>;
  offline: boolean; // browser offline or the API unreachable; the last status is kept
  loading: boolean;
}

const Ctx = createContext<DataCtx | null>(null);

export function DataProvider({ initial, children }: { initial: Status | null; children: React.ReactNode }) {
  const mode = useMode();
  const [status, setStatus] = useState<Status | null>(initial);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const m = getMode();
    const id = ++seq.current;
    setLoading(true);
    try {
      const s = await fetchStatus(m);
      if (id === seq.current) {
        setStatus(s);
        setOffline(false);
      }
    } catch {
      if (id === seq.current) setOffline(true);
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, []);

  // reload whenever the mode changes (including ?mode= on first load), skipping a redundant first live fetch
  const first = useRef(true);
  useEffect(() => {
    const skip = first.current && mode === "live" && initial !== null;
    first.current = false;
    if (!skip) void load();
  }, [mode, initial, load]);

  // poll while the tab is visible
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const id = window.setInterval(tick, POLL_MS);
    const onVis = () => document.visibilityState === "visible" && tick();
    const onOffline = () => setOffline(true);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", tick);
    window.addEventListener("offline", onOffline);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", tick);
      window.removeEventListener("offline", onOffline);
    };
  }, [load]);

  const value = useMemo(
    () => ({ status, mode, setMode: setModeStore, refresh: load, offline, loading }),
    [status, mode, load, offline, loading],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useData outside DataProvider");
  return c;
}
