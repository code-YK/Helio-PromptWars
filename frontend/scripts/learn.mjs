// Capture the pinned Learn story at several scroll positions: node scripts/learn.mjs [width] [height]
import { chromium } from "@playwright/test";

const [w = "1440", h = "900"] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: +h } });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message));
await p.addInitScript(() => sessionStorage.setItem("helio-intro", "1"));
await p.goto("http://localhost:3000/?mode=demo", { waitUntil: "networkidle" });
await p.waitForTimeout(1000);
const top = await p.evaluate(() => document.querySelector(".learn-stage").getBoundingClientRect().top + window.scrollY);
for (const [i, f] of [0.05, 1.2, 2.3, 3.3, 4.5].entries()) {
  await p.evaluate((y) => window.scrollTo(0, y), top + f * +h);
  await p.waitForTimeout(1400);
  await p.screenshot({ path: `../docs/screenshots/_tmp/learn-${w}-${i + 1}.png` });
}
await b.close();
