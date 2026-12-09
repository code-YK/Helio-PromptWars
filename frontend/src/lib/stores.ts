"use client";

import { useSyncExternalStore } from "react";
import type { DataMode } from "./types";

/* Theme: the <html data-theme> attribute is the source of truth (set before paint by the boot script). */

function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}

export function useTheme(): "dark" | "light" {
  return useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark"),
    () => "dark",
  );
}

export function setTheme(t: "dark" | "light") {
  document.documentElement.setAttribute("data-theme", t);
  try {
    localStorage.setItem("helio-theme", t);
  } catch {}
}

/* Data mode: ?mode= wins, then the saved choice, then live. */

const MODES: DataMode[] = ["live", "sample", "demo"];
let mode: DataMode | null = null;
const listeners = new Set<() => void>();

function readMode(): DataMode {
  const q = new URLSearchParams(window.location.search).get("mode") as DataMode | null;
  if (q && MODES.includes(q)) return q;
  try {
    const s = localStorage.getItem("helio-mode") as DataMode | null;
    if (s && MODES.includes(s)) return s;
  } catch {}
  return "live";
}

export function getMode(): DataMode {
  if (mode === null) mode = readMode();
  return mode;
}

export function setModeStore(m: DataMode) {
  mode = m;
  try {
    localStorage.setItem("helio-mode", m);
  } catch {}
  const url = new URL(window.location.href);
  if (m === "live") url.searchParams.delete("mode");
  else url.searchParams.set("mode", m);
  window.history.replaceState(null, "", url);
  listeners.forEach((l) => l());
}

export function useMode(): DataMode {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getMode,
    () => "live",
  );
}
