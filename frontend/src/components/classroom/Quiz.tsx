"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGlossary } from "@/components/glossary/Glossary";
import { getJSON } from "@/lib/api";

interface Q {
  id: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  glossary: string[];
}

export function Quiz() {
  const gl = useGlossary();
  const [qs, setQs] = useState<Q[] | null>(null);
  const [error, setError] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await getJSON<{ questions: Q[] }>("/api/quiz", { n: "5" });
      setQs(d.questions);
      setI(0);
      setPicked(null);
      setScore(0);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  const done = qs !== null && i >= qs.length;
  const q = qs && !done ? qs[i] : null;
  const revealed = picked !== null;

  const choose = (k: number) => {
    if (revealed || !q) return;
    setPicked(k);
    if (k === q.answer) setScore((s) => s + 1);
  };
  const next = () => {
    setPicked(null);
    setI((n) => n + 1);
    requestAnimationFrame(() => heading.current?.focus());
  };

  return (
    <section aria-labelledby="quiz-title" className="wrap pt-24" data-testid="quiz">
      <div className="mb-8 flex items-end justify-between gap-6 border-t border-line pt-6">
        <div>
          <p className="eyebrow mb-4">Check yourself</p>
          <h2 id="quiz-title" className="h2">
            Five questions<span className="sun-dot" aria-hidden="true" />
          </h2>
        </div>
        {qs && !done && (
          <p className="mono whitespace-nowrap text-[0.85rem] text-muted" aria-live="polite">
            {i + 1} / {qs.length} · score {score}
          </p>
        )}
      </div>

      {error && (
        <p className="panel p-6 text-muted">
          The quiz couldn't load.{" "}
          <button type="button" onClick={() => void load()} className="link-wipe link-wipe--static text-text">
            Try again
          </button>
        </p>
      )}

      {q && (
        <div className="panel grid gap-8 p-6 md:p-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h3 ref={heading} tabIndex={-1} className="text-[clamp(1.4rem,2.2vw,2rem)] font-medium leading-[1.12] tracking-[-0.025em] outline-none" data-testid="quiz-question">
              {q.question}
            </h3>
          </div>
          <div className="lg:col-span-7">
            <div role="radiogroup" aria-label="Answers" className="grid gap-2">
              {q.options.map((o, k) => {
                const isRight = revealed && k === q.answer;
                const isWrong = revealed && k === picked && k !== q.answer;
                return (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={picked === k}
                    disabled={revealed}
                    onClick={() => choose(k)}
                    data-testid={`quiz-option-${k}`}
                    className={`flex items-center justify-between gap-4 border px-4 py-3 text-left transition-colors ${
                      isRight ? "border-aurora" : isWrong ? "border-[var(--sev-3)]" : "border-line-strong hover:border-text"
                    } ${revealed && !isRight && !isWrong ? "opacity-60" : ""}`}
                  >
                    <span>{o}</span>
                    {isRight && <span className="mono text-[0.75rem] uppercase text-aurora">Correct</span>}
                    {isWrong && <span className="mono text-[0.75rem] uppercase" style={{ color: "var(--sev-3)" }}>Your answer</span>}
                  </button>
                );
              })}
            </div>
            {revealed && (
              <div className="mt-6 border-t border-line pt-5" aria-live="polite" data-testid="quiz-explanation">
                <p className="mb-2 font-medium">{picked === q.answer ? "Right." : "Not quite."}</p>
                <p className="text-muted">{q.explanation}</p>
                {q.glossary.length > 0 && (
                  <p className="mt-3 text-[0.85rem] text-faint">
                    Glossary:{" "}
                    {q.glossary.map((g, n) => (
                      <span key={g}>
                        <a href={`/#g-${g}`} className="link-wipe text-muted hover:text-text">
                          {gl[g]?.term ?? g}
                        </a>
                        {n < q.glossary.length - 1 ? ", " : ""}
                      </span>
                    ))}
                  </p>
                )}
                <button type="button" onClick={next} className="cta mt-6" data-testid="quiz-next">
                  {i + 1 < (qs?.length ?? 0) ? "Next question" : "See my score"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {done && qs && (
        <div className="panel flex flex-col items-start gap-6 p-8" data-testid="quiz-score">
          <p className="mono text-[clamp(3rem,7vw,6rem)] leading-none tracking-[-0.04em]">
            {score}
            <span className="text-muted"> / {qs.length}</span>
          </p>
          <p className="text-muted">
            {score === qs.length ? "All correct. Nicely done." : "Each question shows its explanation, so a second round is a good way to learn."}
          </p>
          <button type="button" onClick={() => void load()} className="cta">
            Try five new questions
          </button>
        </div>
      )}
    </section>
  );
}
