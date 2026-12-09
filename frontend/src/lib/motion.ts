"use client";

// One shared GSAP setup and one easing vocabulary for the whole site.
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

export function getGsap() {
  if (!registered && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
    gsap.defaults({ ease: EASE.out, duration: 0.9 });
    registered = true;
  }
  return { gsap, ScrollTrigger };
}

export const EASE = {
  out: "expo.out",
  soft: "power3.out",
  inOut: "power3.inOut",
} as const;

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const INTRO_DONE = "helio:intro-done";

/** Resolves once the intro has finished (or immediately if it isn't playing). */
export function afterIntro(cb: () => void) {
  if (!document.documentElement.classList.contains("intro-pending")) {
    cb();
    return () => {};
  }
  const h = () => cb();
  window.addEventListener(INTRO_DONE, h, { once: true });
  return () => window.removeEventListener(INTRO_DONE, h);
}
