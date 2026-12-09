"use client";

import { useEffect, useRef } from "react";
import { EASE, loadGsapIdle, prefersReducedMotion } from "@/lib/motion";

/** Section heading with a masked line reveal on scroll. Text is fully visible without JS. */
export function SectionHead({
  id,
  eyebrow,
  title,
  lede,
  aside,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    let ctx: gsap.Context | null = null;
    let alive = true;
    void loadGsapIdle().then(({ gsap }) => {
      if (!alive) return;
      ctx = gsap.context(() => {
        gsap.from(el.querySelectorAll(".line-inner"), {
          yPercent: 108,
          duration: 1.2,
          ease: EASE.out,
          stagger: 0.08,
          scrollTrigger: { trigger: el, start: "top 85%", once: true },
        });
        gsap.from(el.querySelectorAll("[data-sh-fade]"), {
          opacity: 0,
          y: 12,
          duration: 1,
          ease: EASE.out,
          delay: 0.2,
          scrollTrigger: { trigger: el, start: "top 85%", once: true },
        });
      }, el);
    });
    return () => {
      alive = false;
      ctx?.revert();
    };
  }, []);

  return (
    <div ref={ref} className="mb-10 grid gap-6 border-t border-line pt-6 md:mb-14 lg:grid-cols-12 lg:gap-12">
      <div className="lg:col-span-7">
        <p className="eyebrow mb-6" data-sh-fade>
          {eyebrow}
        </p>
        <h2 id={`${id}-title`} className="h2">
          <span className="line-mask">
            <span className="line-inner">
              {title}
              <span className="sun-dot" aria-hidden="true" />
            </span>
          </span>
        </h2>
      </div>
      <div className="flex flex-col justify-end gap-4 lg:col-span-5" data-sh-fade>
        {lede && <div className="lede max-w-[32rem]">{lede}</div>}
        {aside}
      </div>
    </div>
  );
}
