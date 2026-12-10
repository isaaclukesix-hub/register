#!/usr/bin/env node
/**
 * Live research check, for the founder's authorized environment.
 *
 * Runs one real discovery session (real Claude API, real web search and fetch)
 * against a running ScholarForge server and prints what happened: activities,
 * verified programs, rejections, and estimated cost. It spends real money,
 * bounded by the server's RESEARCH_* limits.
 *
 * 1. Start the server with your own key (never commit it):
 *      ANTHROPIC_API_KEY=... SCHOLARSHIP_RESEARCH_ENABLED=true FOUNDER_ACCESS_CODE=... npm run build && npm run start
 * 2. Run:
 *      FOUNDER_ACCESS_CODE=... node scripts/live-research-check.mjs http://localhost:3000 [--deep] [--fresh] [--profile ./my-profile.json]
 *
 *   --fresh  search topics again even if they were researched recently (costs more).
 *
 * Without --profile it uses a FICTIONAL sample profile. A real profile file
 * should live outside the repository (or under .data/, which is gitignored).
 * Nothing from the profile is printed or written by this script.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const args = process.argv.slice(2);
const base = (args.find((a) => /^https?:\/\//.test(a)) ?? "http://localhost:3000").replace(/\/$/, "");
const deep = args.includes("--deep");
const fresh = args.includes("--fresh");
const pIdx = args.indexOf("--profile");
const code = process.env.FOUNDER_ACCESS_CODE;
if (!code) {
  console.error("Set FOUNDER_ACCESS_CODE to the value the server uses.");
  process.exit(2);
}

// Fictional sample. No real person.
const sample = {
  graduationYear: new Date().getMonth() >= 7 ? new Date().getFullYear() + 1 : new Date().getFullYear(),
  schoolKind: "homeschool",
  state: "TX",
  citizenship: "us_citizen",
  gpa: { value: 3.8, scale: 4 },
  collegePlan: "four_year",
  colleges: [{ name: "Texas A&M University", status: "applying" }, { name: "Baylor University", status: "considering" }],
  majors: ["Finance"],
  activities: [
    { id: "a1", category: "other", name: "Investment club", role: "Founder and president", leadership: true, founded: true, years: 2 },
    { id: "a2", category: "debate", name: "Speech and debate", years: 3, competitive: "state" },
    { id: "a3", category: "community_service", name: "Food pantry volunteer", years: 2 },
  ],
  interests: ["economics", "entrepreneurship"],
  preferences: {},
};
const profile = pIdx >= 0 ? JSON.parse(readFileSync(args[pIdx + 1], "utf8")) : sample;

const unlock = await fetch(`${base}/api/founder`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
if (!unlock.ok) {
  console.error(`Founder unlock failed (${unlock.status}). Check FOUNDER_ACCESS_CODE on the server and here.`);
  process.exit(2);
}
const cookie = (unlock.headers.get("set-cookie") ?? "").split(";")[0];

const started = Date.now();
const res = await fetch(`${base}/api/scholarships/search`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: cookie },
  body: JSON.stringify({ profile, research: { mode: deep ? "deep" : "standard", fresh } }),
});
if (!res.ok || !res.body) {
  console.error(`Search failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}

let last = null;
let report = null;
let unavailable = null;
const decoder = new TextDecoder();
let buf = "";
for await (const chunk of res.body) {
  buf += decoder.decode(chunk, { stream: true });
  let nl;
  while ((nl = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, nl).trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    const e = JSON.parse(line);
    const t = ((Date.now() - started) / 1000).toFixed(1).padStart(6);
    if (e.type === "activity") console.log(`${t}s  ${e.status.padEnd(7)} ${e.label}${e.detail ? `: ${e.detail}` : ""}`);
    else if (e.type === "result") last = e;
    else if (e.type === "research_unavailable") unavailable = e;
    else if (e.type === "research_done") report = e.report;
    else if (e.type === "error") console.error(`error: ${e.message}`);
  }
}

if (unavailable) {
  console.error(`\nLive research did not run: ${unavailable.message} (${unavailable.reason})`);
  process.exit(1);
}
// Everything needed to judge quality by hand: who it's for, what it pays, when it's due, where to apply, and the quoted evidence.
const describe = (r) => {
  const s = r.scholarship;
  const v = s.verification;
  const e = s.eligibility ?? {};
  const elig = [
    e.gradeLevels?.length ? `grades: ${e.gradeLevels.join("/")}` : null,
    e.states?.length ? `states: ${e.states.join(",")}` : null,
    e.universities?.length ? `schools: ${e.universities.join("; ")}` : null,
    e.minGpa ? `min GPA ${e.minGpa.value}/${e.minGpa.scale}` : null,
    e.citizenship?.length ? `citizenship: ${e.citizenship.join("/")}` : null,
    e.financialNeed && e.financialNeed !== "not_mentioned" ? `financial need ${e.financialNeed}` : null,
    ...(e.other ?? []).slice(0, 3),
  ].filter(Boolean);
  const lines = [
    `- ${s.name} (${s.provider})`,
    `    award: ${s.award.text ?? "not stated"} | deadline: ${s.deadline.date ?? (s.deadline.rolling ? "rolling" : s.deadline.text ?? "?")} | status: ${v?.status ?? "catalog"}${v?.academicYear ? ` | year ${v.academicYear}` : ""}`,
    `    fit: ${r.band} | eligibility: ${r.eligibility?.status ?? "?"}${r.eligibility?.toConfirm?.length ? ` (confirm: ${r.eligibility.toConfirm.slice(0, 3).join("; ")})` : ""}`,
    r.reasons?.length ? `    why: ${r.reasons.slice(0, 3).join("; ")}` : null,
    `    eligibility on page: ${elig.join(" | ") || "none extracted"}`,
    `    official page: ${s.url}`,
    v?.applicationUrl && v.applicationUrl !== s.url ? `    apply at: ${v.applicationUrl}` : null,
    ...(v?.evidence ?? []).slice(0, 3).map((x) => `    evidence (${x.field}): "${x.quote}"`),
    v?.flags?.length ? `    flags: ${v.flags.join(", ")}` : null,
  ];
  return lines.filter(Boolean).join("\n");
};
console.log(`\n=== Recommendations (${last?.recommendations?.length ?? 0}) ===`);
for (const r of last?.recommendations ?? []) console.log(describe(r));
console.log(`\n=== Browse only: real, deadline not confirmed (${last?.browse?.length ?? 0}) ===`);
for (const r of last?.browse ?? []) console.log(describe(r));
if (report) {
  console.log("\n=== Report ===");
  console.log(JSON.stringify({ counts: report.counts, rejections: report.rejections, usage: report.usage, stopped: report.stopped, errors: report.errors }, null, 2));
  mkdirSync(".data", { recursive: true });
  const file = `.data/research-report-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(`\nFull report written to ${file} (gitignored).`);
  const u = report.usage;
  console.log(`\nCost (computed from API-reported usage at list prices): $${u.costUSD.toFixed(4)} | ${u.calls} API calls | ${u.searches} searches | ${u.fetches} page fetches | ${u.inputTokens} input / ${u.outputTokens} output tokens`);
  console.log(`Reuse: ${report.counts.topicsReused} topics reused, ${report.counts.reusedFromCatalog} pages reused from the catalog, ${report.counts.pagesFetched} pages fetched fresh`);
  console.log("Compare with the Usage page in the Claude Console for the billed amount.");
}
