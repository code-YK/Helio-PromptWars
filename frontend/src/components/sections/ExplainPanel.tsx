"use client";

import { useEffect, useState } from "react";
import { useData } from "@/components/DataProvider";
import { LevelChip } from "@/components/ui/Level";
import { ProvBadge } from "@/components/ui/Provenance";
import { getJSON, postJSON } from "@/lib/api";
import type { Explanation } from "@/lib/types";
import { utcHM } from "@/lib/time";

const AUDIENCES = [
  { id: "general", label: "Everyone" },
  { id: "child", label: "Kids" },
  { id: "student", label: "Students" },
  { id: "ham", label: "Ham radio" },
] as const;
const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
] as const;

type Audience = (typeof AUDIENCES)[number]["id"];
type Lang = (typeof LANGS)[number]["id"];
const LEVEL_NAMES = ["None", "Minor", "Moderate", "Strong", "Severe", "Extreme"];

function Seg<T extends string>({ label, value, options, onChange, testid }: { label: string; value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void; testid: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="eyebrow">{label}</span>
      <div role="radiogroup" aria-label={label} className="inline-flex border border-line-strong" data-testid={testid}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            lang={o.id === "hi" ? "hi" : undefined}
            data-testid={`${testid}-${o.id}`}
            className={`px-3 py-1.5 text-[0.85rem] transition-colors [&:not(:first-child)]:border-l [&:not(:first-child)]:border-line-strong ${
              value === o.id ? "bg-text text-ink" : "text-muted hover:text-text"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ExplainPanel() {
  const { mode, status } = useData();
  const [audience, setAudience] = useState<Audience>("general");
  const [lang, setLang] = useState<Lang>("en");
  const [exp, setExp] = useState<Explanation | null>(null);
  const [busy, setBusy] = useState(false);
  const alertId = status?.latest_alert?.id;

  useEffect(() => {
    let alive = true;
    const run = async () => {
      setBusy(true);
      try {
        // the default view is reviewed rule text: a plain GET that never touches the AI quota
        const e =
          audience === "general" && lang === "en"
            ? await getJSON<Explanation>("/api/explain", { mode })
            : await postJSON<Explanation>("/api/explain", { audience, lang, mode });
        if (alive) setExp(e);
      } catch {
        // keep the previous explanation; the matrix below still shows reviewed text
      } finally {
        if (alive) setBusy(false);
      }
    };
    void run();
    return () => {
      alive = false;
    };
  }, [audience, lang, mode, alertId]);

  const ai = exp?.provenance === "explanation_ai";
  const textLang = ai && lang === "hi" ? "hi" : "en";

  return (
    <div className="panel mb-6" data-testid="explain-panel" aria-busy={busy}>
      <div className="flex flex-col gap-4 border-b border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <h3 className="text-[1.05rem] font-medium">In plain words</h3>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Seg label="For" value={audience} options={AUDIENCES} onChange={setAudience} testid="audience" />
          <Seg label="Language" value={lang} options={LANGS} onChange={setLang} testid="lang" />
        </div>
      </div>
      {exp && (
        <div className={`grid gap-6 px-5 py-6 transition-opacity lg:grid-cols-12 ${busy ? "opacity-60" : ""}`} lang={textLang}>
          <div className="lg:col-span-5">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              {exp.scale && <LevelChip scale={exp.scale} level={exp.level} label={LEVEL_NAMES[exp.level ?? 0]} size="md" />}
              <ProvBadge kind={exp.provenance} />
            </div>
            {ai && (
              <p className="mono mb-3 inline-block border px-2 py-1 text-[0.7rem] uppercase tracking-[0.06em]" style={{ borderColor: "var(--prov-ai)", color: "var(--prov-ai)" }} data-testid="ai-label">
                {exp.label}
              </p>
            )}
            <p className="mb-2 text-[0.85rem] text-muted" lang="en">
              {exp.alert_id
                ? `About NOAA's latest message (${status?.latest_alert?.message_code ?? ""}, ${utcHM(status?.latest_alert?.issue_time)}).`
                : `About NOAA's current ${exp.scale ?? ""} level.`}
            </p>
            <p className="text-[1.15rem] leading-snug" data-testid="explain-summary">
              {exp.summary}
            </p>
            {exp.fallback_reason && (
              <p className="mt-3 text-[0.85rem] text-muted" lang="en" data-testid="explain-fallback">
                {exp.fallback_reason}
              </p>
            )}
          </div>
          <ul className="space-y-3 lg:col-span-7">
            {exp.items.map((i) => (
              <li key={i.impact_id} className="grid grid-cols-[8.5rem_1fr] gap-4 border-t border-line pt-3 first:border-t-0 first:pt-0">
                <span className="text-[0.9rem] text-muted" lang="en">
                  {i.system_label}
                </span>
                <span className="text-[0.98rem] leading-snug">{i.text}</span>
              </li>
            ))}
            {exp.items.length === 0 && <li className="text-muted">No impact items for this level.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
