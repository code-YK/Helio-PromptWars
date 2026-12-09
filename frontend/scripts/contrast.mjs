// Find .text-muted elements sitting on a cream/ink-inverted background: node scripts/contrast.mjs
import { chromium } from "@playwright/test";

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 823 } });
await p.addInitScript(() => sessionStorage.setItem("helio-intro", "1"));
await p.goto("http://localhost:3100/", { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
const hits = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll(".text-muted")) {
    let n = el;
    while (n && n !== document.body) {
      const bg = getComputedStyle(n).backgroundColor;
      if (bg && bg !== "rgba(0, 0, 0, 0)") {
        if (bg === "rgb(236, 230, 216)") out.push(`${el.outerHTML.slice(0, 120)}  IN  ${n.outerHTML.slice(0, 160)}`);
        break;
      }
      n = n.parentElement;
    }
  }
  return out;
});
console.log(hits.join("\n") || "none");
await b.close();
