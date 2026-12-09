import type { DataMode, Status } from "./types";

// Server-side: talk to FastAPI directly. Browser: same-origin /api (rewritten in next.config.ts).
const SERVER_BASE = process.env.HELIO_API_BASE ?? "http://127.0.0.1:8000";

export function apiUrl(path: string, params?: Record<string, string | undefined>) {
  const base = typeof window === "undefined" ? SERVER_BASE : "";
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v) q.set(k, v);
  const qs = q.toString();
  return `${base}${path}${qs ? `?${qs}` : ""}`;
}

export async function getJSON<T>(
  path: string,
  params?: Record<string, string | undefined>,
  init?: RequestInit,
): Promise<T> {
  const r = await fetch(apiUrl(path, params), { ...init, headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return (await r.json()) as T;
}

export async function postJSON<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return (await r.json()) as T;
}

export const fetchStatus = (mode?: DataMode) => getJSON<Status>("/api/status", { mode });
