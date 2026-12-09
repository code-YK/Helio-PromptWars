// UTC is the source of truth. Local time is always shown next to it, never instead of it.

const pad = (n: number) => String(n).padStart(2, "0");

export function parse(iso?: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "14:32 UTC" */
export function utcHM(iso?: string | null) {
  const d = parse(iso);
  return d ? `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC` : "—";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2024 May 11 · 00:36 UTC" */
export function utcFull(iso?: string | null) {
  const d = parse(iso);
  if (!d) return "—";
  return `${d.getUTCFullYear()} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCDate())} · ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** Viewer's local time with an explicit zone label, e.g. "06:06 IST". Client-only. */
export function localHM(iso?: string | null) {
  const d = parse(iso);
  if (!d) return "—";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
}

/** Viewer's local time, adding the date only when it differs from the UTC date. Client-only. */
export function localFull(iso?: string | null) {
  const d = parse(iso);
  if (!d) return "—";
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" });
  const sameDay = d.getDate() === d.getUTCDate() && d.getMonth() === d.getUTCMonth();
  return sameDay ? time : `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}`;
}

export function ageLabel(seconds?: number | null) {
  if (seconds == null) return "";
  if (seconds < 90) return "just now";
  const m = Math.round(seconds / 60);
  if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60);
  return `${h} h ago`;
}
