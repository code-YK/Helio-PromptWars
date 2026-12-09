"use client";

import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { Term } from "@/components/glossary/Glossary";
import { ProvBadge } from "@/components/ui/Provenance";

const MagnetosphereCanvas = dynamic(() => import("@/components/hero/MagnetosphereCanvas"), { ssr: false });

const PRESETS = [
  { label: "Quiet day", speed: 380, bz: 3 },
  { label: "Fast wind, Bz north", speed: 720, bz: 6 },
  { label: "Slow wind, Bz south", speed: 400, bz: -12 },
  { label: "Like 10–11 May 2024", speed: 750, bz: -45 },
];

function Slider({ label, unit, min, max, step, value, onChange, testid, valueText }: {
  label: React.ReactNode; unit: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; testid: string; valueText: string;
}) {
  const id = useId();
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="eyebrow">
          {label}
        </label>
        <span className="mono text-[1.4rem] tracking-[-0.02em]">
          {value > 0 && unit === "nT" ? "+" : ""}
          {value}
          <span className="ml-1 text-[0.75rem] text-muted">{unit}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={valueText}
        data-testid={testid}
        className="helio-range w-full"
      />
      <div className="mono mt-1 flex justify-between text-[0.68rem] text-faint">
        <span>
          {min} {unit}
        </span>
        <span>
          {max > 0 && unit === "nT" ? "+" : ""}
          {max} {unit}
        </span>
      </div>
    </div>
  );
}

function describe(speed: number, bz: number) {
  const lines: string[] = [];
  if (bz >= 0) lines.push("Bz points north. The magnetosphere stays mostly closed, so little of the wind's energy gets in.");
  else if (bz > -10) lines.push("Bz points south. Some energy can couple in, and the aurora oval can widen a little.");
  else lines.push("Bz points strongly south. Energy can couple in efficiently, and the aurora oval can expand toward the equator.");
  if (speed >= 600) lines.push("The wind is fast, so it pushes harder and the magnetopause sits closer to Earth.");
  else lines.push("The wind is near its typical speed, so the magnetopause sits at its usual distance.");
  if (bz <= -10 && speed >= 600) lines.push("Fast wind with strongly southward Bz has been associated with strong geomagnetic storms.");
  return lines;
}

export function ClassroomDiagram() {
  const [speed, setSpeed] = useState(400);
  const [bz, setBz] = useState(2);
  // Illustration only: a qualitative "activity" knob for the drawing, never shown as a Kp value.
  const activity = Math.max(0, Math.min(9, 1 + (Math.max(0, -bz) * speed) / 400 / 5.5));

  return (
    <section aria-labelledby="diagram-title" className="wrap pt-10">
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-8 lg:col-span-4">
          <div>
            <h2 id="diagram-title" className="h3 mb-3">
              Try it: push on the magnetosphere
            </h2>
            <p className="text-muted">
              Change the <Term id="solar-wind">solar wind</Term> speed and the direction of its magnetic field, <Term id="bz">Bz</Term>, and
              watch how the <Term id="magnetosphere">magnetosphere</Term> responds.
            </p>
          </div>
          <Slider label="Solar wind speed" unit="km/s" min={250} max={950} step={10} value={speed} onChange={setSpeed} testid="slider-speed" valueText={`${speed} kilometres per second`} />
          <Slider
            label="Bz (north + / south −)"
            unit="nT"
            min={-50}
            max={50}
            step={1}
            value={bz}
            onChange={setBz}
            testid="slider-bz"
            valueText={`${Math.abs(bz)} nanotesla ${bz < 0 ? "south" : "north"}`}
          />
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setSpeed(p.speed);
                  setBz(p.bz);
                }}
                className="border border-line-strong px-3 py-1.5 text-[0.85rem] text-muted transition-colors hover:border-text hover:text-text"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div aria-live="polite" className="border-t border-line pt-5">
            <div className="mb-3 flex items-center gap-3">
              <span className="eyebrow">What you're seeing</span>
              <ProvBadge kind="explanation_rule" />
            </div>
            <ul className="space-y-2" data-testid="diagram-readout">
              {describe(speed, bz).map((l) => (
                <li key={l} className="text-[0.98rem] leading-snug">
                  {l}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <figure className="relative flex min-h-[28rem] flex-col border border-line lg:col-span-8 lg:min-h-[40rem]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="mono text-[0.68rem] uppercase tracking-[0.08em] text-muted">Sun to Earth · your settings</span>
            <span className="mono border border-current px-2 py-0.5 text-[0.68rem] uppercase tracking-[0.08em] text-text" data-testid="not-forecast">
              Illustration, not a forecast
            </span>
          </div>
          <div className="relative flex-1">
            <MagnetosphereCanvas
              className="absolute inset-0 h-full w-full"
              speed={speed}
              density={6}
              kp={activity}
              bz={bz}
              flareLetter={null}
              label={`Illustration of the magnetosphere with a ${speed} km/s solar wind and Bz ${bz} nanotesla. Illustration, not a forecast.`}
            />
          </div>
          <figcaption className="border-t border-line px-4 py-3 text-[0.8rem] text-muted">
            Not to scale. The response is qualitative; real storms depend on much more than these two values.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
