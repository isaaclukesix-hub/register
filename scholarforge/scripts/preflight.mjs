#!/usr/bin/env node
/**
 * Free preflight check before the first live research session.
 *
 *   node scripts/preflight.mjs
 *
 * Reads .env.local (and the shell environment), checks the spending and access
 * settings, and asks the Anthropic Models API whether your key can use each
 * configured model. Looking up a model is not billed. The key is never
 * printed, logged or written anywhere.
 *
 * Not checked here (it can't be checked for free): whether web search is
 * enabled for your organization. The first research session reports that.
 */
import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const fileEnv = {};
if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) fileEnv[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const env = { ...fileEnv, ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k in fileEnv || k === "ANTHROPIC_BASE_URL")) };
const get = (k, d = "") => (env[k] ?? d).trim();

let failures = 0;
const pass = (m) => console.log(`PASS  ${m}`);
const fail = (m) => {
  failures++;
  console.log(`FAIL  ${m}`);
};
const warn = (m) => console.log(`WARN  ${m}`);

console.log("ScholarForge preflight (no billed API calls)\n");

if (!existsSync(".env.local")) fail(".env.local not found in this folder. Run this from the scholarforge folder after creating it.");
else {
  try {
    execFileSync("git", ["check-ignore", "-q", ".env.local"], { stdio: "ignore" });
    pass(".env.local exists and is ignored by git");
  } catch {
    fail(".env.local is NOT ignored by git. Don't commit it; check .gitignore.");
  }
}

const key = get("ANTHROPIC_API_KEY");
if (!key) fail("ANTHROPIC_API_KEY is not set in .env.local");
else if (!/^sk-ant-/.test(key)) warn(`ANTHROPIC_API_KEY is set (${key.length} characters) but doesn't look like an Anthropic API key`);
else pass(`ANTHROPIC_API_KEY is set (${key.length} characters; not shown)`);
for (const [k, v] of Object.entries(env)) if (k.startsWith("NEXT_PUBLIC_") && key && v.includes(key)) fail(`${k} contains your API key. NEXT_PUBLIC_ values are sent to browsers. Remove it.`);

if (get("SCHOLARSHIP_RESEARCH_ENABLED") === "true") pass("SCHOLARSHIP_RESEARCH_ENABLED=true");
else fail("Set SCHOLARSHIP_RESEARCH_ENABLED=true");
if (get("SCHOLARSHIP_RESEARCH_PUBLIC") === "true") fail("SCHOLARSHIP_RESEARCH_PUBLIC=true lets anyone trigger paid research. Remove it for founder validation.");
else pass("Live research is founder-only (SCHOLARSHIP_RESEARCH_PUBLIC is not true)");
const code = get("FOUNDER_ACCESS_CODE");
if (code.length >= 12) pass(`FOUNDER_ACCESS_CODE is set (${code.length} characters)`);
else fail("FOUNDER_ACCESS_CODE must be at least 12 random characters");

const monthly = Number(get("AI_MONTHLY_BUDGET_USD", "10"));
const daily = Number(get("AI_DAILY_BUDGET_USD", "2"));
if (monthly <= 10) pass(`Monthly AI budget $${monthly}`);
else fail(`AI_MONTHLY_BUDGET_USD is $${monthly}; the agreed founder budget is $10. Lower it.`);
if (daily <= 2) pass(`Daily AI budget $${daily}`);
else fail(`AI_DAILY_BUDGET_USD is $${daily}; the agreed daily budget is $2. Lower it.`);
if (get("AI_EMERGENCY_STOP") === "true" || get("RESEARCH_EMERGENCY_STOP") === "true") warn("An emergency stop is on: research won't run until it's removed.");

const base = (get("ANTHROPIC_BASE_URL") || "https://api.anthropic.com").replace(/\/$/, "");
if (base !== "https://api.anthropic.com") warn(`ANTHROPIC_BASE_URL is set to ${new URL(base).host}. The app will send requests there instead of api.anthropic.com. Unset it in the shell that runs the server unless that's intended.`);

const models = [...new Set([
  get("RESEARCH_MODEL", "claude-sonnet-5-5"),
  get("RESEARCH_EXTRACTION_MODEL", "claude-haiku-5-5"),
  get("ANTHROPIC_MODEL", "claude-sonnet-5-5"),
  get("AI_EXTRACTION_MODEL", "claude-haiku-5-5"),
].filter(Boolean))];
if (key) {
  for (const id of models) {
    try {
      const r = await fetch(`${base}/v1/models/${encodeURIComponent(id)}`, { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } });
      if (r.ok) {
        const m = await r.json();
        pass(`Model ${id} is available to this key${m.display_name ? ` (${m.display_name})` : ""}`);
      } else if (r.status === 401) fail(`The API rejected the key (401) while checking ${id}. Check ANTHROPIC_API_KEY.`);
      else if (r.status === 404) fail(`Model ${id} was not found for this key (404). Check the model id.`);
      else fail(`Checking ${id} returned HTTP ${r.status}`);
    } catch (e) {
      fail(`Could not reach ${new URL(base).host}: ${e.message}`);
      break;
    }
  }
}

console.log(
  failures
    ? `\n${failures} problem${failures === 1 ? "" : "s"} to fix before running live research.`
    : "\nReady. Also confirm in the Claude Console: web search is enabled for your organization, and a monthly spend limit is set.",
);
process.exit(failures ? 1 : 0);
