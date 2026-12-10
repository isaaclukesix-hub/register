/**
 * Browser journey for discovery and applications. Run against a production build:
 *   npm run build && PORT=3100 npm run start &
 *   node e2e/discover.e2e.mjs [baseUrl] [screenshotDir]
 * Uses only fictional fixtures (see fixtures.mjs).
 */
import { createRequire } from "node:module";
// Playwright may be installed globally (CI images) or as a dev dependency.
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
import { FIXTURES } from "./fixtures.mjs";

const BASE = process.argv[2] ?? "http://localhost:3100";
const SHOTS = process.argv[3];
const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: String(e?.message ?? e).split("\n")[0] });
    console.log(`FAIL ${name}: ${String(e?.message ?? e).split("\n")[0]}`);
  }
}
function assert(c, msg) { if (!c) throw new Error(msg); }
async function shot(page, name) { if (SHOTS) await page.waitForTimeout(450); if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.jpg`, quality: 82, type: "jpeg" }); }

const browser = await chromium.launch();
const errors = [];
async function newPage(opts = {}, { fixtures = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...opts });
  if (fixtures) await ctx.addInitScript((f) => window.localStorage.setItem("scholarforge.curated.v1", JSON.stringify(f)), FIXTURES);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
  return { ctx, page };
}
const h1 = (page) => page.locator("#q-title").innerText();
const tap = (page, name) => page.getByRole("button", { name, exact: true }).click();

/** Walks the questionnaire, answering a few questions and skipping the rest. */
async function walk(page, { keyboard = false } = {}) {
  for (let n = 0; n < 40; n++) {
    if (page.url().includes("results=1")) return;
    const title = await page.locator("#q-title").innerText({ timeout: 4000 }).catch(() => "");
    if (!title) { await page.getByRole("button", { name: /Find my scholarships/ }).click(); continue; }
    if (/graduate/.test(title)) {
      if (keyboard) await page.keyboard.press("2"); else await page.getByRole("radio").nth(1).click();
    } else if (/kind of school/.test(title)) {
      await page.getByRole("radio", { name: /Homeschool/ }).click();
    } else if (/GPA/.test(title)) {
      await page.getByPlaceholder("e.g. 3.8").fill("3.7");
      if (keyboard) await page.keyboard.press("Enter"); else await tap(page, "Continue");
    } else if (/outside class/.test(title)) {
      await page.getByLabel("Describe your activities").fill("I started a finance club at my co-op and tutor middle schoolers in math.");
      await tap(page, "Read my description");
      await page.getByRole("button", { name: "Looks right" }).click({ timeout: 8000 });
    } else if (/Which state/.test(title)) {
      await page.getByLabel("State", { exact: true }).selectOption("OH");
      await tap(page, "Continue");
    } else {
      const skip = page.getByRole("button", { name: "Skip", exact: true });
      if (await skip.isVisible().catch(() => false)) await skip.click(); else await tap(page, "Continue");
    }
    await page.waitForTimeout(420);
  }
  throw new Error("questionnaire did not finish");
}

/* ---------- Home ---------- */
await check("home: hero copy, CTAs and labelled sample demo", async () => {
  const { ctx, page } = await newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  assert((await page.locator("h1").first().innerText()).replace(/\s+/g, " ").trim() === "Find scholarships made for you.", "headline");
  assert(await page.getByText("Free discovery. Personalized results. Real opportunities.").first().isVisible(), "supporting statement");
  assert(await page.getByText(/fictional student, fictional scholarships/).isVisible(), "demo label");
  await shot(page, "home-desktop");
  await page.getByRole("link", { name: "See How It Works" }).click();
  await page.waitForTimeout(800);
  assert(await page.locator("#how-it-works").isVisible(), "how it works anchor");
  await page.goto(BASE);
  await page.getByRole("link", { name: "Find My Scholarships" }).first().click();
  await page.waitForURL(/\/discover/);
  await ctx.close();
});

/* ---------- Questionnaire branching, back, results ---------- */
await check("questionnaire: homeschool branch, back navigation, story extraction, results with reasons", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await shot(page, "questionnaire-start");
  await page.getByRole("radio").nth(1).click();
  await page.waitForTimeout(500);
  assert(/kind of school/.test(await h1(page)), "school question follows year");
  await page.getByRole("radio", { name: /Homeschool/ }).click();
  await page.waitForTimeout(500);
  assert(/homeschool organized/.test(await h1(page)), "homeschool follow-up appears");
  await shot(page, "questionnaire-branch");
  await tap(page, "Back");
  await page.waitForTimeout(500);
  assert(/kind of school/.test(await h1(page)), "Back returns to the previous question");
  await page.getByRole("radio", { name: /Public/ }).click();
  await page.waitForTimeout(500);
  assert(!/homeschool organized/.test(await h1(page)), "branch removed after changing answer");
  // Story extraction confirmation
  for (let i = 0; i < 12 && !/outside class/.test(await h1(page)); i++) {
    const skip = page.getByRole("button", { name: "Skip", exact: true });
    if (await skip.isVisible().catch(() => false)) await skip.click(); else await tap(page, "Continue");
    await page.waitForTimeout(400);
  }
  await page.getByLabel("Describe your activities").fill("I started a finance club at my co-op and tutor middle schoolers in math.");
  await shot(page, "questionnaire-natural-language");
  await tap(page, "Read my description");
  await page.getByRole("button", { name: "Looks right" }).waitFor({ timeout: 8000 });
  const extracted = await page.locator("label, li").allInnerTexts();
  assert(extracted.some((t) => /finance/i.test(t)), "finance club extracted for confirmation");
  await shot(page, "questionnaire-confirm");
  await page.getByRole("button", { name: "Looks right" }).click();
  await page.waitForTimeout(450);
  if (/part of your life/.test(await h1(page))) {
    assert((await page.getByRole("checkbox", { name: /entrepreneurship/i }).getAttribute("aria-checked")) === "true", "confirmed activity pre-selects its category");
    await tap(page, "Continue");
    await page.waitForTimeout(450);
  }
  assert(/finance/i.test(await h1(page)), "activity follow-up question");
  await shot(page, "questionnaire-followup");
  await walk(page);
  await page.getByText("Fictional Young Founders Award").first().waitFor({ timeout: 15000 });
  await shot(page, "results");
  const body = await page.locator("body").innerText();
  assert(!body.includes("Fictional Closed Award"), "closed scholarship excluded");
  assert(!/Texas-Only Award/.test(body.split("Not shown")[0] ?? body), "ineligible scholarship not in main list");
  await page.getByText("Fictional Young Founders Award").first().click();
  await page.getByText(/Why it matches/i).first().waitFor();
  const panel = await page.locator("body").innerText();
  assert(/finance|entrepreneur/i.test(panel), "explanation references the student's activity");
  assert(/nominated/i.test(panel), "unconfirmed eligibility shown for confirmation");
  await shot(page, "detail-panel");
  // Browser back returns to questions
  await page.keyboard.press("Escape");
  await page.goBack();
  await page.waitForTimeout(500);
  assert(!page.url().includes("results=1") && (await page.getByText(/That.s everything we need|Which|What|How|Would/).first().isVisible()), "browser Back returns to the questionnaire");
  await ctx.close();
});

/* ---------- Keyboard only ---------- */
await check("keyboard-only questionnaire reaches results", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await walk(page, { keyboard: true });
  await page.getByText("Fictional Young Founders Award").first().waitFor({ timeout: 15000 });
  await ctx.close();
});

/* ---------- Empty, failure, slow, cancel ---------- */
await check("empty results are honest when no verified records exist", async () => {
  const { ctx, page } = await newPage({}, { fixtures: false });
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await walk(page);
  await page.getByText(/No verified scholarships/i).first().waitFor({ timeout: 15000 });
  await shot(page, "results-empty");
  await ctx.close();
});

await check("search API failure shows an error with retry", async () => {
  const { ctx, page } = await newPage();
  await page.route("**/api/scholarships/search", (r) => r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Search is unavailable right now." }) }));
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await walk(page);
  await page.getByText(/unavailable/i).first().waitFor({ timeout: 10000 });
  await shot(page, "search-error");
  await page.unroute("**/api/scholarships/search");
  await page.getByRole("button", { name: /Try again|Retry/ }).first().click();
  await page.getByText("Fictional Young Founders Award").first().waitFor({ timeout: 15000 });
  await ctx.close();
});

await check("slow network: real stages show, cancel works, retry recovers", async () => {
  const { ctx, page } = await newPage();
  await page.route("**/api/scholarships/search", async (r) => { await new Promise((res) => setTimeout(res, 2500)); await r.continue().catch(() => {}); });
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await walk(page);
  await page.waitForTimeout(300);
  await shot(page, "discovery-running");
  await page.getByRole("button", { name: /Cancel/ }).click();
  await page.getByText(/cancelled/i).first().waitFor({ timeout: 5000 });
  await page.unroute("**/api/scholarships/search");
  await page.getByRole("button", { name: /Search again|Try again|Retry/ }).first().click();
  await page.getByText("Fictional Young Founders Award").first().waitFor({ timeout: 15000 });
  await ctx.close();
});

/* ---------- Mobile + reduced motion ---------- */
await check("mobile (iPhone 13) with reduced motion: questionnaire, results, full-screen detail", async () => {
  const { ctx, page } = await newPage({ ...devices["iPhone 13"], reducedMotion: "reduce" });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await shot(page, "home-mobile");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 1, `home has horizontal overflow ${overflow}px`);
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await shot(page, "questionnaire-mobile");
  await walk(page);
  await page.getByText("Fictional Young Founders Award").first().waitFor({ timeout: 15000 });
  await shot(page, "results-mobile");
  await page.getByText("Fictional Young Founders Award").first().click();
  await page.getByText(/Why it matches/i).first().waitFor();
  await shot(page, "detail-mobile");
  const o2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(o2 <= 1, `results have horizontal overflow ${o2}px`);
  await ctx.close();
});

/* ---------- Save → workspace → application ---------- */
await check("save and plan: handoff creates an application with official vs suggested checklist", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await walk(page);
  await page.getByText("Fictional Young Founders Award").first().click();
  await page.getByRole("button", { name: /Plan/ }).first().click();
  await page.waitForURL(/\/app\/scholarships\/[^/?]+$/, { timeout: 15000 });
  await page.getByText("Required by the scholarship").waitFor();
  await page.getByText("Suggested preparation").waitFor();
  await shot(page, "workspace-application");
  const box = page.getByRole("checkbox", { name: /Essay/ }).first();
  await box.click();
  assert((await box.getAttribute("aria-checked")) === "true", "checklist item toggles");
  await page.getByText(/1 of 2 official items done/).waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText(/1 of 2 official items done/).waitFor({ timeout: 8000 });
  await page.goto(`${BASE}/app/scholarships`, { waitUntil: "networkidle" });
  await page.getByText("Fictional Young Founders Award").first().waitFor();
  await shot(page, "workspace-list");
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle" });
  await page.getByText("What to do next").waitFor();
  await shot(page, "dashboard");
  await ctx.close();
});

/* ---------- Founder ---------- */
await check("founder tools are locked without the code and unlock with it", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/app/founder`, { waitUntil: "networkidle" });
  await page.getByText("Founder mode is off").waitFor();
  const code = process.env.FOUNDER_ACCESS_CODE;
  if (code) {
    await page.goto(`${BASE}/founder`);
    await page.getByLabel("Access code").fill("wrong-code-000000");
    await page.getByRole("button", { name: "Unlock" }).click();
    await page.getByText(/isn't right/).waitFor();
    await page.getByLabel("Access code").fill(code);
    await page.getByRole("button", { name: "Unlock" }).click();
    await page.waitForURL(/\/app\/founder/);
    await page.getByText("Match feedback").waitFor();
    await shot(page, "founder");
  }
  await ctx.close();
});

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (errors.length) console.log(`Console/page errors (${errors.length}):\n` + [...new Set(errors)].slice(0, 15).join("\n"));
process.exit(failed.length ? 1 : 0);
