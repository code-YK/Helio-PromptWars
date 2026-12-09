import type { Provenance } from "@/lib/types";

export const PROVENANCE: Record<Provenance, { label: string; desc: string; color: string }> = {
  observed: { label: "Observed", desc: "Measured data or NOAA's statement of current conditions.", color: "var(--prov-observed)" },
  official_forecast: { label: "NOAA forecast", desc: "NOAA's own forecast, watch, warning or outlook.", color: "var(--prov-forecast)" },
  derived: {
    label: "Derived",
    desc: "Our mapping of observed values onto NOAA's published thresholds, such as flux to flare class.",
    color: "var(--prov-derived)",
  },
  explanation_rule: { label: "Plain language", desc: "Hand-written explanation, reviewed against NOAA's scale pages.", color: "var(--prov-rule)" },
  explanation_ai: {
    label: "AI-simplified",
    desc: "AI-simplified explanation, not an official forecast. Checked by rules before it is shown.",
    color: "var(--prov-ai)",
  },
};

export function ProvGlyph({ kind, size = 8 }: { kind: Provenance; size?: number }) {
  const c = PROVENANCE[kind].color;
  const s = size;
  const common = { width: s, height: s, viewBox: "0 0 8 8", "aria-hidden": true as const, className: "shrink-0" };
  switch (kind) {
    case "observed":
      return (
        <svg {...common}>
          <circle cx="4" cy="4" r="3.5" fill={c} />
        </svg>
      );
    case "official_forecast":
      return (
        <svg {...common}>
          <circle cx="4" cy="4" r="3" fill="none" stroke={c} strokeWidth="1" />
          <circle cx="4" cy="4" r="1.2" fill={c} />
        </svg>
      );
    case "derived":
      return (
        <svg {...common}>
          <path d="M4 0.6 7.4 4 4 7.4 0.6 4Z" fill="none" stroke={c} strokeWidth="1" />
        </svg>
      );
    case "explanation_rule":
      return (
        <svg {...common}>
          <rect x="0.5" y="0.5" width="7" height="7" fill="none" stroke={c} strokeWidth="1" />
        </svg>
      );
    case "explanation_ai":
      return (
        <svg {...common}>
          <path d="M4 0v8M0 4h8M1.2 1.2l5.6 5.6M6.8 1.2 1.2 6.8" stroke={c} strokeWidth="1" />
        </svg>
      );
  }
}

export function ProvBadge({ kind, className = "" }: { kind: Provenance; className?: string }) {
  const p = PROVENANCE[kind];
  return (
    <span
      className={`mono inline-flex items-center gap-1.5 text-[0.66rem] uppercase tracking-[0.08em] ${className}`}
      style={{ color: p.color }}
      title={p.desc}
    >
      <ProvGlyph kind={kind} />
      {p.label}
    </span>
  );
}
