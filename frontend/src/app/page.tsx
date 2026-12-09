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
      <LiveSection />
      <ImpactsSection toolbar={<ExplainPanel />} />
      <LazyTimeline />
      <LearnSection />
      <GlossarySection />
    </Shell>
  );
}
