import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { ClassroomDiagram } from "@/components/classroom/Diagram";
import { Quiz } from "@/components/classroom/Quiz";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: `Classroom · ${brand.name}.`,
  description: "An interactive Sun–Earth diagram and a short quiz about space weather.",
};

export default function Classroom() {
  return (
    <Shell>
      <header className="wrap display-box pb-4 pt-10 md:pt-16">
        <p className="eyebrow mb-6">For teachers and students</p>
        <h1 className="display">
          <span className="line-mask">
            <span className="line-inner">
              Classroom<span className="sun-dot" aria-hidden="true" />
            </span>
          </span>
        </h1>
        <p className="lede mt-6 max-w-[36rem]">
          Move the solar wind yourself, then test what you know. Nothing here is live data or a forecast.
        </p>
      </header>
      <ClassroomDiagram />
      <Quiz />
    </Shell>
  );
}
