"use client";

import { useState } from "react";
import { SCALE_NAME } from "@/components/ui/Level";
import type { ScaleLetter } from "@/lib/types";
import { setPrefs, usePrefs } from "./Notifier";

const OPTIONS = [
  { v: 0, label: "Off" },
  { v: 1, label: "1 · Minor" },
  { v: 2, label: "2 · Moderate" },
  { v: 3, label: "3 · Strong" },
  { v: 4, label: "4 · Severe" },
  { v: 5, label: "5 · Extreme" },
];

export function NotifyPrefs() {
  const prefs = usePrefs();
  const [perm, setPerm] = useState<string | null>(null);

  const toggleSystem = async (on: boolean) => {
    if (on && typeof Notification !== "undefined" && Notification.permission !== "granted") {
      const p = await Notification.requestPermission();
      setPerm(p);
      if (p !== "granted") return setPrefs({ ...prefs, system: false });
    }
    setPrefs({ ...prefs, system: on });
  };

  return (
    <details className="panel group mt-4" data-testid="notify-prefs">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
        <span>
          <span className="block text-[1rem] font-medium">Tell me when levels rise</span>
          <span className="block text-[0.85rem] text-muted">Only while this tab is open. Saved in this browser, nowhere else.</span>
        </span>
        <span className="mono text-muted transition-transform group-open:rotate-45" aria-hidden="true">
          +
        </span>
      </summary>
      <div className="grid gap-5 border-t border-line px-5 py-5 md:grid-cols-4">
        {(["R", "S", "G"] as ScaleLetter[]).map((k) => (
          <label key={k} className="flex flex-col gap-2">
            <span className="eyebrow">{SCALE_NAME[k]}: notify from</span>
            <select
              value={prefs[k]}
              onChange={(e) => setPrefs({ ...prefs, [k]: Number(e.target.value) })}
              className="border border-line-strong bg-ink px-3 py-2 text-text"
              data-testid={`notify-${k}`}
            >
              {OPTIONS.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.v ? `${k}${o.label}` : o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="flex items-center gap-3 self-end pb-2 text-[0.92rem]">
          <input type="checkbox" checked={prefs.system} onChange={(e) => void toggleSystem(e.target.checked)} className="h-4 w-4 accent-[var(--solar)]" />
          Also show a browser notification
        </label>
        {perm === "denied" && <p className="text-[0.85rem] text-muted md:col-span-4">Your browser blocked notifications, so Helio will show messages on the page only.</p>}
        <p className="text-[0.85rem] text-muted md:col-span-4">
          Messages repeat NOAA's level in neutral words, for example "NOAA reports G2 (Moderate) geomagnetic storm conditions." They are not official warnings.
        </p>
      </div>
    </details>
  );
}
