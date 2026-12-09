"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SectionHead } from "@/components/sections/SectionHead";
import { LevelChip } from "@/components/ui/Level";
import { ProvBadge } from "@/components/ui/Provenance";
import { Stamp } from "@/components/ui/Stamp";
import type { Series, Timeline, Window } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { KpChart, LineChart, XAxis, XrayChart, gFromKp, makeX, nearest, summary, tipTime, toPts, type Pt } from "./charts";

const WINDOWS: { id: Window; label: string }[] = [
  { id: "6h", label: "6 h" },
  { id: "24h", label: "24 h" },
  { id: "3d", label: "3 days" },
  { id: "7d", label: "7 days" },
];

function flareClass(v: number) {
  const bands: [string, number][] = [["X", 1e-4], ["M", 1e-5], ["C", 1e-6], ["B", 1e-7], ["A", 1e-8]];
  for (const [k, b] of bands) if (v >= b) return `${k}${(Math.floor((v / b) * 10) / 10).toFixed(1)}`;
  return "<A1";
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

interface PanelProps {
  title: string;
  unit?: string;
  series?: Series | null;
  pts: Pt[];
  hoverT: number | null;
  setHover: (t: number | null) => void;
  stepMs: number;
  domain: [number, number];
  valueText: (p: Pt) => string;
  alt: string;
  children: (w: number) => React.ReactNode;
  legend?: React.ReactNode;
  testid: string;
  gapMs: number;
}

function ChartPanel({ title, unit, series, pts, hoverT, setHover, stepMs, domain, valueText, alt, children, legend, testid, gapMs }: PanelProps) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const compact = w < 560;
  const p = hoverT != null ? nearest(pts, hoverT, gapMs) : null;
  const x = w ? makeX(new Date(domain[0]).toISOString(), new Date(domain[1]).toISOString(), w, compact) : null;

  const fromEvent = (clientX: number) => {
    if (!ref.current || !x) return;
    const r = ref.current.getBoundingClientRect();
    const t = +x.invert(clientX - r.left);
    setHover(Math.min(domain[1], Math.max(domain[0], t)));
  };

  const onKey = (e: React.KeyboardEvent) => {
    const cur = hoverT ?? domain[1];
    let next: number | null = null;
    if (e.key === "ArrowLeft") next = cur - stepMs;
    if (e.key === "ArrowRight") next = cur + stepMs;
    if (e.key === "Home") next = domain[0];
    if (e.key === "End") next = domain[1];
    if (e.key === "Escape") return setHover(null);
    if (next != null) {
      e.preventDefault();
      setHover(Math.min(domain[1], Math.max(domain[0], next)));
    }
  };

  const tipX = p && x ? Math.min(Math.max(x(p.t), 90), w - 90) : 0;

  return (
    <figure className="border-b border-line py-4 last:border-b-0" data-testid={testid}>
      <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
        <span className="flex items-baseline gap-2">
          <span className="text-[0.98rem] font-medium">{title}</span>
          {unit && <span className="mono text-[0.72rem] text-muted">{unit}</span>}
        </span>
        <span className="flex items-center gap-4">
          {legend}
          {series && <ProvBadge kind={series.provenance} />}
        </span>
      </figcaption>
      <div
        ref={ref}
        className="relative touch-pan-y focus-visible:outline-offset-[-2px]"
        tabIndex={0}
        role="img"
        aria-label={alt}
        onPointerMove={(e) => fromEvent(e.clientX)}
        onPointerDown={(e) => fromEvent(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {x && children(w)}
        {p && x && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 -translate-y-[calc(100%+4px)] whitespace-nowrap border border-line-strong bg-panel px-2.5 py-1.5"
            style={{ left: tipX }}
          >
            <span className="mono block text-[0.72rem] text-muted">{tipTime(p.t)}</span>
            <span className="mono block text-[0.82rem] text-text">{valueText(p)}</span>
            {series && <span className="block text-[0.68rem] text-faint">{series.source}</span>}
          </div>
        )}
      </div>
    </figure>
  );
}

function DataTable({ series, fmt }: { series?: Series | null; fmt: (v: number) => string }) {
  if (!series) return null;
  return (
    <div className="max-h-72 overflow-auto border border-line" data-lenis-prevent>
      <table className="w-full text-left text-[0.82rem]">
        <caption className="border-b border-line bg-panel px-3 py-2 text-left">
          <span className="font-medium">{series.label}</span> <span className="text-muted">· {series.source}</span>
        </caption>
        <thead className="sticky top-0 bg-panel">
          <tr>
            <th scope="col" className="eyebrow px-3 py-2 font-normal">
              Time (UTC)
            </th>
            <th scope="col" className="eyebrow px-3 py-2 text-right font-normal">
              Value {series.unit && `(${series.unit})`}
            </th>
          </tr>
        </thead>
        <tbody className="mono">
          {series.points
            .filter((p) => p.v != null)
            .map((p) => (
              <tr key={p.t} className="border-t border-line">
                <td className="px-3 py-1.5">{p.t.replace("T", " ").replace("Z", "")}</td>
                <td className="px-3 py-1.5 text-right">{fmt(p.v as number)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex border border-line-strong">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          data-testid={`window-${o.id}`}
          onClick={() => onChange(o.id)}
          className={`mono px-3.5 py-2 text-[0.75rem] uppercase tracking-[0.06em] transition-colors [&:not(:first-child)]:border-l [&:not(:first-child)]:border-line-strong ${
            value === o.id ? "bg-text text-ink" : "text-muted hover:text-text"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, set, children, testid }: { on: boolean; set: (v: boolean) => void; children: React.ReactNode; testid: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} data-testid={testid} className="group inline-flex min-h-[2.75rem] items-center gap-2.5 text-[0.9rem] text-muted hover:text-text">
      <span className="relative inline-block h-[14px] w-[26px] border border-current">
        <span className={`absolute top-[2px] h-[8px] w-[8px] transition-all duration-300 ${on ? "left-[14px] bg-solar" : "left-[2px] bg-current"}`} />
      </span>
      {children}
    </button>
  );
}

export function TimelineSection() {
  const [win, setWin] = useState<Window>("24h");
  const [compare, setCompare] = useState(false);
  const [table, setTable] = useState(false);
  const [hoverT, setHover] = useState<number | null>(null);
  const { data, error, loading } = useApi<Timeline>("/api/timeline", { window: win });

  const d = data;
  const xray = useMemo(() => toPts(d?.xray), [d]);
  const kp = useMemo(() => toPts(d?.kp), [d]);
  const wind = useMemo(() => toPts(d?.wind_speed), [d]);
  const bz = useMemo(() => toPts(d?.bz), [d]);
  const prevX = useMemo(() => (compare ? toPts(d?.previous?.xray) : []), [d, compare]);
  const prevK = useMemo(() => (compare ? toPts(d?.previous?.kp) : []), [d, compare]);
  const prevW = useMemo(() => (compare ? toPts(d?.previous?.wind_speed) : []), [d, compare]);
  const domain: [number, number] = d ? [Date.parse(d.start), Date.parse(d.end)] : [0, 1];
  const span = domain[1] - domain[0];
  const stepMs = span / 96;
  const long = win === "3d" || win === "7d";
  const gap = Math.max(10 * 60_000, span / 200);

  const sx = summary(xray);
  const sk = summary(kp);
  const sw = summary(wind);
  const sb = summary(bz);
  const prevAvailable = Object.keys(d?.previous ?? {}).length > 0;

  const prevLegend = compare && prevAvailable ? (
    <span className="mono flex items-center gap-3 text-[0.68rem] uppercase tracking-[0.06em] text-muted">
      <span className="flex items-center gap-1.5">
        <svg width="16" height="2" aria-hidden="true">
          <line x1="0" x2="16" y1="1" y2="1" stroke="var(--text)" strokeWidth="2" />
        </svg>
        This window
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="16" height="2" aria-hidden="true">
          <line x1="0" x2="16" y1="1" y2="1" stroke="var(--muted)" strokeDasharray="3 3" />
        </svg>
        Previous
      </span>
    </span>
  ) : null;

  return (
    <section id="timeline" aria-labelledby="timeline-title" className="wrap scroll-mt-6 pt-28 md:pt-36">
      <SectionHead
        id="timeline"
        eyebrow="Recent history"
        title="What the instruments saw"
        lede="Flare X-rays, the planetary Kp index and the solar wind, on one shared clock. Hover, tap or use the arrow keys to read exact values."
      />
      <div className="mb-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <Segmented value={win} options={WINDOWS} onChange={setWin} label="Time window" />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Toggle on={compare} set={setCompare} testid="toggle-compare">
            Compare with previous window
          </Toggle>
          <Toggle on={table} set={setTable} testid="toggle-table">
            View as table
          </Toggle>
        </div>
      </div>
      {compare && d && !prevAvailable && (
        <p className="mb-4 text-[0.9rem] text-muted">The previous {WINDOWS.find((w) => w.id === win)?.label} is outside the data NOAA provides here, so there's nothing to compare yet.</p>
      )}
      {error && !d && <p className="panel p-6 text-muted">The charts couldn't load. Try a different window or reload the page.</p>}

      <div className={`grid gap-6 lg:grid-cols-12 ${loading ? "opacity-70 transition-opacity" : ""}`} aria-busy={loading}>
        <div className="panel px-4 lg:col-span-8" data-testid="charts">
          {d && !table && (
            <>
              <ChartPanel
                testid="chart-xray"
                title="X-ray flux"
                unit="W/m², log scale"
                series={d.xray}
                pts={xray}
                hoverT={hoverT}
                setHover={setHover}
                stepMs={stepMs}
                domain={domain}
                gapMs={gap}
                legend={prevLegend}
                valueText={(p) => `${flareClass(p.v)} · ${p.v.toExponential(2)} W/m²`}
                alt={sx ? `X-ray flux, ${win}. Peak ${flareClass(sx.hi.v)} at ${tipTime(sx.hi.t)}. Latest ${flareClass(sx.last.v)}.` : "X-ray flux: no data in this window."}
              >
                {(w) => <XrayChart x={makeX(d.start, d.end, w, w < 560)} width={w} compact={w < 560} hoverT={hoverT} pts={xray} prev={prevX} height={w < 560 ? 170 : 210} />}
              </ChartPanel>
              <ChartPanel
                testid="chart-kp"
                title="Kp index"
                unit="3-hour, 0–9"
                series={d.kp}
                pts={kp}
                hoverT={hoverT}
                setHover={setHover}
                stepMs={stepMs}
                domain={domain}
                gapMs={3 * 3600_000}
                legend={
                  <span className="mono hidden items-center gap-3 text-[0.68rem] uppercase tracking-[0.06em] text-muted sm:flex">
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 bg-aurora opacity-60" aria-hidden="true" />
                      Below G1
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2" style={{ background: "var(--sev-3)" }} aria-hidden="true" />
                      G1–G5 colour
                    </span>
                    <ProvBadge kind="derived" />
                  </span>
                }
                valueText={(p) => {
                  const g = gFromKp(p.v);
                  return `Kp ${p.v.toFixed(2)} · ${g ? `G${g} range (derived)` : "below G1"}`;
                }}
                alt={sk ? `Kp index, ${win}. Highest ${sk.hi.v.toFixed(2)} at ${tipTime(sk.hi.t)}. Latest ${sk.last.v.toFixed(2)}. Dashed line marks Kp 5, the G1 threshold.` : "Kp: no data in this window."}
              >
                {(w) => <KpChart x={makeX(d.start, d.end, w, w < 560)} width={w} compact={w < 560} hoverT={hoverT} pts={kp} prev={prevK} height={w < 560 ? 120 : 150} />}
              </ChartPanel>
              <ChartPanel
                testid="chart-wind"
                title="Solar wind speed"
                unit="km/s"
                series={d.wind_speed}
                pts={wind}
                hoverT={hoverT}
                setHover={setHover}
                stepMs={stepMs}
                domain={domain}
                gapMs={gap * 2}
                valueText={(p) => `${p.v.toFixed(0)} km/s`}
                alt={sw ? `Solar wind speed, ${win}. Ranged from ${sw.lo.v.toFixed(0)} to ${sw.hi.v.toFixed(0)} km/s. Latest ${sw.last.v.toFixed(0)} km/s.` : "Solar wind: no data in this window."}
              >
                {(w) => <LineChart x={makeX(d.start, d.end, w, w < 560)} width={w} compact={w < 560} hoverT={hoverT} pts={wind} prev={prevW} height={w < 560 ? 110 : 130} />}
              </ChartPanel>
              <ChartPanel
                testid="chart-bz"
                title="Magnetic field Bz"
                unit="nT · south shaded"
                series={d.bz}
                pts={bz}
                hoverT={hoverT}
                setHover={setHover}
                stepMs={stepMs}
                domain={domain}
                gapMs={gap * 2}
                valueText={(p) => `${p.v > 0 ? "+" : ""}${p.v.toFixed(1)} nT · ${p.v < 0 ? "south" : "north"}`}
                alt={sb ? `Bz, ${win}. Most southward ${sb.lo.v.toFixed(1)} nT at ${tipTime(sb.lo.t)}. Latest ${sb.last.v.toFixed(1)} nT.` : "Bz: no data in this window."}
              >
                {(w) => (
                  <>
                    <LineChart x={makeX(d.start, d.end, w, w < 560)} width={w} compact={w < 560} hoverT={hoverT} pts={bz} prev={[]} height={w < 560 ? 100 : 120} zeroLine shadeBelowZero />
                    <XAxis x={makeX(d.start, d.end, w, w < 560)} width={w} compact={w < 560} long={long} />
                  </>
                )}
              </ChartPanel>
            </>
          )}
          {d && table && (
            <div className="space-y-4 py-4" data-testid="timeline-table">
              <DataTable series={d.xray} fmt={(v) => `${v.toExponential(2)} (${flareClass(v)})`} />
              <DataTable series={d.kp} fmt={(v) => v.toFixed(2)} />
              <DataTable series={d.wind_speed} fmt={(v) => v.toFixed(0)} />
              <DataTable series={d.bz} fmt={(v) => v.toFixed(1)} />
            </div>
          )}
          {!d && !error && <div className="h-[40rem] animate-pulse" aria-hidden="true" />}
        </div>

        <aside className="lg:col-span-4" aria-labelledby="events-title">
          <div className="panel h-full">
            <h3 id="events-title" className="flex items-center justify-between border-b border-line px-5 py-4">
              <span className="text-[0.98rem] font-medium">Events in this window</span>
              <span className="mono text-[0.72rem] text-muted">{d?.events.length ?? 0}</span>
            </h3>
            {d && d.events.length === 0 && <p className="px-5 py-6 text-muted">No NOAA alerts or M/X-class flares in this window. Quiet.</p>}
            <ol className="max-h-[42rem] overflow-y-auto" data-lenis-prevent data-testid="event-list">
              {d?.events.slice(0, 60).map((e) => {
                const lvl = e.level?.match(/^([RSG])(\d)$/);
                return (
                  <li key={e.id} className="border-b border-line px-5 py-3.5 last:border-b-0">
                    <div className="mb-1 flex items-center justify-between gap-3">
                      {lvl ? (
                        <LevelChip scale={lvl[1]} level={Number(lvl[2])} label={["", "Minor", "Moderate", "Strong", "Severe", "Extreme"][Number(lvl[2])]} />
                      ) : (
                        <span className="mono text-[0.72rem] uppercase tracking-[0.06em] text-muted">{e.kind === "flare" ? e.level : e.kind}</span>
                      )}
                      <ProvBadge kind={e.provenance} />
                    </div>
                    <p className="text-[0.92rem] leading-snug">{e.label}</p>
                    <Stamp iso={e.time} className="!text-[0.7rem]" />
                  </li>
                );
              })}
            </ol>
          </div>
        </aside>
      </div>
    </section>
  );
}
