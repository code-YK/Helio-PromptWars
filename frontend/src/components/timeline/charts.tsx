"use client";

import { bisector, extent, max, min } from "d3-array";
import { scaleLinear, scaleLog, scaleUtc, type ScaleTime } from "d3-scale";
import { area, line } from "d3-shape";
import { useMemo } from "react";
import type { Series } from "@/lib/types";

export interface Pt {
  t: number;
  v: number;
}

export function toPts(s?: Series | null): Pt[] {
  if (!s) return [];
  const out: Pt[] = [];
  for (const p of s.points) if (p.v != null) out.push({ t: Date.parse(p.t), v: p.v });
  return out.sort((a, b) => a.t - b.t);
}

const bis = bisector<Pt, number>((d) => d.t).center;
export function nearest(pts: Pt[], t: number, maxGapMs: number): Pt | null {
  if (!pts.length) return null;
  const p = pts[bis(pts, t)];
  return Math.abs(p.t - t) <= maxGapMs ? p : null;
}

export const M = { l: 52, r: 48, t: 14, b: 10 };
export const MM = { l: 40, r: 30, t: 14, b: 10 }; // compact (mobile)

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function tickLabel(d: Date, long: boolean) {
  const hm = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  if (!long) return hm;
  return d.getUTCHours() === 0 ? `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]}` : hm;
}
export function tipTime(t: number) {
  const d = new Date(t);
  return `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

interface Common {
  x: ScaleTime<number, number>;
  width: number;
  hoverT: number | null;
  compact: boolean;
}

function Crosshair({ x, hoverT, h }: { x: ScaleTime<number, number>; hoverT: number | null; h: number }) {
  if (hoverT == null) return null;
  const px = x(hoverT);
  return <line x1={px} x2={px} y1={0} y2={h} stroke="var(--text)" strokeOpacity={0.5} strokeWidth={1} />;
}

function YGrid({ ticks, y, x0, x1, fmt }: { ticks: number[]; y: (v: number) => number; x0: number; x1: number; fmt: (v: number) => string }) {
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke="var(--line)" />
          <text x={x0 - 8} y={y(t)} dy="0.32em" textAnchor="end" className="mono" fontSize={10} fill="var(--muted)">
            {fmt(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

export function XAxis({ x, width, compact, long }: { x: ScaleTime<number, number>; width: number; compact: boolean; long: boolean }) {
  const m = compact ? MM : M;
  const ticks = x.ticks(compact ? 4 : width > 900 ? 8 : 6).filter((t) => x(t) < width - m.r - 18 && x(t) > m.l + 14);
  return (
    <svg width={width} height={26} aria-hidden="true" className="block">
      <line x1={m.l} x2={width - m.r} y1={0.5} y2={0.5} stroke="var(--line-strong)" />
      {ticks.map((t) => (
        <g key={+t} transform={`translate(${x(t)},0)`}>
          <line y1={0} y2={5} stroke="var(--line-strong)" />
          <text y={17} textAnchor="middle" className="mono" fontSize={10} fill="var(--muted)">
            {tickLabel(t, long)}
          </text>
        </g>
      ))}
      <text x={width - m.r + 6} y={17} className="mono" fontSize={9} fill="var(--faint)">
        UTC
      </text>
    </svg>
  );
}

/* ---------------------------------------------------------------- X-ray (log) */

const BANDS = [
  { k: "A", lo: 1e-8, hi: 1e-7 },
  { k: "B", lo: 1e-7, hi: 1e-6 },
  { k: "C", lo: 1e-6, hi: 1e-5 },
  { k: "M", lo: 1e-5, hi: 1e-4 },
  { k: "X", lo: 1e-4, hi: 1e-3 },
];

export function XrayChart({ pts, prev, height, ...c }: Common & { pts: Pt[]; prev: Pt[]; height: number }) {
  const m = c.compact ? MM : M;
  const hi = Math.max(1e-3, (max(pts, (d) => d.v) ?? 1e-6) * 1.5);
  const lo = Math.min(1e-7, Math.pow(10, Math.floor(Math.log10(min(pts, (d) => d.v) ?? 1e-7))));
  const y = useMemo(() => scaleLog().domain([lo, hi]).range([height - m.b, m.t]).clamp(true), [lo, hi, height, m.b, m.t]);
  const ln = line<Pt>().x((d) => c.x(d.t)).y((d) => y(d.v));
  const x0 = m.l;
  const x1 = c.width - m.r;
  return (
    <svg width={c.width} height={height} aria-hidden="true" className="block overflow-visible">
      {BANDS.filter((b) => b.hi > lo).map((b, i) => (
        <g key={b.k}>
          {i % 2 === 1 && <rect x={x0} width={x1 - x0} y={y(b.hi)} height={y(b.lo) - y(b.hi)} fill="var(--text)" fillOpacity={0.025} />}
          <line x1={x0} x2={x1} y1={y(b.lo)} y2={y(b.lo)} stroke="var(--line)" />
          <text x={x1 + 10} y={(y(b.lo) + y(b.hi)) / 2} dy="0.35em" className="mono" fontSize={11} fill="var(--text)">
            {b.k}
          </text>
        </g>
      ))}
      {[1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3].filter((t) => t >= lo).map((t) => (
        <text key={t} x={x0 - 8} y={y(t)} dy="0.32em" textAnchor="end" className="mono" fontSize={10} fill="var(--muted)">
          {`1e${Math.round(Math.log10(t))}`}
        </text>
      ))}
      {prev.length > 1 && <path d={ln(prev) ?? ""} fill="none" stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" />}
      {pts.length > 1 && <path d={ln(pts) ?? ""} fill="none" stroke="var(--solar)" strokeWidth={1.6} strokeLinejoin="round" />}
      <Crosshair x={c.x} hoverT={c.hoverT} h={height} />
      {c.hoverT != null && (() => {
        const p = nearest(pts, c.hoverT, 20 * 60_000);
        return p ? <circle cx={c.x(p.t)} cy={y(p.v)} r={4} fill="var(--solar)" stroke="var(--ink)" strokeWidth={2} /> : null;
      })()}
    </svg>
  );
}

/* ---------------------------------------------------------------- Kp bars */

export function gFromKp(kp: number) {
  const thirds = Math.round(kp * 3) / 3;
  return Math.max(0, Math.min(5, Math.floor(thirds + 1 / 3 + 1e-6) - 4));
}

export function KpChart({ pts, prev, height, ...c }: Common & { pts: Pt[]; prev: Pt[]; height: number }) {
  const m = c.compact ? MM : M;
  const y = scaleLinear().domain([0, 9]).range([height - m.b, m.t]);
  const x0 = m.l;
  const x1 = c.width - m.r;
  const step = 3 * 3600_000;
  const [d0, d1] = c.x.domain().map(Number);
  const vis = pts.filter((p) => p.t + step > d0 && p.t < d1);
  const hov = c.hoverT != null ? vis.find((p) => c.hoverT! >= p.t && c.hoverT! < p.t + step) : undefined;
  return (
    <svg width={c.width} height={height} aria-hidden="true" className="block overflow-visible">
      <YGrid ticks={[0, 3, 6, 9]} y={y} x0={x0} x1={x1} fmt={(v) => String(v)} />
      {prev
        .filter((p) => p.t + step > d0 && p.t < d1)
        .map((p) => {
          const a = Math.max(x0, c.x(p.t));
          const b = Math.min(x1, c.x(p.t + step));
          return <line key={`p${p.t}`} x1={a + 1} x2={b - 1} y1={y(p.v)} y2={y(p.v)} stroke="var(--muted)" strokeDasharray="3 2" />;
        })}
      {vis.map((p) => {
        const a = Math.max(x0, c.x(p.t));
        const b = Math.min(x1, c.x(p.t + step));
        const g = gFromKp(p.v);
        const w = Math.max(1, b - a - 2);
        return (
          <rect
            key={p.t}
            x={a + 1}
            width={w}
            y={y(p.v)}
            height={Math.max(1, y(0) - y(p.v))}
            fill={g ? `var(--sev-${g})` : "var(--aurora)"}
            fillOpacity={g ? 0.95 : hov === p ? 0.75 : 0.45}
          />
        );
      })}
      <line x1={x0} x2={x1} y1={y(5)} y2={y(5)} stroke="var(--text)" strokeDasharray="5 4" strokeOpacity={0.8} />
      <text x={x1 + 6} y={y(5)} dy="0.32em" className="mono" fontSize={10} fill="var(--text)">
        G1
      </text>
      <Crosshair x={c.x} hoverT={c.hoverT} h={height} />
    </svg>
  );
}

/* ---------------------------------------------------------------- generic line */

export function LineChart({
  pts,
  prev,
  height,
  color = "var(--text)",
  zeroLine = false,
  shadeBelowZero = false,
  ...c
}: Common & { pts: Pt[]; prev: Pt[]; height: number; color?: string; zeroLine?: boolean; shadeBelowZero?: boolean }) {
  const m = c.compact ? MM : M;
  const all = prev.length ? [...pts, ...prev] : pts;
  const [lo, hi] = extent(all, (d) => d.v) as [number | undefined, number | undefined];
  let dom: [number, number] = [lo ?? 0, hi ?? 1];
  if (zeroLine) {
    const a = Math.max(Math.abs(dom[0]), Math.abs(dom[1]), 5);
    dom = [-a, a];
  } else {
    const padv = (dom[1] - dom[0]) * 0.15 || 20;
    dom = [Math.max(0, dom[0] - padv), dom[1] + padv];
  }
  const y = scaleLinear().domain(dom).range([height - m.b, m.t]).nice(4);
  const x0 = m.l;
  const x1 = c.width - m.r;
  const ln = line<Pt>().x((d) => c.x(d.t)).y((d) => y(d.v));
  const south = area<Pt>()
    .x((d) => c.x(d.t))
    .y0(y(0))
    .y1((d) => y(Math.min(0, d.v)));
  const ticks = y.ticks(zeroLine ? 4 : 3);
  const p = c.hoverT != null ? nearest(pts, c.hoverT, 30 * 60_000) : null;
  return (
    <svg width={c.width} height={height} aria-hidden="true" className="block overflow-visible">
      <YGrid ticks={ticks} y={y} x0={x0} x1={x1} fmt={(v) => (zeroLine && v > 0 ? `+${v}` : String(v))} />
      {shadeBelowZero && pts.length > 1 && <path d={south(pts) ?? ""} fill="var(--sev-2)" fillOpacity={0.22} />}
      {zeroLine && <line x1={x0} x2={x1} y1={y(0)} y2={y(0)} stroke="var(--line-strong)" />}
      {shadeBelowZero && (
        <>
          <text x={x1 + 6} y={y(dom[1] * 0.6)} className="mono" fontSize={9} fill="var(--muted)">
            N
          </text>
          <text x={x1 + 6} y={y(dom[0] * 0.6)} className="mono" fontSize={9} fill="var(--muted)">
            S
          </text>
        </>
      )}
      {prev.length > 1 && <path d={ln(prev) ?? ""} fill="none" stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" />}
      {pts.length > 1 && <path d={ln(pts) ?? ""} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />}
      <Crosshair x={c.x} hoverT={c.hoverT} h={height} />
      {p && <circle cx={c.x(p.t)} cy={y(p.v)} r={4} fill={color} stroke="var(--ink)" strokeWidth={2} />}
    </svg>
  );
}

export function makeX(start: string, end: string, width: number, compact: boolean) {
  const m = compact ? MM : M;
  return scaleUtc()
    .domain([new Date(start), new Date(end)])
    .range([m.l, Math.max(m.l + 10, width - m.r)]);
}

export function summary(pts: Pt[]) {
  if (!pts.length) return null;
  const hi = pts.reduce((a, b) => (b.v > a.v ? b : a));
  const lo = pts.reduce((a, b) => (b.v < a.v ? b : a));
  return { hi, lo, last: pts[pts.length - 1], minV: min(pts, (d) => d.v) };
}
