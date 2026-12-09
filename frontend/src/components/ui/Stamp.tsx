"use client";

import { useSyncExternalStore } from "react";
import { localFull, utcFull } from "@/lib/time";

const noop = () => () => {};

/** UTC timestamp (source of truth) with the viewer's local time beside it. Local time only after hydration. */
export function Stamp({ iso, className = "" }: { iso?: string | null; className?: string }) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  return (
    <span className={`mono text-[0.78rem] ${className}`}>
      <time dateTime={iso ?? undefined} className="text-text">
        {utcFull(iso)}
      </time>
      {client && iso && <span className="text-muted"> · {localFull(iso)} local</span>}
    </span>
  );
}
