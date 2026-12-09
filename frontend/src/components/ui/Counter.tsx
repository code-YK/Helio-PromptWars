"use client";

import { useEffect, useRef } from "react";
import { getGsap, prefersReducedMotion } from "@/lib/motion";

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
    const { gsap } = getGsap();
    const o = { v: from };
    const tw = gsap.to(o, {
      v: value,
      duration: 1.1,
      ease: "expo.out",
      onUpdate: () => {
        if (el.current) el.current.textContent = fmt(o.v);
      },
    });
    return () => {
      tw.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <span ref={el} className={`mono ${className}`}>
      {value == null ? "—" : fmt(value)}
    </span>
  );
}
