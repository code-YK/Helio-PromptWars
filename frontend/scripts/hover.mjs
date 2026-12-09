// Interaction check for the timeline: node scripts/hover.mjs [mode] [window]
import { chromium } from "@playwright/test";

const [mode = "demo", win = "7d"] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message));
await p.addInitScript(() => sessionStorage.setItem("helio-intro", "1"));
await p.goto(`http://localhost:3000/?mode=${mode}`, { waitUntil: "networkidle" });
await p.evaluate(() => document.querySelector("#timeline")?.scrollIntoView());
await p.waitForTimeout(800);
await p.click(`[data-testid="window-${win}"]`);
await p.click('[data-testid="toggle-compare"]');
await p.waitForTimeout(1200);
await p.evaluate(() => document.querySelector('[data-testid="charts"]')?.scrollIntoView());
await p.waitForTimeout(600);
const box = await p.locator('[data-testid="chart-kp"] [role="img"]').boundingBox();
await p.mouse.move(box.x + box.width * 0.62, box.y + 40);
await p.waitForTimeout(400);
await p.screenshot({ path: "../docs/screenshots/_tmp/hover.png" });
await p.click('[data-testid="toggle-table"]');
await p.waitForTimeout(500);
console.log("table rows:", await p.locator('[data-testid="timeline-table"] tbody tr').count());
await b.close();
