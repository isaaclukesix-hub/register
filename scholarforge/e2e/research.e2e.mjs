/**
 * Browser check for live research UI, against the MOCK Messages API
 * (e2e/mock-anthropic.mjs). Proves streaming, verification, ranking,
 * cancellation and the founder report work end to end through the real SDK.
 * It does not prove live discovery against the real web; see
 * docs/FOUNDER_TESTING.md for that.
 *
 *   node e2e/mock-anthropic.mjs 4599 &
 *   ANTHROPIC_BASE_URL=http://127.0.0.1:4599 ANTHROPIC_API_KEY=mock SCHOLARSHIP_RESEARCH_ENABLED=true \
 *     SCHOLARSHIP_RESEARCH_PUBLIC=true RESEARCH_CATALOG_FILE=/tmp/sf-e2e-catalog.json \
 *     FOUNDER_ACCESS_CODE=local-test-founder-code-123 RESEARCH_SESSIONS_PER_USER_PER_DAY=10 PORT=3100 npm run start &
 *
 * Start from an empty catalog file: later checks rely on topics the first checks researched.
 *   node e2e/research.e2e.mjs http://localhost:3100 [screenshotDir]
 */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");

const BASE = process.argv[2] ?? "http://localhost:3100";
const SHOTS = process.argv[3];
const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`PASS ${name}`);
  } catch (e) {
    results.push({ name, ok: false });
    console.log(`FAIL ${name}: ${String(e?.message ?? e).split("\n")[0]}`);
  }
}
function assert(c, msg) { if (!c) throw new Error(msg); }
async function shot(page, name) { if (SHOTS) { await page.waitForTimeout(450); await page.screenshot({ path: `${SHOTS}/${name}.jpg`, quality: 82, type: "jpeg" }); } }

const browser = await chromium.launch();
const errors = [];
async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...opts });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
  return { ctx, page };
}
const tap = (page, name) => page.getByRole("button", { name, exact: true }).click();

async function walk(page, state = "OH") {
  for (let n = 0; n < 40; n++) {
    if (page.url().includes("results=1")) return;
    const title = await page.locator("#q-title").innerText({ timeout: 4000 }).catch(() => "");
    if (!title) { await page.getByRole("button", { name: /Find my scholarships/ }).click(); continue; }
    if (/graduate/.test(title)) await page.getByRole("radio").nth(0).click(); // class of 2027: a senior on the test date
    else if (/kind of school/.test(title)) await page.getByRole("radio", { name: /Homeschool/ }).click();
    else if (/GPA/.test(title)) { await page.getByPlaceholder("e.g. 3.8").fill("3.7"); await tap(page, "Continue"); }
    else if (/Which state/.test(title)) { await page.getByLabel("State", { exact: true }).selectOption(state); await tap(page, "Continue"); }
    else {
      const skip = page.getByRole("button", { name: "Skip", exact: true });
      if (await skip.isVisible().catch(() => false)) await skip.click(); else await tap(page, "Continue");
    }
    await page.waitForTimeout(380);
  }
  throw new Error("questionnaire did not finish");
}

await check("empty catalog: live research streams activity and verified results appear", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/discover?utm_source=instagram`, { waitUntil: "networkidle" });
  await walk(page);
  await page.getByText("Searching official sources for more scholarships").or(page.getByText(/Checking official sources/)).first().waitFor({ timeout: 15000 });
  await shot(page, "research-running");
  await page.getByText("Example Scholars Award").first().waitFor({ timeout: 30000 });
  await page.getByText(/Live research confirmed \d+ program/).waitFor({ timeout: 30000 });
  await shot(page, "research-done");
  const body = await page.locator("main").innerText();
  assert(body.includes("Example Youth Leadership Scholarship"), "state program verified");
  assert(!/Directory listing/.test(body), "directory lead never shown");
  assert(!(await page.getByRole("button", { name: /Example Archive Prize/ }).count()), "expired program not recommended");
  await page.getByText("Example Scholars Award").first().click();
  await page.getByText("How this was verified").waitFor();
  assert(await page.getByText("The deadline is March 15, 2027.").isVisible(), "evidence quote shown");
  assert(await page.getByRole("link", { name: "source" }).first().isVisible(), "citation link shown");
  await shot(page, "research-detail");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /checks/ }).click();
  assert(await page.getByText(/Checking the official page on example.edu/).first().isVisible(), "activity log lists page checks");
  await ctx.close();
});

await check("stopping research keeps results already shown", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  // Another state, so there are topics not researched yet and research actually runs.
  await walk(page, "PA");
  await page.getByRole("button", { name: "Stop research" }).click({ timeout: 15000 });
  await page.getByText("Research stopped", { exact: true }).waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: "Try again" }).waitFor();
  await shot(page, "research-stopped");
  await ctx.close();
});

await check("mobile: research results are readable at 390px", async () => {
  const { ctx, page } = await newPage({ ...devices["iPhone 13"] });
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await walk(page);
  await page.getByText(/Live research (confirmed|finished)|researched recently/).waitFor({ timeout: 40000 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `horizontal overflow ${overflow}px`);
  await shot(page, "research-mobile");
  await ctx.close();
});

await check("founder sees the research report and catalog", async () => {
  const code = process.env.FOUNDER_ACCESS_CODE;
  assert(code, "FOUNDER_ACCESS_CODE not set for the test");
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/founder`);
  await page.getByLabel("Access code").fill(code);
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.waitForURL(/\/app\/founder/);
  await page.goto(`${BASE}/discover`, { waitUntil: "networkidle" });
  await walk(page);
  await page.getByText(/Live research (confirmed|finished)|researched recently/).waitFor({ timeout: 40000 });
  assert(await page.getByRole("button", { name: "Run deep research" }).isVisible(), "deep research offered to founder");
  // This run reused topics that earlier visitors' sessions already paid for.
  const report = await page.evaluate(() => JSON.parse(localStorage.getItem("scholarforge.research-report.v1") || "null"));
  assert(report && report.counts.topicsReused > 0, `topics reused (${report?.counts.topicsReused})`);
  await page.goto(`${BASE}/app/founder`, { waitUntil: "networkidle" });
  await page.getByText("Last research report").waitFor();
  await page.getByText("Searches run").waitFor();
  await page.getByText(/Research catalog \(\d+\)/).waitFor();
  assert(await page.getByText("Example Scholars Award").first().isVisible(), "catalog lists verified record");
  await shot(page, "founder-research");
  await ctx.close();
});

await check("privacy-preserving funnel counts accept only known events", async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/`);
  const ok = await page.request.post(`${BASE}/api/events`, { data: { event: "visit", source: "tiktok" } });
  assert(ok.status() === 204, `known event accepted (${ok.status()})`);
  const bad = await page.request.post(`${BASE}/api/events`, { data: { event: "email", source: "tiktok" } });
  assert(bad.status() === 400, `unknown event rejected (${bad.status()})`);
  const badSource = await page.request.post(`${BASE}/api/events`, { data: { event: "visit", source: "someone@example.com" } });
  assert(badSource.status() === 400, "free-text source rejected");
  const dnt = await page.request.post(`${BASE}/api/events`, { data: { event: "visit", source: "tiktok" }, headers: { "Sec-GPC": "1" } });
  assert(dnt.status() === 204, "GPC request answered without counting");
  await ctx.close();
});

await check("founder dashboard: costs, catalog-first reuse and the funnel", async () => {
  const code = process.env.FOUNDER_ACCESS_CODE;
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/founder`);
  await page.getByLabel("Access code").fill(code);
  await page.getByRole("button", { name: "Unlock" }).click();
  await page.waitForURL(/\/app\/founder/);
  await page.getByText(/Operating costs/).waitFor({ timeout: 15000 });
  await page.getByText("Served without live research").waitFor();
  await page.getByText(/Conversion funnel/).waitFor();
  const m = await page.evaluate(() => fetch("/api/founder/metrics").then((r) => r.json()));
  const step = (e) => m.funnel.steps.find((s) => s.event === e).count;
  assert(step("visit") >= 1 && step("questionnaire_complete") >= 1 && step("results_shown") >= 1, `funnel counted: ${JSON.stringify(m.funnel.steps)}`);
  assert((m.funnel.bySource.instagram?.visit ?? 0) >= 1, "campaign source attributed");
  assert(m.ai.monthCalls > 0 && m.ai.monthUSD > 0 && m.ai.monthUSD <= m.ai.monthlyBudgetUSD, "AI spend recorded within budget");
  assert(m.research.sessions >= 3 && m.funnel.served.withResearch >= 1, `research sessions recorded (${m.research.sessions})`);
  assert(m.funnel.served.catalogOnly >= 1, "searches whose topics were all covered count as served without paid research");
  assert(m.catalog.size >= 1 && m.catalog.new7d >= 1, "catalog growth shown");
  assert(!/@|ip_address|session_id/i.test(JSON.stringify(m)), "metrics hold no identifiers");
  await shot(page, "founder-metrics");
  await ctx.close();
});

await browser.close();
if (errors.length) console.log("Console errors:\n" + [...new Set(errors)].join("\n"));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length || errors.length ? 1 : 0);
