"use client";

// One shared GSAP setup and one easing vocabulary for the whole site.
// GSAP is loaded on demand so it never sits on the critical rendering path.
import type { gsap as Gsap } from "gsap";
import type { ScrollTrigger as ST } from "gsap/ScrollTrigger";

export const EASE = {
  out: "expo.out",
  soft: "power3.out",
  inOut: "power3.inOut",
} as const;

type Motion = { gsap: typeof Gsap; ScrollTrigger: typeof ST };
let loading: Promise<Motion> | null = null;

export function loadGsap(): Promise<Motion> {
  if (!loading) {
    loading = Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([g, s]) => {
      g.gsap.registerPlugin(s.ScrollTrigger);
      g.gsap.defaults({ ease: EASE.out, duration: 0.9 });
      return { gsap: g.gsap, ScrollTrigger: s.ScrollTrigger };
    });
  }
  return loading;
}

/** Loads GSAP when the main thread is idle: for effects that aren't needed during first paint. */
export function loadGsapIdle(): Promise<Motion> {
  return new Promise((resolve) => {
    const go = () => void loadGsap().then(resolve);
    if ("requestIdleCallback" in window) window.requestIdleCallback(go, { timeout: 2500 });
    else setTimeout(go, 600);
  });
}

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const INTRO_DONE = "helio:intro-done";

/** Runs `cb` once the intro has finished (or immediately if it isn't playing). */
export function afterIntro(cb: () => void) {
  if (!document.documentElement.classList.contains("intro-pending")) {
    cb();
    return () => {};
  }
  const h = () => cb();
  window.addEventListener(INTRO_DONE, h, { once: true });
  return () => window.removeEventListener(INTRO_DONE, h);
}
