// Screenshot helper for design review.
// node scripts/shoot.mjs [outDir] [--intro] [--path=/] [--mode=demo] [--theme=light] [--full] [--scroll=#id]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith("--")) ?? "../docs/screenshots/_tmp";
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => {
  const a = args.find((x) => x.startsWith(`--${n}=`));
  return a ? a.slice(n.length + 3) : d;
};
mkdirSync(out, { recursive: true });

const base = process.env.BASE ?? "http://localhost:3000";
const path = opt("path", "/");
const mode = opt("mode", "");
const theme = opt("theme", "");
const scroll = opt("scroll", "");
const tag = opt("tag", "");
const url = `${base}${path}${mode ? `?mode=${mode}` : ""}`;

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

const browser = await chromium.launch();
for (const vp of viewports) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`[${vp.name}] pageerror:`, e.message));
  page.on("console", (m) => m.type() === "error" && console.log(`[${vp.name}] console:`, m.text()));
  await page.addInitScript(
    ([intro, th]) => {
      if (!intro) sessionStorage.setItem("helio-intro", "1");
      if (th) localStorage.setItem("helio-theme", th);
    },
    [flag("intro"), theme],
  );
  await page.goto(url, { waitUntil: "networkidle" });
  const name = (s) => `${out}/${vp.name}${tag ? "-" + tag : ""}-${s}.png`;
  if (flag("intro")) {
    for (const t of [300, 1000, 1500, 2200, 2700, 3200, 3600]) {
      await page.waitForTimeout(t - (page._last ?? 0));
      page._last = t;
      await page.screenshot({ path: name(`intro-${t}`) });
    }
    await page.waitForTimeout(1600);
  } else {
    await page.waitForTimeout(1500);
  }
  if (scroll) {
    await page.evaluate((s) => document.querySelector(s)?.scrollIntoView(), scroll);
    await page.waitForTimeout(1800);
  }
  await page.screenshot({ path: name("view"), fullPage: false });
  if (flag("full")) await page.screenshot({ path: name("full"), fullPage: true });
  await ctx.close();
}
await browser.close();
console.log("saved to", out);
