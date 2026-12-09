import { Suspense } from "react";
import { Intro } from "@/components/Intro";
import { Shell } from "@/components/Shell";
import { GlossarySection } from "@/components/glossary/GlossarySection";
import { Hero } from "@/components/hero/Hero";
import { LearnSection } from "@/components/learn/LearnSection";
import { ExplainPanel } from "@/components/sections/ExplainPanel";
import { ImpactsSection } from "@/components/sections/ImpactsSection";
import { LiveSection } from "@/components/sections/LiveSection";
import { LazyTimeline } from "@/components/timeline/LazyTimeline";

export default function Home() {
  return (
    <Shell before={<Intro />}>
      <Hero />
      {/* separate boundaries let React hydrate below-the-fold sections in smaller, yielding chunks */}
      <Suspense>
        <LiveSection />
      </Suspense>
      <Suspense>
        <ImpactsSection toolbar={<ExplainPanel />} />
      </Suspense>
      <LazyTimeline />
      <Suspense>
        <LearnSection />
      </Suspense>
      <Suspense>
        <GlossarySection />
      </Suspense>
    </Shell>
  );
}
