import { cacheLife } from "next/cache";
import { AskButton } from "@/components/AskButton";
import { DataProvider } from "@/components/DataProvider";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { SmoothScroll } from "@/components/SmoothScroll";
import { GlossaryProvider } from "@/components/glossary/Glossary";
import { Notifier } from "@/components/notify/Notifier";
import { apiUrl } from "@/lib/api";
import type { GlossaryTerm, Status } from "@/lib/types";

// Server-rendered initial status, revalidated every minute. The client polls after hydration.
async function getInitialStatus(): Promise<Status | null> {
  "use cache";
  cacheLife("minutes");
  try {
    const r = await fetch(apiUrl("/api/status"), { signal: AbortSignal.timeout(8000) });
    return r.ok ? ((await r.json()) as Status) : null;
  } catch {
    return null;
  }
}

// Glossary is hand-written content; it changes only with a deploy.
async function getGlossary(): Promise<GlossaryTerm[]> {
  "use cache";
  cacheLife("hours");
  try {
    const r = await fetch(apiUrl("/api/glossary"), { signal: AbortSignal.timeout(8000) });
    return r.ok ? ((await r.json()).terms as GlossaryTerm[]) : [];
  } catch {
    return [];
  }
}

/** Providers, nav, footer and Ask shared by every page. */
export async function Shell({ children, before }: { children: React.ReactNode; before?: React.ReactNode }) {
  const [initial, glossary] = await Promise.all([getInitialStatus(), getGlossary()]);
  return (
    <DataProvider initial={initial}>
      <GlossaryProvider terms={glossary}>
        {before}
        <SmoothScroll />
        <Nav />
        <main id="main" tabIndex={-1} className="outline-none">
          {children}
        </main>
        <Footer />
        <AskButton />
        <Notifier />
      </GlossaryProvider>
    </DataProvider>
  );
}
