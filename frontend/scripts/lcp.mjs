// Measure LCP with and without the intro under 4x CPU throttle: node scripts/lcp.mjs [url]
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:3100/";
const b = await chromium.launch();
for (const intro of [true, false]) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 823 } });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await p.addInitScript((i) => {
    if (!i) sessionStorage.setItem("helio-intro", "1");
    window.__lcp = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lcp.push([Math.round(e.startTime), e.element?.tagName, e.size]))).observe({ type: "largest-contentful-paint", buffered: true });
  }, intro);
  await p.goto(url, { waitUntil: "networkidle" });
  await p.waitForTimeout(5000);
  console.log(intro ? "with intro   " : "without intro", JSON.stringify(await p.evaluate(() => window.__lcp)));
  await ctx.close();
}
await b.close();
