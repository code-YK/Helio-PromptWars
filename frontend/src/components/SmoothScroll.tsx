"use client";

import Lenis from "lenis";
import { useEffect } from "react";
import { getGsap, prefersReducedMotion } from "@/lib/motion";

/** Lenis smooth scroll driven by the GSAP ticker so ScrollTrigger stays in sync. Off for reduced motion. */
export function SmoothScroll() {
  // Lazy sections and late data change the page height; keep pinned/triggered positions honest.
  useEffect(() => {
    const { ScrollTrigger } = getGsap();
    let t = 0;
    let lastH = document.body.scrollHeight;
    const ro = new ResizeObserver(() => {
      const h = document.body.scrollHeight;
      if (Math.abs(h - lastH) < 2) return;
      lastH = h;
      window.clearTimeout(t);
      t = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    });
    ro.observe(document.body);
    return () => {
      ro.disconnect();
      window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const { gsap, ScrollTrigger } = getGsap();
    const lenis = new Lenis({ duration: 1.1, anchors: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);
  return null;
}
