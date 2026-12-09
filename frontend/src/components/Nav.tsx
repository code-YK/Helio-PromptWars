"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { brand } from "@/config/brand";
import { StatusChip, useChipState } from "@/components/ui/StatusChip";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export const NAV_LINKS = [
  { href: "/#live", label: "Live" },
  { href: "/#impacts", label: "Impacts" },
  { href: "/#timeline", label: "Timeline" },
  { href: "/#learn", label: "Learn" },
  { href: "/#glossary", label: "Glossary" },
  { href: "/classroom", label: "Classroom" },
];

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`text-[1.4rem] font-medium leading-none tracking-[-0.045em] ${className}`} aria-label={`${brand.name} home`}>
      {brand.name}
      <span className="sun-dot" aria-hidden="true" />
    </Link>
  );
}

/** Polite announcement of data-source changes for screen readers. */
function StatusAnnouncer() {
  const chip = useChipState();
  return (
    <p className="sr-only" aria-live="polite" role="status">
      {chip.text}
    </p>
  );
}

export function Nav() {
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    document.documentElement.style.overflow = menu ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  return (
    <header className="relative z-40" data-nav>
      <div className="wrap flex h-[4.5rem] items-center justify-between gap-6 md:h-20">
        <Wordmark />
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-7 text-[0.95rem] text-muted">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="link-wipe transition-colors hover:text-text">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <StatusChip />
          </div>
          <div className="sm:hidden">
            <StatusChip compact />
          </div>
          <ThemeToggle />
          <button
            type="button"
            className="sq-btn lg:hidden"
            aria-expanded={menu}
            aria-controls="mobile-menu"
            aria-label={menu ? "Close menu" : "Open menu"}
            onClick={() => setMenu((m) => !m)}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              {menu ? (
                <path d="M3 3l10 10M13 3 3 13" stroke="currentColor" />
              ) : (
                <path d="M2 5h12M2 11h12" stroke="currentColor" />
              )}
            </svg>
          </button>
        </div>
      </div>
      <StatusAnnouncer />
      {menu && (
        <div id="mobile-menu" className="fixed inset-x-0 bottom-0 top-[4.5rem] z-40 border-t border-line bg-ink lg:hidden">
          <nav aria-label="Main" className="wrap pt-6">
            <ul>
              {NAV_LINKS.map((l) => (
                <li key={l.href} className="border-b border-line">
                  <Link
                    href={l.href}
                    onClick={() => setMenu(false)}
                    className="flex items-baseline justify-between py-4 text-[2rem] font-medium tracking-[-0.035em]"
                  >
                    {l.label}
                    <span className="eyebrow">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
    </header>
  );
}
