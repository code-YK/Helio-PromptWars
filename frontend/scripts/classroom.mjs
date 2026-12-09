// Classroom + notification check: node scripts/classroom.mjs
import { chromium } from "@playwright/test";

const b = await chromium.launch();
for (const vp of [{ n: "desktop", width: 1440, height: 900 }, { n: "mobile", width: 390, height: 844 }]) {
  const ctx = await b.newContext({ viewport: vp });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto("http://localhost:3000/classroom", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: "Like 10–11 May 2024" }).click();
  await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector('[aria-labelledby="diagram-title"]')?.scrollIntoView());
  await p.waitForTimeout(800);
  await p.screenshot({ path: `../docs/screenshots/_tmp/classroom-${vp.n}.png` });
  await p.click('[data-testid="quiz-option-0"]');
  await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('[data-testid="quiz"]')?.scrollIntoView());
  await p.waitForTimeout(800);
  await p.screenshot({ path: `../docs/screenshots/_tmp/quiz-${vp.n}.png` });
  console.log(vp.n, "explanation shown:", await p.locator('[data-testid="quiz-explanation"]').count());
  await ctx.close();
}
// notifications in demo mode
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.addInitScript(() => {
  sessionStorage.setItem("helio-intro", "1");
  localStorage.setItem("helio-notify", JSON.stringify({ R: 0, S: 0, G: 2, system: false }));
});
await p.goto("http://localhost:3000/?mode=demo", { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
console.log("toast:", await p.locator('[data-testid="toast"]').allTextContents());
await p.screenshot({ path: "../docs/screenshots/_tmp/toast.png" });
await b.close();
