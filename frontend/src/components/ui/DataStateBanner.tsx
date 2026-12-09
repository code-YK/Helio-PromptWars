"use client";

import { useData } from "@/components/DataProvider";
import { ageLabel, utcFull } from "@/lib/time";

/** Says plainly when what you see isn't current live data. Renders nothing for fresh live data. */
export function DataStateBanner() {
  const { status, offline, mode, setMode } = useData();
  if (!status) return null;
  const f = status.freshness;
  const alertsAge = f.products?.alerts?.age_s;
  let tone: "info" | "warn" = "info";
  let text: string | null = null;
  let action: React.ReactNode = null;

  if (offline) {
    tone = "warn";
    text = `Can't reach the Helio server. Showing the last data received (${utcFull(f.as_of)}).`;
  } else if (status.data_mode === "demo") {
    text = status.synthetic
      ? "Synthetic demo data. These values are made up for teaching and are not real measurements."
      : "Demo data: archived NOAA (and NASA solar wind) measurements from the 10–11 May 2024 G5 storm, as of 2024 May 11 00:44 UTC. Not current conditions.";
    action = (
      <button type="button" onClick={() => setMode("live")} className="link-wipe link-wipe--static whitespace-nowrap text-text">
        Back to live
      </button>
    );
  } else if (status.data_mode === "sample") {
    tone = f.feed_down ? "warn" : "info";
    text = f.feed_down && mode === "live"
      ? `The live NOAA feed is unavailable, so this is saved sample data from ${utcFull(f.as_of)}. Not current conditions.`
      : `Sample data: a saved snapshot of real NOAA data from ${utcFull(f.as_of)}. Not current conditions.`;
  } else if (f.stale) {
    tone = "warn";
    text = `NOAA data is ${ageLabel(alertsAge)} old. The feed may be delayed, so values can be out of date.`;
  }
  if (!text) return null;
  return (
    <div
      role="status"
      data-testid="data-state-banner"
      className="mb-8 flex flex-col gap-3 border px-4 py-3 text-[0.92rem] sm:flex-row sm:items-center sm:justify-between"
      style={{ borderColor: tone === "warn" ? "var(--sev-2)" : "var(--line-strong)" }}
    >
      <p className="flex items-start gap-3">
        <span className="mt-[7px] inline-block h-[7px] w-[7px] shrink-0 border border-current" aria-hidden="true" />
        <span>{text}</span>
      </p>
      {action}
    </div>
  );
}
