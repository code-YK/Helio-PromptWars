"use client";

import { useEffect, useState } from "react";
import { useData } from "@/components/DataProvider";
import { getJSON } from "./api";

/** Fetch an API resource for the current data mode; refetches when the mode or `deps` change
 *  and whenever a new status arrives (the 60 s poll). Keeps the previous value while loading. */
export function useApi<T>(path: string | null, params: Record<string, string | undefined> = {}, deps: unknown[] = []) {
  const { mode, status } = useData();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const tick = status?.freshness.products?.alerts?.fetched_at ?? status?.freshness.as_of;
  const key = JSON.stringify(params);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    const run = async () => {
      setLoading(true);
      try {
        const d = await getJSON<T>(path, { ...JSON.parse(key), mode });
        if (alive) {
          setData(d);
          setError(null);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "request failed");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void run();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key, mode, tick, ...deps]);

  return { data, error, loading };
}
