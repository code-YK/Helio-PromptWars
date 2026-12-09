import { brand } from "@/config/brand";
import { PROVENANCE, ProvGlyph } from "@/components/ui/Provenance";
import type { Provenance } from "@/lib/types";

const SOURCES = [
  { label: "NOAA SWPC alerts, watches and warnings", href: "https://www.swpc.noaa.gov/products/alerts-watches-and-warnings" },
  { label: "NOAA space weather scales", href: "https://www.swpc.noaa.gov/noaa-scales-explanation" },
  { label: "GOES X-ray flux", href: "https://www.swpc.noaa.gov/products/goes-x-ray-flux" },
  { label: "Planetary K-index", href: "https://www.swpc.noaa.gov/products/planetary-k-index" },
  { label: "Real-time solar wind", href: "https://www.swpc.noaa.gov/products/real-time-solar-wind" },
  { label: "3-day forecast", href: "https://www.swpc.noaa.gov/products/3-day-forecast" },
  { label: "Demo archive: NOAA NCEI and NASA OMNI", href: "https://www.ngdc.noaa.gov/stp/space-weather/" },
];

export function Footer() {
  return (
    <footer className="cv-auto mt-24 border-t border-line" aria-labelledby="footer-title">
      <h2 id="footer-title" className="sr-only">
        Sources and disclaimers
      </h2>
      <div className="wrap grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-4">
          <p className="text-[2.2rem] font-medium leading-none tracking-[-0.045em]">
            {brand.name}
            <span className="sun-dot" aria-hidden="true" />
          </p>
          <p className="mt-5 max-w-[22rem] text-muted">
            Every number here comes from NOAA, and Helio adds plain-language context. It does not predict anything.
          </p>
        </div>
        <div className="md:col-span-4">
          <h3 className="eyebrow mb-5">Sources</h3>
          <ul className="space-y-1 text-[0.95rem]">
            {SOURCES.map((s) => (
              <li key={s.href}>
                <a href={s.href} className="link-wipe inline-block py-1" target="_blank" rel="noreferrer">
                  {s.label}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="md:col-span-4" id="provenance-legend">
          <h3 className="eyebrow mb-5">What the badges mean</h3>
          <dl className="space-y-3.5">
            {(Object.keys(PROVENANCE) as Provenance[]).map((k) => (
              <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-3">
                <dt className="mono flex items-center gap-2 text-[0.68rem] uppercase tracking-[0.08em]" style={{ color: PROVENANCE[k].color }}>
                  <ProvGlyph kind={k} />
                  {PROVENANCE[k].label}
                </dt>
                <dd className="text-[0.88rem] leading-snug text-muted">{PROVENANCE[k].desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="wrap flex flex-col gap-2 py-6 text-[0.85rem] text-muted md:flex-row md:items-center md:justify-between">
          <p data-testid="footer-disclaimer">
            Educational tool. Not an official forecast or warning service. For official products see{" "}
            <a href={brand.noaaUrl} className="link-wipe link-wipe--static text-text" target="_blank" rel="noreferrer">
              NOAA SWPC
            </a>
            .
          </p>
          <p className="mono text-[0.72rem] uppercase tracking-[0.08em]">Times in UTC · local time shown alongside</p>
        </div>
      </div>
    </footer>
  );
}
