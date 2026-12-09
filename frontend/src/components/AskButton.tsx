"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

const AskDrawer = dynamic(() => import("./ask/AskDrawer"), { ssr: false });

export function AskButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="ask-button"
        className="group fixed bottom-4 right-4 z-50 grid h-14 w-14 place-items-center border border-line-strong bg-ink text-text transition-colors duration-300 hover:border-solar hover:bg-solar hover:text-[#070b14] md:bottom-6 md:right-6 md:h-16 md:w-16"
      >
        <span className="flex flex-col items-center gap-1">
          <span className="h-[7px] w-[7px] rounded-full bg-solar transition-colors group-hover:bg-[#070b14]" aria-hidden="true" />
          <span className="mono text-[0.68rem] uppercase tracking-[0.1em]">Ask</span>
        </span>
      </button>
      {open && <AskDrawer onClose={() => setOpen(false)} />}
    </>
  );
}
