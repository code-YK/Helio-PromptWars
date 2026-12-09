"use client";

import { useEffect, useRef, useState } from "react";
import { useData } from "@/components/DataProvider";
import { ProvBadge } from "@/components/ui/Provenance";
import { postJSON } from "@/lib/api";
import type { Provenance } from "@/lib/types";

interface ChatReply {
  kind: "answer" | "refusal" | "not_found";
  answer: string;
  provenance: Provenance;
  label?: string | null;
  sources: { id: string; label: string; url?: string | null }[];
  link?: { label: string; url: string } | null;
}

interface Msg {
  role: "user" | "helio";
  text: string;
  reply?: ChatReply;
}

const SUGGESTIONS = ["What is the Kp index?", "What does the current G level mean?", "Will my GPS fail tomorrow?"];

export default function AskDrawer({ onClose }: { onClose: () => void }) {
  const { mode } = useData();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>("button, input, a[href]");
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    list.current?.lastElementChild?.scrollIntoView({ block: "end" });
  }, [msgs]);

  const ask = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setBusy(true);
    try {
      const reply = await postJSON<ChatReply>("/api/chat", { question, mode });
      setMsgs((m) => [...m, { role: "helio", text: reply.answer, reply }]);
    } catch {
      setMsgs((m) => [
        ...m,
        { role: "helio", text: "Ask can't reach the Helio server right now. The rest of the page still works; try again in a minute." },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60]" role="presentation">
      <button type="button" aria-label="Close Ask" tabIndex={-1} className="absolute inset-0 bg-[rgb(7_11_20/0.55)]" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ask-title"
        data-testid="ask-drawer"
        className="absolute inset-y-0 right-0 flex w-full max-w-[30rem] flex-col border-l border-line-strong bg-ink"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 id="ask-title" className="text-[1.35rem] font-medium tracking-[-0.03em]">
              Ask Helio<span className="sun-dot" aria-hidden="true" />
            </h2>
            <p className="text-[0.85rem] text-muted">Answers come only from the glossary and the data on this page.</p>
          </div>
          <button type="button" onClick={onClose} className="sq-btn" aria-label="Close Ask">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2 2 12" stroke="currentColor" />
            </svg>
          </button>
        </div>

        <ol ref={list} className="flex-1 space-y-5 overflow-y-auto px-5 py-6" aria-live="polite" data-lenis-prevent>
          {msgs.length === 0 && (
            <li className="space-y-4">
              <p className="text-muted">Try one of these:</p>
              <div className="flex flex-col items-start gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => ask(s)} className="link-wipe text-left text-text">
                    {s}
                  </button>
                ))}
              </div>
            </li>
          )}
          {msgs.map((m, i) => (
            <li key={i} className={m.role === "user" ? "ml-10 border border-line bg-panel px-4 py-3" : "mr-4"}>
              {m.role === "helio" && m.reply && (
                <div className="mb-2 flex flex-wrap items-center gap-3">
                  <ProvBadge kind={m.reply.provenance} />
                  {m.reply.label && <span className="text-[0.75rem] text-muted">{m.reply.label}</span>}
                </div>
              )}
              <p className={m.role === "user" ? "text-text" : "text-text"}>{m.text}</p>
              {m.reply?.link && (
                <a href={m.reply.link.url} target="_blank" rel="noreferrer" className="link-wipe link-wipe--static mt-2 inline-block text-[0.9rem]">
                  {m.reply.link.label}
                </a>
              )}
              {m.reply && m.reply.sources.length > 0 && (
                <p className="mono mt-2 text-[0.7rem] uppercase tracking-[0.06em] text-faint">
                  From: {m.reply.sources.map((s) => s.label).join(" · ")}
                </p>
              )}
            </li>
          ))}
          {busy && <li className="eyebrow">Looking it up…</li>}
        </ol>

        <form
          className="flex border-t border-line"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(q);
          }}
        >
          <label htmlFor="ask-input" className="sr-only">
            Your question
          </label>
          <input
            id="ask-input"
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ask about today's space weather"
            className="min-w-0 flex-1 bg-transparent px-5 py-4 text-text placeholder:text-faint focus-visible:outline-offset-[-2px]"
            maxLength={300}
            data-testid="ask-input"
          />
          <button type="submit" className="border-l border-line px-5 text-text transition-colors hover:bg-text hover:text-ink" disabled={busy}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
