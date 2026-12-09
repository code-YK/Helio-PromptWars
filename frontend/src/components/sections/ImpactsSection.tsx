"use client";

import { LevelChip, SCALE_NAME } from "@/components/ui/Level";
import { ProvBadge } from "@/components/ui/Provenance";
import type { ImpactItem, ImpactMatrix, ScaleLetter } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { SectionHead } from "./SectionHead";

const SCALES: ScaleLetter[] = ["R", "S", "G"];
const LEVEL_NAMES = ["None", "Minor", "Moderate", "Strong", "Severe", "Extreme"];

function Cell({ item }: { item: ImpactItem | null | undefined }) {
  if (!item) return <p className="text-[0.88rem] text-faint">Not typically affected by this scale.</p>;
  return (
    <div>
      <p className="text-[0.95rem] leading-snug">{item.text}</p>
      <a href={item.source_url} target="_blank" rel="noreferrer" className="link-wipe mono mt-1 inline-block py-1.5 text-[0.68rem] uppercase tracking-[0.06em] text-faint">
        NOAA source<span className="sr-only"> for {item.system_label} (opens in a new tab)</span>
      </a>
    </div>
  );
}

export function ImpactsSection({ toolbar }: { toolbar?: React.ReactNode }) {
  const { data, error } = useApi<ImpactMatrix>("/api/impacts");

  return (
    <section id="impacts" aria-labelledby="impacts-title" className="wrap scroll-mt-6 pt-28 md:pt-36">
      <SectionHead
        id="impacts"
        eyebrow="What it can touch"
        title="Which technology, and how"
        lede="For NOAA's current R, S and G levels, here is what each scale describes for everyday systems, in plain words."
      />
      {toolbar}
      {error && !data && <p className="panel p-6 text-muted">The impact table couldn't load. The levels above are still NOAA's own.</p>}
      {data && (
        <>
          {/* desktop: systems x scales */}
          <div className="hidden overflow-hidden border border-line md:block">
            <table className="w-full table-fixed border-collapse text-left" data-testid="impact-matrix">
              <caption className="sr-only">
                Possible effects by system for the current NOAA levels: radio blackouts R{data.levels.R}, radiation storms S{data.levels.S},
                geomagnetic storms G{data.levels.G}.
              </caption>
              <thead>
                <tr className="border-b border-line bg-panel">
                  <th scope="col" className="w-[16%] px-5 py-4 align-bottom">
                    <span className="eyebrow">System</span>
                  </th>
                  {SCALES.map((s) => (
                    <th key={s} scope="col" className="border-l border-line px-5 py-4 align-bottom font-normal">
                      <span className="eyebrow mb-2 block">{SCALE_NAME[s]}</span>
                      <LevelChip scale={s} level={data.levels[s]} label={LEVEL_NAMES[data.levels[s] ?? 0]} size="md" />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.system} className="border-b border-line last:border-b-0">
                    <th scope="row" className="px-5 py-5 align-top text-[1.05rem] font-medium tracking-[-0.01em]">
                      {row.label}
                    </th>
                    {SCALES.map((s) => (
                      <td key={s} className="border-l border-line px-5 py-5 align-top">
                        <Cell item={row.cells[s]} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* mobile: one block per system */}
          <ul className="space-y-3 md:hidden">
            {data.rows.map((row) => (
              <li key={row.system} className="panel">
                <h3 className="border-b border-line px-4 py-3 text-[1.05rem] font-medium">{row.label}</h3>
                <dl>
                  {SCALES.map((s) => (
                    <div key={s} className="border-b border-line px-4 py-3 last:border-b-0">
                      <dt className="mb-2">
                        <LevelChip scale={s} level={data.levels[s]} label={LEVEL_NAMES[data.levels[s] ?? 0]} />
                      </dt>
                      <dd>
                        <Cell item={row.cells[s]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <p className="text-[1.02rem]" data-testid="standing-note">
              {data.standing_note}
            </p>
            <ProvBadge kind="explanation_rule" />
          </div>
        </>
      )}
    </section>
  );
}
