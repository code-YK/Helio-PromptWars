// Check hero headline and page overflow across widths: node scripts/overflow.mjs [path]
import { chromium } from "@playwright/test";

const path = process.argv[2] ?? "/";
const widths = [390, 768, 1024, 1100, 1180, 1280, 1366, 1440, 1600, 1920];
const b = await chromium.launch();
for (const w of widths) {
  const p = await b.newPage({ viewport: { width: w, height: 900 } });
  await p.addInitScript(() => sessionStorage.setItem("helio-intro", "1"));
  await p.goto(`http://localhost:3000${path}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const lines = [...document.querySelectorAll("#hero-title .line-mask")];
    const clipped = lines.map((m) => Math.round(m.scrollWidth - m.clientWidth));
    const fs = parseFloat(getComputedStyle(document.querySelector("#hero-title")).fontSize);
    const widest = Math.max(...lines.map((m) => m.firstElementChild.getBoundingClientRect().width));
    return {
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      clipped,
      fs: Math.round(fs),
      ratio: +(widest / fs).toFixed(3),
      col: Math.round(lines[0].clientWidth),
    };
  });
  console.log(String(w).padStart(5), JSON.stringify(r));
  await p.close();
}
await b.close();
