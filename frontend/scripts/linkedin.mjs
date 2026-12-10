// LinkedIn post images from a running Helio site: node scripts/linkedin.mjs [baseUrl] [--check]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const checkOnly = process.argv.includes("--check");
const out = "../docs/linkedin";
mkdirSync(out, { recursive: true });

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.addInitScript(() => sessionStorage.setItem("helio-intro", "1"));

if (checkOnly) {
  await p.goto(`${base}/?mode=demo`, { waitUntil: "networkidle", timeout: 120000 });
  await p.waitForTimeout(3000);
  console.log("chip:", await p.getByTestId("status-chip").textContent());
  console.log("G tile:", (await p.getByTestId("scale-tile-G").textContent()).slice(0, 80));
  await p.screenshot({ path: `${out}/_check.png` });
  await b.close();
  process.exit(0);
}

// 1. hero during the May 2024 storm: the live magnetosphere canvas is the signature
await p.goto(`${base}/?mode=demo`, { waitUntil: "networkidle", timeout: 120000 });
await p.waitForTimeout(3500);
await p.screenshot({ path: `${out}/1-hero-storm.png` });

// 2. timeline: the storm on one clock (7 days, crosshair on the Kp peak)
await p.getByTestId("window-7d").click();
await p.waitForTimeout(1500);
await p.evaluate(() => document.querySelector('[data-testid="charts"]')?.scrollIntoView({ block: "center" }));
await p.waitForTimeout(1200);
const box = await p.locator('[data-testid="chart-kp"] [role="img"]').boundingBox();
await p.mouse.move(box.x + box.width * 0.955, box.y + 60);
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/2-timeline-storm.png` });

// 3. live conditions: NOAA's official levels, latest alert, readings
await p.mouse.move(5, 5);
await p.evaluate(() => document.querySelector('[data-testid="alert-card"]')?.scrollIntoView({ block: "start" }));
await p.waitForTimeout(1500);
await p.evaluate(() => window.scrollBy(0, -40));
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/3-live-levels.png` });

// 4. classroom: interactive Sun–Earth diagram
await p.goto(`${base}/classroom`, { waitUntil: "networkidle", timeout: 120000 });
await p.getByRole("button", { name: "Like 10–11 May 2024" }).click();
await p.evaluate(() => document.querySelector('[aria-labelledby="diagram-title"]')?.scrollIntoView({ block: "start" }));
await p.waitForTimeout(2500);
await p.screenshot({ path: `${out}/4-classroom.png` });

await b.close();
console.log("saved to", out);
