"use client";

import { setTheme, useTheme } from "@/lib/stores";

export function ThemeToggle() {
  const theme = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      className="sq-btn"
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      data-testid="theme-toggle"
    >
      {/* a half-lit disc: day side and night side */}
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1" />
        <path d={theme === "dark" ? "M8 1.5a6.5 6.5 0 0 0 0 13Z" : "M8 1.5a6.5 6.5 0 0 1 0 13Z"} fill="currentColor" />
      </svg>
    </button>
  );
}
