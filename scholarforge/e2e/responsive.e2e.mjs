/**
 * Checks for horizontal overflow at the widths in the spec and saves screenshots.
 *   node e2e/responsive.e2e.mjs [baseUrl] [screenshotDir]
 */
import { createRequire } from "node:module";
import { FIXTURES } from "./fixtures.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3100";
const SHOTS = process.argv[3];
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const PAGES = ["/", "/discover", "/app/scholarships", "/app", "/founder"];
const browser = await chromium.launch();
let failures = 0;
for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: "reduce" });
  await ctx.addInitScript((f) => window.localStorage.setItem("scholarforge.curated.v1", JSON.stringify(f)), FIXTURES);
  const page = await ctx.newPage();
  for (const p of PAGES) {
    await page.goto(BASE + p, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const ok = over <= 1;
    if (!ok) failures++;
    console.log(`${ok ? "PASS" : "FAIL"} ${w}px ${p}${ok ? "" : ` overflows by ${over}px`}`);
    if (SHOTS && (p === "/" || p === "/discover")) await page.screenshot({ path: `${SHOTS}/w${w}${p === "/" ? "-home" : p.replace(/\//g, "-")}.jpg`, type: "jpeg", quality: 78 });
  }
  await ctx.close();
}
await browser.close();
console.log(failures ? `${failures} overflow failures` : "No horizontal overflow at any width");
process.exit(failures ? 1 : 0);
