"use client";

import { useMemo, useState } from "react";
import { SectionHead } from "@/components/sections/SectionHead";
import { ProvBadge } from "@/components/ui/Provenance";
import { useGlossary } from "./Glossary";

export function GlossarySection() {
  const map = useGlossary();
  const terms = useMemo(() => Object.values(map).sort((a, b) => a.term.localeCompare(b.term)), [map]);
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? terms.filter((t) => `${t.term} ${t.short} ${t.long}`.toLowerCase().includes(needle))
    : terms;

  return (
    <section id="glossary" aria-labelledby="glossary-title" className="wrap cv-auto scroll-mt-6 pt-28 md:pt-36">
      <SectionHead
        id="glossary"
        eyebrow="Words you'll meet"
        title="Glossary"
        lede="Short, plain definitions. Underlined words anywhere on the page open the same definition."
        aside={<ProvBadge kind="explanation_rule" />}
      />
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex w-full max-w-md items-center gap-3 border border-line-strong px-4 focus-within:border-text">
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="shrink-0 text-muted">
            <circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" />
            <path d="M9.5 9.5 13 13" stroke="currentColor" />
          </svg>
          <span className="sr-only">Search the glossary</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search terms, e.g. Bz or aurora"
            className="w-full bg-transparent py-3 text-text placeholder:text-faint focus:outline-none"
            data-testid="glossary-search"
          />
        </label>
        <p className="mono text-[0.75rem] text-muted" aria-live="polite">
          {shown.length} of {terms.length} terms
        </p>
      </div>
      {shown.length === 0 && <p className="text-muted">No terms match "{q}". Try a shorter word.</p>}
      <dl className="grid border-t border-line md:grid-cols-2" data-testid="glossary-list">
        {shown.map((t) => (
          <div key={t.id} id={`g-${t.id}`} className="scroll-mt-24 border-b border-line py-6 md:odd:border-r md:odd:pr-8 md:even:pl-8">
            <dt className="mb-2 text-[1.3rem] font-medium tracking-[-0.02em]">{t.term}</dt>
            <dd className="text-text">{t.short}</dd>
            <dd className="mt-2 text-[0.95rem] text-muted">{t.long}</dd>
            <dd className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8rem]">
              {t.related.length > 0 && (
                <span className="text-faint">
                  See also:{" "}
                  {t.related.map((r, i) => (
                    <span key={r}>
                      <a href={`#g-${r}`} className="link-wipe inline-block py-1 text-muted hover:text-text">
                        {map[r]?.term ?? r}
                      </a>
                      {i < t.related.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </span>
              )}
              <a href={t.source_url} target="_blank" rel="noreferrer" className="link-wipe mono inline-block py-1.5 text-[0.68rem] uppercase tracking-[0.06em] text-faint">
                NOAA page<span className="sr-only"> about {t.term} (opens in a new tab)</span>
              </a>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
