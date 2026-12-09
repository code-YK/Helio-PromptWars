"use client";

import { useData } from "@/components/DataProvider";
import { Term } from "@/components/glossary/Glossary";
import { NotifyPrefs } from "@/components/notify/NotifyPrefs";
import { Counter } from "@/components/ui/Counter";
import { DataStateBanner } from "@/components/ui/DataStateBanner";
import { LevelChip, SCALE_NAME, sevColor } from "@/components/ui/Level";
import { ProvBadge } from "@/components/ui/Provenance";
import { Stamp } from "@/components/ui/Stamp";
import type { Alert, PredictedDay, Reading, ScaleLetter, ScaleValue } from "@/lib/types";
import { utcHM } from "@/lib/time";
import { SectionHead } from "./SectionHead";

const KIND_LABEL: Record<string, string> = {
  alert: "Alert",
  warning: "Warning",
  extended: "Extended warning",
  watch: "Watch",
  summary: "Summary",
  continued: "Continued alert",
  cancel: "Cancellation",
  other: "Message",
};

function AlertCard({ alert }: { alert: Alert | null }) {
  if (!alert) {
    return (
      <article className="panel p-6 md:p-8" aria-labelledby="alert-title">
        <p className="eyebrow mb-3">Latest NOAA message</p>
        <h3 id="alert-title" className="h3">
          No NOAA alerts, watches or warnings in the current feed.
        </h3>
      </article>
    );
  }
  const sc = alert.noaa_scale;
  return (
    <article className="panel grid gap-8 p-6 md:p-8 lg:grid-cols-12" aria-labelledby="alert-title" data-testid="alert-card">
      <div className="lg:col-span-7">
        <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="eyebrow">Latest NOAA message · {KIND_LABEL[alert.kind] ?? "Message"}</span>
          <ProvBadge kind={alert.provenance} />
        </div>
        <p className="mb-2 text-[0.95rem] text-muted">{alert.event_type}</p>
        <h3 id="alert-title" className="text-[clamp(1.5rem,2.4vw,2.2rem)] font-medium leading-[1.08] tracking-[-0.03em]">
          {alert.headline ?? alert.event_type}
        </h3>
        <div className="mt-6 border-t border-line pt-5">
          {sc ? (
            <>
              <p className="eyebrow mb-2">NOAA scale level stated in this message</p>
              <LevelChip scale={sc.scale} level={sc.level} label={sc.label} size="md" />
              {alert.meaning && <p className="mt-2 max-w-[34rem] text-muted">{alert.meaning}</p>}
            </>
          ) : (
            <p className="text-muted">This message type has no R, S or G scale level.</p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-5 lg:col-span-5 lg:border-l lg:border-line lg:pl-8">
        <dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-3 text-[0.9rem]">
          <dt className="eyebrow pt-[3px]">Issued</dt>
          <dd>
            <Stamp iso={alert.issue_time} />
          </dd>
          <dt className="eyebrow pt-[3px]">Message</dt>
          <dd className="mono text-[0.78rem]">
            {alert.message_code ?? alert.product_id} · serial {alert.serial ?? "—"}
          </dd>
          <dt className="eyebrow pt-[3px]">Source</dt>
          <dd>
            <a href={alert.source_url ?? "#"} target="_blank" rel="noreferrer" className="link-wipe link-wipe--static">
              {alert.source}
            </a>
          </dd>
        </dl>
        <details className="group border-t border-line pt-4">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[0.92rem] text-text">
            <span>Original NOAA message</span>
            <span className="mono text-muted transition-transform group-open:rotate-45" aria-hidden="true">
              +
            </span>
          </summary>
          <pre className="mono mt-4 max-h-80 overflow-auto whitespace-pre-wrap border border-line bg-ink p-4 text-[0.75rem] leading-relaxed text-muted" data-lenis-prevent>
            {alert.raw_text}
          </pre>
        </details>
      </div>
    </article>
  );
}

function outlookLine(scale: ScaleLetter, d: PredictedDay) {
  if (scale === "R" && d.R) return `R1–R2 ${d.R.minor_prob ?? "—"}% · R3+ ${d.R.major_prob ?? "—"}%`;
  if (scale === "S" && d.S) return `S1+ ${d.S.minor_prob ?? "—"}%`;
  if (scale === "G" && d.G) return d.G.level ? `G${d.G.level} ${d.G.label}` : "G0 none";
  return "—";
}

function shortDate(s: string) {
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
}

function ScaleTile({ scale, cur, past, predicted }: { scale: ScaleLetter; cur?: ScaleValue; past?: ScaleValue; predicted: PredictedDay[] }) {
  const lvl = cur?.level ?? null;
  const quiet = !lvl;
  return (
    <article className="panel flex flex-col" aria-labelledby={`tile-${scale}`} data-testid={`scale-tile-${scale}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h3 id={`tile-${scale}`} className="eyebrow">
          {SCALE_NAME[scale]}
        </h3>
        {cur && <ProvBadge kind={cur.provenance} />}
      </div>
      <div className="flex-1 px-5 pb-5 pt-6">
        {cur && lvl !== null ? (
          <>
            <div className="flex items-end gap-4">
              <span className="text-[clamp(3.5rem,6vw,5.5rem)] font-medium leading-[0.85] tracking-[-0.05em]">
                {scale}
                {lvl}
              </span>
              <span className="mb-1 flex items-center gap-2 text-[1.05rem]">
                <span className="inline-block h-[9px] w-[9px] rounded-full" style={{ background: sevColor(lvl) }} aria-hidden="true" />
                {quiet ? "None · quiet" : cur.label}
              </span>
            </div>
            <p className="mt-4 text-[0.95rem] text-muted">{cur.meaning}</p>
          </>
        ) : (
          <p className="text-muted">NOAA's current {scale} level isn't available right now.</p>
        )}
      </div>
      <dl className="border-t border-line px-5 py-4 text-[0.85rem]">
        {past && (
          <div className="mb-3 flex items-center justify-between gap-3">
            <dt className="text-muted">Past 24 h maximum</dt>
            <dd>
              <LevelChip scale={scale} level={past.level} label={past.label} />
            </dd>
          </div>
        )}
        {predicted.length > 0 && (
          <div>
            <dt className="mb-2 flex items-center justify-between gap-3 text-muted">
              <span>NOAA outlook</span>
              <ProvBadge kind="official_forecast" />
            </dt>
            {predicted.map((d) => (
              <dd key={d.date} className="mono flex justify-between gap-3 py-0.5 text-[0.75rem]">
                <span className="text-muted">{shortDate(d.date)}</span>
                <span className="text-text">{outlookLine(scale, d)}</span>
              </dd>
            ))}
          </div>
        )}
      </dl>
      <p className="mono border-t border-line px-5 py-3 text-[0.68rem] uppercase tracking-[0.06em] text-faint">
        {cur?.source ?? "NOAA SWPC"} · {utcHM(cur?.issued_at)}
      </p>
    </article>
  );
}

function ReadingCell({ r, label, decimals = 0, unit, extra, signed }: { r?: Reading; label: React.ReactNode; decimals?: number; unit?: string; extra?: React.ReactNode; signed?: boolean }) {
  return (
    <div className="flex flex-col gap-3 border-line p-5 [&:not(:first-child)]:border-t sm:[&:not(:first-child)]:border-t-0 sm:border-l sm:first:border-l-0">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <Counter value={r?.value ?? null} decimals={decimals} signed={signed} className="text-[2.1rem] leading-none tracking-[-0.03em] text-text" />
        {unit && <span className="mono text-[0.78rem] text-muted">{unit}</span>}
      </div>
      {extra}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        {r ? <ProvBadge kind={r.provenance} /> : <span className="text-[0.8rem] text-muted">Not available</span>}
        {r?.time && <span className="mono text-[0.68rem] text-faint">{utcHM(r.time)}</span>}
      </div>
    </div>
  );
}

export function LiveSection() {
  const { status } = useData();
  const s = status?.scales;
  const r = status?.readings ?? {};
  const kpG = (r.kp?.derived?.g_level as number | undefined) ?? 0;
  const xClass = (r.xray?.derived?.flare_class as string | undefined) ?? null;

  return (
    <section id="live" tabIndex={-1} aria-labelledby="live-title" className="wrap scroll-mt-6 pt-24 outline-none md:pt-32">
      <SectionHead
        id="live"
        eyebrow="Current conditions"
        title="The Sun, right now"
        lede="NOAA's latest message and its official levels, exactly as issued. Below them, the raw readings they come from."
      />
      <DataStateBanner />
      <div className="space-y-4">
        <AlertCard alert={status?.latest_alert ?? null} />
        <div className="grid gap-4 md:grid-cols-3">
          {(["R", "S", "G"] as const).map((k) => (
            <ScaleTile key={k} scale={k} cur={s?.current?.[k]} past={s?.past_24h?.[k]} predicted={s?.predicted ?? []} />
          ))}
        </div>
        <div className="panel grid sm:grid-cols-2 lg:grid-cols-5" data-testid="readings">
          <ReadingCell
            r={r.kp}
            label={<Term id="kp-index">Kp index</Term>}
            decimals={2}
            extra={
              r.kp && (
                <span className="flex items-center gap-2 text-[0.8rem] text-muted">
                  <span className="inline-block h-[7px] w-[7px] rounded-full" style={{ background: sevColor(kpG) }} aria-hidden="true" />
                  {kpG ? `In the G${kpG} range` : "Below storm range"}
                  <ProvBadge kind="derived" />
                </span>
              )
            }
          />
          <ReadingCell r={r.wind_speed} label={<Term id="solar-wind">Solar wind speed</Term>} unit="km/s" />
          <ReadingCell r={r.wind_density} label="Wind density" decimals={1} unit="p/cm³" />
          <ReadingCell
            r={r.bz}
            label={<Term id="bz">Magnetic field Bz</Term>}
            decimals={1}
            signed
            unit="nT"
            extra={r.bz && <span className="text-[0.8rem] text-muted">Pointing {r.bz.value != null && r.bz.value < 0 ? "south" : "north"}</span>}
          />
          <div className="flex flex-col gap-3 border-line p-5 max-sm:border-t sm:max-lg:border-t lg:border-l">
            <span className="eyebrow"><Term id="flare-class">X-ray class</Term></span>
            <span className="mono text-[2.1rem] leading-none tracking-[-0.03em]">{xClass ?? "—"}</span>
            <span className="flex items-center gap-2 text-[0.8rem] text-muted">
              <span className="mono">{r.xray?.value != null ? `${r.xray.value.toExponential(1)} W/m²` : ""}</span>
              {r.xray && <ProvBadge kind="derived" />}
            </span>
            <div className="mt-auto flex items-center justify-between gap-2">
              {r.xray ? <ProvBadge kind="observed" /> : <span className="text-[0.8rem] text-muted">Not available</span>}
              {r.xray?.time && <span className="mono text-[0.68rem] text-faint">{utcHM(r.xray.time)}</span>}
            </div>
          </div>
        </div>
        <NotifyPrefs />
      </div>
    </section>
  );
}
