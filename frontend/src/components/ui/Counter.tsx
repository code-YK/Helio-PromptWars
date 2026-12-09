"use client";

import { useEffect, useRef } from "react";
import { loadGsap, prefersReducedMotion } from "@/lib/motion";

/** Number that counts to its new value. The final text is always rendered on the server and for reduced motion. */
export function Counter({ value, decimals = 0, signed = false, className = "" }: { value: number | null | undefined; decimals?: number; signed?: boolean; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null>(null);
  const fmt = (v: number) => `${signed && v > 0 ? "+" : ""}${v.toFixed(decimals)}`;

  useEffect(() => {
    if (value == null || !el.current) return;
    const from = prev.current;
    prev.current = value;
    if (from == null || from === value || prefersReducedMotion()) {
      el.current.textContent = fmt(value);
      return;
    }
    let tw: gsap.core.Tween | null = null;
    let alive = true;
    const node = el.current;
    void loadGsap().then(({ gsap }) => {
      if (!alive) return;
      const o = { v: from };
      tw = gsap.to(o, {
        v: value,
        duration: 1.1,
        ease: "expo.out",
        onUpdate: () => {
          node.textContent = fmt(o.v);
        },
      });
    });
    return () => {
      alive = false;
      tw?.kill();
      node.textContent = fmt(value);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span ref={el} className={`mono ${className}`}>
      {value == null ? "—" : fmt(value)}
    </span>
  );
}
