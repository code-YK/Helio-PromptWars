import type { ScaleLetter } from "@/lib/types";

export const SCALE_NAME: Record<ScaleLetter, string> = {
  R: "Radio blackouts",
  S: "Solar radiation storms",
  G: "Geomagnetic storms",
};

export function sevColor(level: number | null | undefined) {
  return level ? `var(--sev-${Math.min(5, Math.max(1, level))})` : "var(--aurora)";
}

/** A NOAA level as dot + code + name. Colour is never the only carrier: the label is always printed. */
export function LevelChip({
  scale,
  level,
  label,
  size = "sm",
}: {
  scale: ScaleLetter | string;
  level: number | null | undefined;
  label?: string | null;
  size?: "sm" | "md";
}) {
  const lvl = level ?? 0;
  return (
    <span className={`mono inline-flex items-center gap-2 ${size === "md" ? "text-[0.85rem]" : "text-[0.75rem]"}`}>
      <span className="inline-block h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: sevColor(lvl) }} aria-hidden="true" />
      <span className="text-text">
        {scale}
        {lvl}
      </span>
      <span className="text-muted">{lvl ? label : "none"}</span>
    </span>
  );
}
