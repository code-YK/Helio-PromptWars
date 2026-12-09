"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useData } from "@/components/DataProvider";
import type { ScaleLetter } from "@/lib/types";

export interface NotifyPrefs {
  R: number; // minimum level, 0 = off
  S: number;
  G: number;
  system: boolean; // also use the browser Notification API
}

const KEY = "helio-notify";
const DEFAULT: NotifyPrefs = { R: 0, S: 0, G: 0, system: false };
const listeners = new Set<() => void>();
let cache: NotifyPrefs | null = null;
let raw: string | null = null;

function read(): NotifyPrefs {
  let r: string | null = null;
  try {
    r = localStorage.getItem(KEY);
  } catch {}
  if (cache && r === raw) return cache;
  raw = r;
  try {
    cache = { ...DEFAULT, ...(r ? JSON.parse(r) : {}) };
  } catch {
    cache = DEFAULT;
  }
  return cache!;
}

export function setPrefs(p: NotifyPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
  listeners.forEach((l) => l());
}

export function usePrefs(): NotifyPrefs {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => DEFAULT,
  );
}

const NOUN: Record<ScaleLetter, string> = { R: "radio blackout", S: "solar radiation storm", G: "geomagnetic storm" };

interface Toast {
  id: number;
  text: string;
}

/** While the tab is open, tells the viewer when NOAA's current level reaches their chosen minimum. Neutral wording only. */
export function Notifier() {
  const { status } = useData();
  const prefs = usePrefs();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  useEffect(() => {
    const cur = status?.scales?.current;
    if (!cur) return;
    const fresh: Toast[] = [];
    for (const k of ["R", "S", "G"] as const) {
      const min = prefs[k];
      const v = cur[k];
      const lvl = v?.level ?? 0;
      const memKey = `helio-notified-${status.data_mode}-${k}`;
      let last = 0;
      try {
        last = Number(sessionStorage.getItem(memKey) ?? 0);
      } catch {}
      if (!min || lvl < min) {
        if (last) sessionStorage.removeItem(memKey);
        continue;
      }
      if (lvl <= last) continue;
      try {
        sessionStorage.setItem(memKey, String(lvl));
      } catch {}
      const prefix = status.data_mode === "live" ? "" : `${status.mode_label}: `;
      const text = `${prefix}NOAA reports ${k}${lvl} (${v?.label}) ${NOUN[k]} conditions.`;
      fresh.push({ id: ++seq.current, text });
      if (prefs.system && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification("Helio", { body: text, tag: `helio-${k}` });
        } catch {}
      }
    }
    if (!fresh.length) return;
    // state follows an external event (a new NOAA status), so set it from a microtask
    queueMicrotask(() => setToasts((t) => [...t, ...fresh].slice(-3)));
  }, [status, prefs]);

  useEffect(() => {
    if (!toasts.length) return;
    const id = window.setTimeout(() => setToasts((t) => t.slice(1)), 12_000);
    return () => window.clearTimeout(id);
  }, [toasts]);

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-[55] flex w-[min(24rem,calc(100vw-6.5rem))] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto flex items-start gap-3 border border-line-strong bg-panel px-4 py-3" data-testid="toast">
          <span className="mt-[7px] inline-block h-[7px] w-[7px] shrink-0 rounded-full bg-solar" aria-hidden="true" />
          <p className="flex-1 text-[0.92rem] leading-snug">{t.text}</p>
          <button type="button" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-muted hover:text-text" aria-label="Dismiss">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
