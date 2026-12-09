import { cacheLife } from "next/cache";
import { AskButton } from "@/components/AskButton";
import { DataProvider } from "@/components/DataProvider";
import { Footer } from "@/components/Footer";
import { Intro } from "@/components/Intro";
import { Nav } from "@/components/Nav";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Hero } from "@/components/hero/Hero";
import { ImpactsSection } from "@/components/sections/ImpactsSection";
import { LiveSection } from "@/components/sections/LiveSection";
import { LazyTimeline } from "@/components/timeline/LazyTimeline";
import { apiUrl } from "@/lib/api";
import type { Status } from "@/lib/types";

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

export default async function Home() {
  const initial = await getInitialStatus();
  return (
    <DataProvider initial={initial}>
      <Intro />
      <SmoothScroll />
      <Nav />
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero />
        <LiveSection />
        <ImpactsSection />
        <LazyTimeline />
        <section id="learn" aria-label="How it works" className="wrap" />
      </main>
      <Footer />
      <AskButton />
    </DataProvider>
  );
}
