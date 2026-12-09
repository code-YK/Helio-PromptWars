"use client";

import { useEffect, useRef } from "react";
import { brand } from "@/config/brand";
import { EASE, INTRO_DONE, loadGsap } from "@/lib/motion";

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * "Ignition": the dim wordmark waits, the Sun drifts in to become its period and pulses, a ray of
 * light crosses at the baseline while the light-travel counter runs to 08:20, then a radial
 * reveal opens from the dot. Plays once per session; click or any key skips it.
 */
export function Intro() {
  const cover = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLSpanElement>(null);
  const slot = useRef<HTMLSpanElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const halo = useRef<HTMLDivElement>(null);
  const ray = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const meta = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGCircleElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("intro-pending")) return;
    let gsap: Awaited<ReturnType<typeof loadGsap>>["gsap"] | null = null;
    let tl: gsap.core.Timeline | null = null;
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      try {
        sessionStorage.setItem("helio-intro", "1");
      } catch {}
      root.classList.remove("intro-pending");
      window.dispatchEvent(new Event(INTRO_DONE));
    };

    const skip = () => {
      if (finished || !cover.current) return;
      tl?.kill();
      window.dispatchEvent(new Event(INTRO_DONE));
      if (!gsap) return finish();
      gsap.to(cover.current, { opacity: 0, duration: 0.35, ease: EASE.soft, onComplete: finish });
    };

    const build = () => {
      const g = gsap;
      if (!g) return;
      const c = cover.current!;
      const s = slot.current!.getBoundingClientRect();
      const size = s.height;
      const cx = s.left + s.width / 2;
      const cy = s.top + s.height / 2;
      // the dot is placed on the period slot; the ray sits on the word's baseline
      g.set([dot.current, halo.current], { left: cx - size / 2, top: cy - size / 2, width: size, height: size });
      g.set(ray.current, { top: s.bottom - 0.5 });
      g.set(meta.current, { top: s.bottom + 18 });
      const maxR = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 4;
      const reveal = { r: 0 };
      ring.current?.setAttribute("cx", String(cx));
      ring.current?.setAttribute("cy", String(cy));
      const paint = () => {
        const m = `radial-gradient(circle at ${cx}px ${cy}px, transparent ${reveal.r}px, #000 ${reveal.r + 0.5}px)`;
        c.style.maskImage = m;
        c.style.webkitMaskImage = m;
        ring.current?.setAttribute("r", String(reveal.r));
      };
      const clock = { t: 0 };

      tl = g.timeline({ onComplete: finish });
      tl.set(c, { opacity: 1 })
        .fromTo(word.current, { opacity: 0 }, { opacity: 0.2, duration: 0.6, ease: EASE.soft }, 0)
        .fromTo(dot.current, { x: -(cx + size * 2) }, { x: 0, duration: 1.25, ease: EASE.out }, 0.15)
        .to(dot.current, { scale: 1.4, duration: 0.22, ease: "power2.out" }, 1.2)
        .to(dot.current, { scale: 1, duration: 0.5, ease: EASE.soft }, 1.42)
        .fromTo(halo.current, { scale: 1, opacity: 0.55 }, { scale: 5, opacity: 0, duration: 0.9, ease: EASE.soft }, 1.22)
        .fromTo(ray.current, { scaleX: 0 }, { scaleX: 1, duration: 1.15, ease: "power2.inOut" }, 1.4)
        .fromTo(meta.current, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 1.4)
        .to(
          clock,
          {
            t: brand.lightTimeSeconds,
            duration: 1.15,
            ease: "power2.inOut",
            onUpdate: () => {
              if (counter.current) counter.current.textContent = fmt(clock.t);
            },
          },
          1.4,
        )
        .to(word.current, { opacity: 1, duration: 0.8, ease: EASE.soft }, 1.75)
        .addLabel("reveal", 2.75)
        .call(() => window.dispatchEvent(new Event(INTRO_DONE)), [], "reveal")
        .set(ring.current, { opacity: 1 }, "reveal")
        .to(reveal, { r: maxR, duration: 1.05, ease: "power3.inOut", onUpdate: paint }, "reveal")
        .to(ring.current, { opacity: 0, duration: 0.4 }, "reveal+=0.7");
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") return;
      skip();
    };
    window.addEventListener("keydown", onKey);
    const el = cover.current;
    el?.addEventListener("click", skip);
    el?.setAttribute("data-ready", "1");

    // wait for the display face so the period slot is measured at its final position
    const ready = document.fonts?.ready ?? Promise.resolve();
    void Promise.all([ready, loadGsap()]).then(([, m]) => {
      gsap = m.gsap;
      if (!finished) build();
    });

    return () => {
      window.removeEventListener("keydown", onKey);
      el?.removeEventListener("click", skip);
      tl?.kill();
    };
  }, []);

  return (
    <>
    <div ref={cover} className="intro-cover cursor-pointer select-none" aria-hidden="true">
      <div className="absolute inset-0 grid place-items-center">
        <div
          className="font-medium leading-none text-text"
          style={{ fontSize: "clamp(5.5rem, 21vw, 19rem)", letterSpacing: "-0.06em" }}
        >
          <span ref={word}>{brand.name}</span>
          <span ref={slot} className="sun-dot opacity-0" />
        </div>
      </div>
      <div ref={ray} className="absolute left-0 h-px w-full origin-left bg-solar" style={{ transform: "scaleX(0)" }} />
      <div ref={halo} className="absolute rounded-full border border-solar opacity-0" />
      <div ref={dot} className="absolute rounded-full bg-solar" style={{ left: -999 }} />
      <div ref={meta} className="absolute right-[clamp(1rem,3.2vw,3rem)] flex items-baseline gap-3 opacity-0">
        <span className="eyebrow">Sun → Earth · light travel time</span>
        <span ref={counter} className="mono text-sm text-text">
          00:00
        </span>
      </div>
      <p className="eyebrow absolute bottom-6 right-[clamp(1rem,3.2vw,3rem)]">Click or press any key to skip</p>
    </div>
    <svg aria-hidden="true" className="pointer-events-none fixed inset-0 z-[81] h-full w-full overflow-visible">
      <circle ref={ring} r={0} fill="none" stroke="var(--solar)" strokeWidth={1} opacity={0} />
    </svg>
    </>
  );
}
