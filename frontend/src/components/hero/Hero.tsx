"use client";

import dynamic from "next/dynamic";
import { useLayoutEffect, useRef } from "react";
import { brand } from "@/config/brand";
import { useData } from "@/components/DataProvider";
import { EASE, afterIntro, getGsap } from "@/lib/motion";
import { utcHM } from "@/lib/time";

const MagnetosphereCanvas = dynamic(() => import("./MagnetosphereCanvas"), { ssr: false });

function Readout({ k, v, unit }: { k: string; v: string; unit?: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-faint">{k}</span> <span className="text-text">{v}</span>
      {unit && <span className="text-faint"> {unit}</span>}
    </span>
  );
}

const SCALE_NAMES = { R: "Radio", S: "Radiation", G: "Geomagnetic" } as const;

/** One quiet line: NOAA's current R/S/G levels. Severity colour is always paired with its label. */
function ScaleLedger() {
  const { status } = useData();
  const cur = status?.scales?.current;
  if (!cur) return null;
  return (
    <a href="#live" className="group hidden border-t border-line pt-4 lg:block" data-fade>
      <span className="eyebrow mb-3 block">NOAA scales now · {utcHM(status?.scales?.issued_at)}</span>
      <span className="mono flex flex-wrap gap-x-8 gap-y-2 text-[0.82rem]">
        {(["R", "S", "G"] as const).map((k) => {
          const v = cur[k];
          const lvl = v?.level ?? 0;
          return (
            <span key={k} className="flex items-center gap-2">
              <span className="inline-block h-[7px] w-[7px] rounded-full" style={{ background: lvl ? `var(--sev-${lvl})` : "var(--aurora)" }} aria-hidden="true" />
              <span className="text-text">{lvl ? `${k}${lvl}` : `${k}0`}</span>
              <span className="text-muted">{SCALE_NAMES[k]} · {lvl ? v?.label : "none"}</span>
            </span>
          );
        })}
        <span className="ml-auto text-muted transition-colors group-hover:text-text">Details ↓</span>
      </span>
    </a>
  );
}

export function Hero() {
  const { status } = useData();
  const root = useRef<HTMLElement>(null);
  const r = status?.readings ?? {};
  const xr = (r.xray?.derived?.flare_class as string | undefined) ?? null;
  const mode = status?.data_mode ?? "live";

  const caption =
    mode === "live"
      ? "Illustrative, not to scale. Speed and Kp are live data."
      : mode === "demo"
        ? "Illustrative, not to scale. Speed and Kp are archived demo data from May 2024."
        : "Illustrative, not to scale. Speed and Kp are sample data.";

  // Entrance only when the intro is playing; otherwise the hero is simply there (no flash, no hidden content).
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !document.documentElement.classList.contains("intro-pending")) return;
    const { gsap } = getGsap();
    const ctx = gsap.context(() => {
      gsap.set(".line-inner", { yPercent: 108 });
      gsap.set("[data-fade]", { opacity: 0, y: 16 });
      gsap.set("[data-frame]", { clipPath: "inset(0 0 100% 0)" });
      gsap.set("[data-nav] > div > *", { opacity: 0 });
    }, document.body);
    const off = afterIntro(() => {
      ctx.add(() => {
        const tl = gsap.timeline({ delay: 0.25 });
        tl.to(".line-inner", { yPercent: 0, duration: 1.3, ease: EASE.out, stagger: 0.09 })
          .to("[data-frame]", { clipPath: "inset(0 0 0% 0)", duration: 1.4, ease: "power3.inOut" }, 0.1)
          .to("[data-fade]", { opacity: 1, y: 0, duration: 1, ease: EASE.out, stagger: 0.08 }, 0.45)
          .to("[data-nav] > div > *", { opacity: 1, duration: 0.8, stagger: 0.06 }, 0.6);
      });
    });
    return () => {
      off();
      ctx.revert();
    };
  }, []);

  const scrollToLive = (e: React.MouseEvent) => {
    const t = document.getElementById("live");
    if (!t) return;
    e.preventDefault();
    t.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    t.focus({ preventScroll: true });
  };

  return (
    <section ref={root} aria-labelledby="hero-title" className="wrap pb-10 pt-6 md:pb-16 md:pt-10">
      <div className="grid items-stretch gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-12 2xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
        <div className="flex flex-col gap-12">
          <div className="lg:my-auto">
            <p className="eyebrow mb-8 md:mb-12" data-fade>
              For students, teachers and the curious
            </p>
            <h1 id="hero-title" className="display">
              <span className="line-mask">
                <span className="line-inner">{brand.headline[0]}</span>
              </span>
              <span className="line-mask">
                <span className="line-inner">
                  {brand.headline[1]}
                  <span className="sun-dot" aria-hidden="true" />
                  <span className="sr-only">.</span>
                </span>
              </span>
            </h1>
          <div className="mt-8 max-w-[34rem] md:mt-12">
            <p className="lede" data-fade>
              {brand.sub}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-5" data-fade>
              <a href="#live" onClick={scrollToLive} className="cta" data-testid="cta-live">
                {brand.cta}
                <svg className="cta-arrow" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M6 1v10M1.5 6.5 6 11l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </a>
              <a href="#learn" className="link-wipe link-wipe--static text-[0.98rem] text-text">
                {brand.secondary}
              </a>
            </div>
          </div>
          </div>
          <ScaleLedger />
        </div>

        <figure data-frame className="relative flex min-h-[26rem] flex-col border border-line lg:min-h-0 lg:h-[min(76vh,52rem)]">
          <div className="mono flex items-center justify-between gap-4 border-b border-line px-4 py-3 text-[0.68rem] uppercase tracking-[0.08em]">
            <span className="text-muted">Fig. 1 — Sun to Earth</span>
            <span className="hidden gap-4 sm:flex" aria-label="Values driving the illustration">
              <Readout k="v" v={r.wind_speed?.display ?? "—"} unit="km/s" />
              <Readout k="Kp" v={r.kp?.display ?? "—"} />
              <Readout k="X-ray" v={xr ?? "—"} />
            </span>
          </div>
          <div className="relative flex-1">
            <MagnetosphereCanvas
              className="absolute inset-0 h-full w-full"
              speed={r.wind_speed?.value ?? null}
              density={r.wind_density?.value ?? null}
              kp={r.kp?.value ?? null}
              bz={r.bz?.value ?? null}
              flareLetter={xr ? xr[0] : null}
              label={`Illustration of the solar wind flowing past Earth's magnetosphere. ${caption}`}
            />
          </div>
          <figcaption className="flex items-center justify-between gap-4 border-t border-line px-4 py-3 text-[0.8rem] text-muted">
            <span>{caption}</span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
