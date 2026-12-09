// Explain panel + Ask drawer check: node scripts/ask.mjs
import { chromium } from "@playwright/test";

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message));
await p.addInitScript(() => sessionStorage.setItem("helio-intro", "1"));
await p.goto("http://localhost:3000/?mode=demo", { waitUntil: "networkidle" });
await p.evaluate(() => document.querySelector('[data-testid="explain-panel"]')?.scrollIntoView({ block: "start" }));
await p.click('[data-testid="lang-hi"]');
await p.waitForTimeout(1200);
console.log("fallback:", await p.locator('[data-testid="explain-fallback"]').textContent());
await p.screenshot({ path: "../docs/screenshots/_tmp/explain.png" });
await p.click('[data-testid="ask-button"]');
await p.fill('[data-testid="ask-input"]', "Will my GPS fail tomorrow?");
await p.keyboard.press("Enter");
await p.waitForTimeout(900);
await p.fill('[data-testid="ask-input"]', "What does the current G level mean?");
await p.keyboard.press("Enter");
await p.waitForTimeout(900);
console.log("drawer:", (await p.locator('[data-testid="ask-drawer"]').textContent()).slice(0, 400));
await p.screenshot({ path: "../docs/screenshots/_tmp/ask.png" });
await b.close();
