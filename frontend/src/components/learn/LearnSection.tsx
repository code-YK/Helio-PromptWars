"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Term } from "@/components/glossary/Glossary";
import { SectionHead } from "@/components/sections/SectionHead";
import { ProvBadge } from "@/components/ui/Provenance";
import { loadGsapIdle, prefersReducedMotion } from "@/lib/motion";

const STEPS: { key: string; title: string; body: React.ReactNode }[] = [
  {
    key: "light",
    title: "Light arrives first",
    body: (
      <>
        The Sun's surface erupts in a <Term id="solar-flare">solar flare</Term>, and its light and{" "}
        <Term id="x-ray-flux">X-rays</Term> reach Earth in about 8 minutes.
      </>
    ),
  },
  {
    key: "travel",
    title: "Matter takes longer",
    body: (
      <>
        The <Term id="solar-wind">solar wind</Term> and clouds of magnetised gas called <Term id="cme">CMEs</Term> are far
        slower, typically taking one to four days to cross the same distance.
      </>
    ),
  },
  {
    key: "shield",
    title: "Earth has a shield",
    body: (
      <>
        Earth's magnetic field, the <Term id="magnetosphere">magnetosphere</Term>, usually deflects that flow around the planet.
      </>
    ),
  },
  {
    key: "couple",
    title: "Sometimes energy gets in",
    body: (
      <>
        When the wind's magnetic field points south (<Term id="bz">negative Bz</Term>), energy can couple in, and a{" "}
        <Term id="geomagnetic-storm">geomagnetic storm</Term> can follow.
      </>
    ),
  },
  {
    key: "systems",
    title: "What may be affected",
    body: (
      <>
        <Term id="hf-radio">HF radio</Term>, <Term id="gnss">GNSS</Term> accuracy, satellites, power grids and{" "}
        <Term id="aurora">aurora</Term> visibility may be affected, depending on location, time and equipment.
      </>
    ),
  },
];

/* --------------------------------------------------------------- scene geometry */

const EX = 745;
const EY = 330;
const ER = 24;

function dipolePath(L: number, side: 1 | -1, squeeze: number) {
  const pts: string[] = [];
  for (let k = 0; k <= 48; k++) {
    const lam = 0.16 + (k / 48) * (Math.PI - 0.32);
    const r = L * Math.sin(lam) ** 2;
    const x = EX + side * r * Math.sin(lam) * (side < 0 ? squeeze : 1 + L / 9);
    const y = EY - r * Math.cos(lam);
    pts.push(`${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join("");
}

const MP = (() => {
  // magnetopause: nose 92 px sunward of Earth, flaring back
  const pts: string[] = [];
  for (let th = -2.05; th <= 2.05; th += 0.05) {
    const r = 128 * Math.pow(2 / (1 + Math.cos(th)), 0.6);
    pts.push(`${pts.length ? "L" : "M"}${(EX - r * Math.cos(th)).toFixed(1)} ${(EY + r * Math.sin(th)).toFixed(1)}`);
  }
  return pts.join("");
})();

const DEFLECT = [-150, -105, -62, 62, 105, 150].map((dy) => {
  const y0 = EY + dy;
  const away = Math.sign(dy) * (190 - Math.abs(dy)) * 0.55;
  return `M150 ${y0} L560 ${y0} C 650 ${y0}, 690 ${y0 + away}, 760 ${y0 + away * 1.25} S 980 ${y0 + away * 1.6}, 1000 ${y0 + away * 1.6}`;
});

const subscribeNarrow = (cb: () => void) => {
  const mq = window.matchMedia("(max-width: 640px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

function Scene() {
  // phones: crop to the Earth side so labels stay readable (CSS enlarges them too)
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia("(max-width: 640px)").matches, () => false);
  return (
    <svg viewBox={narrow ? "60 40 940 600" : "0 0 1000 660"} className="h-full w-full" role="img" aria-labelledby="learn-scene-title">
      <title id="learn-scene-title">
        Diagram: flare light crossing from the Sun to Earth, a CME and the solar wind following, Earth's magnetosphere deflecting
        them, energy coupling in to light the aurora, and the systems that may be affected. Not to scale.
      </title>
      {/* Sun */}
      <g>
        <circle cx={-300} cy={EY} r={420} fill="var(--solar)" fillOpacity={0.08} />
        {[0, 9, 22, 40, 62].map((d, i) => (
          <circle key={d} cx={-300} cy={EY} r={420 + d} fill="none" stroke="var(--solar)" strokeOpacity={i ? 0.45 - i * 0.08 : 0.95} />
        ))}
        <text x={84} y={66} className="mono" fontSize={12} fill="var(--muted)">
          SUN
        </text>
      </g>

      {/* step 1: flare + light ray */}
      <g data-l="flare">
        <circle cx={121} cy={EY - 80} r={9} fill="var(--solar)" />
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return <line key={i} x1={121 + Math.cos(a) * 14} y1={EY - 80 + Math.sin(a) * 14} x2={121 + Math.cos(a) * 26} y2={EY - 80 + Math.sin(a) * 26} stroke="var(--solar)" />;
        })}
      </g>
      <line data-l="ray" x1={135} y1={EY - 80} x2={EX - ER - 4} y2={EY - 6} stroke="var(--solar)" strokeWidth={1.5} />
      <g data-l="ray-label">
        <text x={440} y={EY - 64} className="mono" fontSize={14} fill="var(--text)" transform={`rotate(4.4 440 ${EY - 64})`}>
          light · about 8 min 20 s
        </text>
      </g>

      {/* step 2: solar wind + CME */}
      <g data-l="wind" stroke="var(--text)" strokeOpacity={0.45} strokeDasharray="2 10" className="learn-flow">
        {[-200, -140, -80, -20, 40, 100, 160, 220].map((dy) => (
          <line key={dy} x1={150} x2={620} y1={EY + dy} y2={EY + dy} />
        ))}
      </g>
      <g data-l="cme">
        <path d={`M190 ${EY - 150} Q 330 ${EY} 190 ${EY + 150}`} fill="none" stroke="var(--text)" strokeWidth={1.5} />
        <path d={`M175 ${EY - 120} Q 290 ${EY} 175 ${EY + 120}`} fill="none" stroke="var(--text)" strokeOpacity={0.5} />
        <path d={`M163 ${EY - 90} Q 252 ${EY} 163 ${EY + 90}`} fill="none" stroke="var(--text)" strokeOpacity={0.3} />
        <text x={210} y={EY + 190} className="mono" fontSize={13} fill="var(--text)">
          CME · typically 1–4 days
        </text>
      </g>

      {/* step 3: magnetosphere shield */}
      <g data-l="shield">
        <path d={MP} fill="none" stroke="var(--text)" strokeOpacity={0.7} />
        {[1.5, 2.6, 3.8, 5.1, 6.3].map((L) => (
          <g key={L} stroke="var(--text)" strokeOpacity={0.55} fill="none">
            <path d={dipolePath(L * 19, -1, 0.82)} />
            <path d={dipolePath(L * 19, 1, 0.7)} />
          </g>
        ))}
        <text x={EX - 205} y={EY - 205} className="mono" fontSize={12} fill="var(--muted)">
          MAGNETOSPHERE
        </text>
      </g>
      <g data-l="deflect" stroke="var(--text)" strokeOpacity={0.4} fill="none" strokeDasharray="2 10" className="learn-flow">
        {DEFLECT.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>

      {/* step 4: coupling + aurora */}
      <g data-l="couple">
        <circle cx={EX - 128} cy={EY} r={12} fill="none" stroke="var(--aurora)" />
        <path d={`M${EX - 136} ${EY - 8} l16 16 M${EX - 120} ${EY - 8} l-16 16`} stroke="var(--aurora)" />
        <path d={`M${EX - 128} ${EY - 14} C ${EX - 100} ${EY - 110}, ${EX - 30} ${EY - 80}, ${EX - 6} ${EY - 28}`} fill="none" stroke="var(--aurora)" strokeWidth={1.5} />
        <path d={`M${EX - 128} ${EY + 14} C ${EX - 100} ${EY + 110}, ${EX - 30} ${EY + 80}, ${EX - 6} ${EY + 28}`} fill="none" stroke="var(--aurora)" strokeWidth={1.5} />
        <text x={EX - 400} y={EY + 150} className="mono" fontSize={13} fill="var(--text)">
          Bz south → energy couples in
        </text>
      </g>
      <g data-l="aurora">
        <ellipse cx={EX} cy={EY - ER + 2} rx={20} ry={6} fill="var(--aurora)" fillOpacity={0.35} stroke="var(--aurora)" />
        <ellipse cx={EX} cy={EY + ER - 2} rx={20} ry={6} fill="var(--aurora)" fillOpacity={0.35} stroke="var(--aurora)" />
      </g>

      {/* Earth */}
      <g>
        <circle cx={EX} cy={EY} r={ER} fill="var(--ink)" stroke="var(--text)" />
        <path d={`M${EX} ${EY - ER} A ${ER} ${ER} 0 0 0 ${EX} ${EY + ER} Z`} fill="var(--text)" fillOpacity={0.18} />
        <text x={EX + 34} y={EY + 44} className="mono" fontSize={12} fill="var(--muted)">
          EARTH
        </text>
      </g>

      {/* step 5: systems */}
      <g data-l="systems" className="mono" fontSize={13} fill="var(--text)">
        <circle cx={EX} cy={EY} r={64} fill="none" stroke="var(--text)" strokeOpacity={0.3} strokeDasharray="1 4" />
        <rect x={EX + 41} y={EY - 53} width={8} height={8} fill="var(--text)" />
        {[
          { t: "Aurora", x: EX + 40, y: EY - 250, lx: EX + 4, ly: EY - 30 },
          { t: "HF radio", x: EX + 120, y: EY - 190, lx: EX + 18, ly: EY - 40 },
          { t: "Satellites", x: EX + 140, y: EY - 125, lx: EX + 52, ly: EY - 50 },
          { t: "GNSS accuracy", x: EX + 120, y: EY + 150, lx: EX + 40, ly: EY + 44 },
          { t: "Power grids", x: EX + 20, y: EY + 230, lx: EX + 4, ly: EY + 28 },
        ].map((s) => (
          <g key={s.t}>
            <line className="sys-label" x1={s.lx} y1={s.ly} x2={s.x - 4} y2={s.y - 4} stroke="var(--text)" strokeOpacity={0.55} />
            <text x={s.x} y={s.y} className="sys-label">
              {s.t}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export function LearnSection() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const st = stage.current;
    if (!el || !st || prefersReducedMotion()) return;
    const n = STEPS.length;
    let ctx: gsap.Context | null = null;
    let alive = true;
    void loadGsapIdle().then(({ gsap }) => {
      if (!alive) return;
      ctx = gsap.context(() => {
        st.dataset.armed = "1";
        const q = (k: string) => st.querySelectorAll(`[data-l="${k}"]`);
        const texts = st.querySelectorAll<HTMLElement>("[data-step]");
        const marks = st.querySelectorAll<HTMLElement>("[data-mark]");
        gsap.set(["[data-l=flare]", "[data-l=ray-label]", "[data-l=wind]", "[data-l=cme]", "[data-l=shield]", "[data-l=deflect]", "[data-l=couple]", "[data-l=aurora]", "[data-l=systems]"].map((s) => st.querySelector(s)), { opacity: 0 });
        gsap.set(q("ray"), { scaleX: 0, transformOrigin: "0% 50%", transformBox: "fill-box" });
        gsap.set(q("flare"), { scale: 0.2, transformOrigin: "50% 50%", transformBox: "fill-box" });
        gsap.set(texts, { autoAlpha: 0, y: 24 });
        gsap.set(texts[0], { autoAlpha: 1, y: 0 });

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: st,
            start: "top top",
            end: () => `+=${window.innerHeight * (n - 0.2)}`,
            pin: st,
            scrub: 0.7,
            onUpdate: (self) => {
              const active = Math.min(n - 1, Math.floor(self.progress * n));
              marks.forEach((m, i) => (m.dataset.on = i <= active ? "1" : "0"));
            },
          },
        });
        const swap = (i: number, at: number) => {
          tl.to(texts[i - 1], { autoAlpha: 0, y: -24, duration: 0.25 }, at).to(texts[i], { autoAlpha: 1, y: 0, duration: 0.25 }, at + 0.15);
        };
        // step 1
        tl.to(q("flare"), { opacity: 1, scale: 1, duration: 0.25 }, 0)
          .to(q("ray"), { scaleX: 1, duration: 0.5 }, 0.15)
          .to(q("ray-label"), { opacity: 1, duration: 0.2 }, 0.5);
        // step 2
        swap(1, 1);
        tl.to(q("ray"), { opacity: 0.25, duration: 0.3 }, 1)
          .to(q("flare"), { opacity: 0.3, duration: 0.3 }, 1)
          .to(q("wind"), { opacity: 1, duration: 0.3 }, 1.05)
          .to(q("cme"), { opacity: 1, duration: 0.2 }, 1.1)
          .fromTo(q("cme"), { x: 0 }, { x: 300, duration: 0.8 }, 1.1);
        // step 3
        swap(2, 2);
        tl.to(q("shield"), { opacity: 1, duration: 0.4 }, 2)
          .to(q("wind"), { opacity: 0, duration: 0.3 }, 2.1)
          .to(q("deflect"), { opacity: 1, duration: 0.4 }, 2.15)
          .to(q("cme"), { opacity: 0, duration: 0.3 }, 2.2)
          .to(q("ray-label"), { opacity: 0, duration: 0.2 }, 2.2);
        // step 4
        swap(3, 3);
        tl.to(q("couple"), { opacity: 1, duration: 0.35 }, 3.05).to(q("aurora"), { opacity: 1, duration: 0.35 }, 3.3);
        // step 5
        swap(4, 4);
        tl.to(q("systems"), { opacity: 1, duration: 0.4 }, 4.05).to({}, { duration: 0.6 }, 4.4);
      }, el);
    });
    return () => {
      alive = false;
      ctx?.revert();
      delete st.dataset.armed;
    };
  }, []);

  return (
    <section ref={root} id="learn" aria-labelledby="learn-title" className="scroll-mt-6 pt-28 md:pt-36">
      <div className="wrap">
        <SectionHead
          id="learn"
          eyebrow="How it works"
          title="From the Sun to your sky"
          lede="Five steps, one picture. Scroll to move through them. Timings vary from event to event; these are typical."
          aside={<ProvBadge kind="explanation_rule" />}
        />
      </div>
      <div ref={stage} className="learn-stage">
        <div className="wrap grid h-full gap-6 lg:grid-cols-12 lg:items-center lg:gap-12">
          <div className="learn-text lg:col-span-4">
            <ol className="learn-steps" data-testid="learn-steps">
              {STEPS.map((s, i) => (
                <li key={s.key} data-step={i} className="learn-step">
                  <p className="mono mb-3 text-[0.75rem] text-solar">
                    {i + 1} / {STEPS.length}
                  </p>
                  <h3 className="mb-3 text-[clamp(1.6rem,2.6vw,2.4rem)] font-medium leading-[1.02] tracking-[-0.035em]">{s.title}</h3>
                  <p className="max-w-[28rem] text-[1.08rem] leading-relaxed text-muted">{s.body}</p>
                </li>
              ))}
            </ol>
            <div className="learn-marks mt-8 hidden gap-1.5" aria-hidden="true">
              {STEPS.map((s) => (
                <span key={s.key} data-mark className="h-[2px] w-10 bg-line-strong transition-colors duration-300" />
              ))}
            </div>
          </div>
          <div className="learn-scene border border-line lg:col-span-8">
            <Scene />
            <p className="border-t border-line px-4 py-2.5 text-[0.8rem] text-muted">Illustration, not to scale.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
