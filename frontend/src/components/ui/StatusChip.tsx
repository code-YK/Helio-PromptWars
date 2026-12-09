"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useData } from "@/components/DataProvider";
import type { DataMode } from "@/lib/types";
import { utcHM } from "@/lib/time";

const MODES: { id: DataMode; label: string; desc: string }[] = [
  { id: "live", label: "Live", desc: "NOAA SWPC feeds, refreshed every minute." },
  { id: "sample", label: "Sample", desc: "A saved snapshot of real NOAA data. Works offline." },
  { id: "demo", label: "Demo · May 2024", desc: "Archived data from the G5 geomagnetic storm of 10–11 May 2024." },
];

export function useChipState() {
  const { status, mode, offline } = useData();
  const f = status?.freshness;
  const updated = f?.products?.alerts?.fetched_at ?? f?.as_of;
  if (offline && status) return { kind: "offline" as const, text: `Offline · last ${utcHM(updated)}`, short: "Offline" };
  if (!status) return { kind: "loading" as const, text: "Connecting", short: "…" };
  if (status.data_mode === "demo")
    return { kind: "demo" as const, text: status.synthetic ? "Synthetic demo data" : "Demo data · May 2024", short: "Demo data" };
  if (status.data_mode === "sample")
    return {
      kind: "sample" as const,
      text: f?.feed_down && mode === "live" ? "Sample data · feed offline" : "Sample data",
      short: "Sample data",
    };
  if (f?.stale) return { kind: "stale" as const, text: `Live · stale · ${utcHM(updated)}`, short: "Stale" };
  return { kind: "live" as const, text: `Live · updated ${utcHM(updated)}`, short: "Live" };
}

export function StatusChip() {
  const { mode, setMode } = useData();
  const chip = useChipState();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const live = chip.kind === "live";
  const stale = chip.kind === "stale";

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Data source: ${chip.text}. Change data source`}
        data-testid="status-chip"
        className="mono flex h-10 items-center gap-2.5 border border-line-strong px-3 text-[0.7rem] uppercase tracking-[0.08em] text-text transition-colors hover:border-text"
      >
        {live || stale ? (
          <span
            className={`inline-block h-[7px] w-[7px] rounded-full ${live ? "live-dot" : ""}`}
            style={{ background: live ? "var(--aurora)" : "var(--sev-2)" }}
            aria-hidden="true"
          />
        ) : (
          <span className="inline-block h-[7px] w-[7px] border border-current" aria-hidden="true" />
        )}
        <span className="hidden whitespace-nowrap sm:inline">{chip.text}</span>
        <span className="whitespace-nowrap sm:hidden">{chip.short}</span>
        <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M1 2.5 4 5.5 7 2.5" fill="none" stroke="currentColor" />
        </svg>
      </button>
      {open && (
        <div
          id={menuId}
          role="radiogroup"
          aria-label="Data source"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[min(22rem,calc(100vw-2rem))] border border-line-strong bg-panel p-1.5"
        >
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mode === m.id}
              data-testid={`mode-${m.id}`}
              onClick={() => {
                setMode(m.id);
                setOpen(false);
              }}
              className="flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-panel-2"
            >
              <span
                className="mt-[5px] inline-block h-[9px] w-[9px] shrink-0 rounded-full border border-current"
                style={{ background: mode === m.id ? "var(--solar)" : "transparent", borderColor: mode === m.id ? "var(--solar)" : undefined }}
                aria-hidden="true"
              />
              <span>
                <span className="block text-[0.95rem] leading-tight text-text">{m.label}</span>
                <span className="block text-[0.82rem] leading-snug text-muted">{m.desc}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
