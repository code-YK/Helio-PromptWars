"use client";

import { createContext, useContext, useId, useRef, useState } from "react";
import type { GlossaryTerm } from "@/lib/types";

const Ctx = createContext<Record<string, GlossaryTerm>>({});

export function GlossaryProvider({ terms, children }: { terms: GlossaryTerm[]; children: React.ReactNode }) {
  const map = Object.fromEntries(terms.map((t) => [t.id, t]));
  return <Ctx.Provider value={map}>{children}</Ctx.Provider>;
}

export function useGlossary() {
  return useContext(Ctx);
}

/** Inline glossary term: dotted underline, definition on hover or keyboard focus, link to the full entry. */
export function Term({ id, children }: { id: string; children: React.ReactNode }) {
  const t = useGlossary()[id];
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const hideTimer = useRef<number | null>(null);
  if (!t) return <>{children}</>;

  const show = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    setOpen(true);
  };
  const hide = () => {
    hideTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  return (
    <span className="relative inline-block" onMouseEnter={show} onMouseLeave={hide}>
      <a
        href={`#g-${t.id}`}
        className="underline decoration-[var(--line-strong)] decoration-dotted decoration-1 underline-offset-[0.22em] transition-colors hover:decoration-[var(--solar)]"
        aria-describedby={open ? tipId : undefined}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        data-term={t.id}
      >
        {children}
      </a>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute bottom-[calc(100%+8px)] left-1/2 z-30 block w-[min(18rem,80vw)] -translate-x-1/2 border border-line-strong bg-panel px-3.5 py-3 text-left text-[0.86rem] font-normal leading-snug tracking-normal text-text"
          onMouseEnter={show}
          onMouseLeave={hide}
        >
          <span className="eyebrow mb-1 block">{t.term}</span>
          {t.short}
        </span>
      )}
    </span>
  );
}
