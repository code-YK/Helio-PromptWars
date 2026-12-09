import { cacheLife } from "next/cache";
import { AskButton } from "@/components/AskButton";
import { DataProvider } from "@/components/DataProvider";
import { Footer } from "@/components/Footer";
import { Intro } from "@/components/Intro";
import { Nav } from "@/components/Nav";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Hero } from "@/components/hero/Hero";
import { ExplainPanel } from "@/components/sections/ExplainPanel";
import { ImpactsSection } from "@/components/sections/ImpactsSection";
import { LiveSection } from "@/components/sections/LiveSection";
import { LazyTimeline } from "@/components/timeline/LazyTimeline";
import { GlossaryProvider } from "@/components/glossary/Glossary";
import { GlossarySection } from "@/components/glossary/GlossarySection";
import { LearnSection } from "@/components/learn/LearnSection";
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

export default async function Home() {
  const [initial, glossary] = await Promise.all([getInitialStatus(), getGlossary()]);
  return (
    <DataProvider initial={initial}>
      <GlossaryProvider terms={glossary}>
      <Intro />
      <SmoothScroll />
      <Nav />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <LiveSection />
        <ImpactsSection toolbar={<ExplainPanel />} />
        <LazyTimeline />
        <LearnSection />
        <GlossarySection />
      </main>
      <Footer />
      <AskButton />
      </GlossaryProvider>
    </DataProvider>
  );
}
