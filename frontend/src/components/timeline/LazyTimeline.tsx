"use client";

import dynamic from "next/dynamic";

export const LazyTimeline = dynamic(() => import("./TimelineSection").then((m) => m.TimelineSection), {
  ssr: false,
  loading: () => <div id="timeline" className="wrap min-h-[60rem] pt-36" aria-hidden="true" />,
});
