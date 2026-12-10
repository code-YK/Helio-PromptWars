import { NextResponse, type NextRequest } from "next/server";

/**
 * Runs on the Next.js server for /api/* before the rewrite forwards the request to the FastAPI backend.
 * It tells the backend which visitor this is (for per-visitor rate limits) and proves the request came
 * through this site, using a secret shared only between the two servers. Nothing here reaches the browser.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // drop anything a visitor tried to send themselves
  headers.delete("x-helio-client-ip");
  headers.delete("x-helio-proxy-secret");

  const secret = process.env.HELIO_PROXY_SECRET;
  if (secret) {
    // Hosting platforms (Vercel, Render) append the real client address last; earlier entries are visitor-supplied.
    const xff = request.headers.get("x-forwarded-for");
    const ip = request.headers.get("x-real-ip") ?? xff?.split(",").pop()?.trim();
    if (ip) headers.set("x-helio-client-ip", ip);
    headers.set("x-helio-proxy-secret", secret);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: "/api/:path*",
};
