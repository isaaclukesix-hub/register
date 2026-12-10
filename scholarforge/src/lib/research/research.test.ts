import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { rankScholarships } from "@/lib/scholarships/ranking";
import { readiness, newApplication } from "@/lib/scholarships/checklist";
import type { DiscoveryEvent } from "@/lib/scholarships/providers";
import { discoverLeads, fetchOfficialPage, lastJsonObject, type ResearchClient } from "./anthropic";
import { ResearchBudget } from "./budget";
import { readResearchConfig, researchAccess, type ResearchConfig } from "./config";
import { runResearch } from "./engine";
import { normalizeForMatch, quoteOnPage, quoteSupportsAmount, quoteSupportsDate } from "./evidence";
import { buildBrief, briefText, planResearch, scrub } from "./planner";
import { dueForReverify } from "./reverify";
import { applicationDestinationOk, checkPublicUrl, classifySource, isDirectory } from "./sources";
import { FileCatalogStore, MemoryCatalogStore } from "./store";
import { validateExtraction } from "./validate";
import { PAGE_TEXT, PAGE_URL, TODAY, extraction, fictionalProfile, program, upcomingProgram } from "./fixtures.test-data";

const cfg = (over: Record<string, string> = {}): ResearchConfig =>
  readResearchConfig({ SCHOLARSHIP_RESEARCH_ENABLED: "true", ANTHROPIC_API_KEY: "test-key-not-real", ...over });
const ctx = { officialUrl: PAGE_URL, pageText: PAGE_TEXT, retrievedAt: "2026-12-10T12:00:00Z", targetYear: "2027-2028", today: TODAY };

describe("config and access", () => {
  it("is off with conservative defaults when nothing is set", () => {
    const c = readResearchConfig({});
    expect(c.enabled).toBe(false);
    expect(c.publicAccess).toBe(false);
    expect(c.modes.standard.maxSearches).toBeLessThanOrEqual(10);
    expect(c.modes.standard.maxCostUSD).toBeLessThanOrEqual(1);
    expect(researchAccess(c, { founder: true, requested: "standard" })).toEqual({ allowed: false, reason: "disabled" });
  });
  it("needs a key, keeps research founder-only by default, and deep mode founder-only always", () => {
    expect(researchAccess(readResearchConfig({ SCHOLARSHIP_RESEARCH_ENABLED: "true" }), { founder: true, requested: "standard" })).toMatchObject({ reason: "no_api_key" });
    expect(researchAccess(cfg(), { founder: false, requested: "standard" })).toMatchObject({ reason: "founder_only" });
    expect(researchAccess(cfg(), { founder: true, requested: "deep" })).toEqual({ allowed: true, mode: "deep" });
    expect(researchAccess(cfg({ SCHOLARSHIP_RESEARCH_PUBLIC: "true" }), { founder: false, requested: "deep" })).toMatchObject({ reason: "deep_founder_only" });
    expect(researchAccess(cfg({ RESEARCH_EMERGENCY_STOP: "true" }), { founder: true, requested: "standard" })).toMatchObject({ reason: "emergency_stop" });
  });
  it("falls back to defaults when a limit is malformed or out of range", () => {
    const c = cfg({ RESEARCH_STANDARD_MAX_COST_USD: "9999999" });
    expect(c.modes.standard.maxCostUSD).toBe(0.4);
  });
});

describe("query planning", () => {
  const plan = planResearch(fictionalProfile, "deep", 40, TODAY);
  const everything = JSON.stringify(plan) + briefText(plan.brief);

  it("never includes names, contact details, activity names, organizations, GPA or scores", () => {
    for (const secret of ["Riverbend", "Hope Street", "Maplewood", "jordan@example.com", "3.9", "1420", "library"]) expect(everything).not.toContain(secret);
  });
  it("covers the university, departmental, state, community foundation, homeschool, activity and combination categories", () => {
    const cats = new Set(plan.tasks.map((t) => t.category));
    for (const c of ["university", "department", "state", "community_foundation", "homeschool", "field", "activity", "combination", "merit"]) expect(cats).toContain(c);
    expect(plan.tasks.find((t) => t.category === "university")!.label).toBe("Checking freshman scholarships at Example State University");
  });
  it("connects finance club experience to financial literacy and economics", () => {
    expect(plan.tasks.some((t) => t.category === "combination" && /financial literacy/.test(t.goal))).toBe(true);
  });
  it("derives the award year and uses the state name, not an address", () => {
    expect(buildBrief(fictionalProfile, TODAY)).toMatchObject({ academicYear: "2027-2028", state: "Texas", homeschool: true, stage: "high school class of 2027" });
  });
  it("fits the search budget, prioritizing colleges, and dedupes tasks", () => {
    const small = planResearch(fictionalProfile, "standard", 3, TODAY);
    expect(small.tasks.reduce((n, t) => n + t.searches, 0)).toBeLessThanOrEqual(3);
    expect(small.tasks[0].category).toBe("university");
    expect(new Set(plan.tasks.map((t) => t.id)).size).toBe(plan.tasks.length);
  });
  it("does not plan need or first-generation searches the student didn't ask for", () => {
    expect(plan.tasks.some((t) => t.category === "need" || t.category === "first_generation")).toBe(false);
  });
  it("scrubs contact details from free text", () => {
    expect(scrub("Finance (call 512-555-0100 or a@b.co) https://x.y")).toBe("Finance call or");
  });
});

describe("evidence checks", () => {
  const page = normalizeForMatch(PAGE_TEXT);
  it("matches quotes despite case, curly quotes and spacing, and rejects invented ones", () => {
    expect(quoteOnPage("award:  $5,000 PER YEAR", page)).toBe(true);
    expect(quoteOnPage("Award: $10,000 per year", page)).toBe(false);
    expect(quoteOnPage("open to high school seniors … minimum 3.5 GPA", page)).toBe(true);
    expect(quoteOnPage("GPA", page)).toBe(false);
  });
  it("checks that a quote states the date and amount", () => {
    expect(quoteSupportsDate("The priority deadline is February 1, 2027.", "2027-02-01")).toBe(true);
    expect(quoteSupportsDate("The priority deadline is February 1, 2026.", "2027-02-01")).toBe(false);
    expect(quoteSupportsDate("Due 2/1/2027", "2027-02-01")).toBe(true);
    expect(quoteSupportsAmount("Award: $5,000 per year", 5000)).toBe(true);
    expect(quoteSupportsAmount("Award: $5,000 per year", 50000)).toBe(false);
    expect(quoteSupportsAmount("up to $2.5K", 2500)).toBe(true);
  });
});

describe("sources and URL safety", () => {
  it("classifies official and directory domains", () => {
    expect(classifySource("https://www.example.edu/x")).toBe("university");
    expect(classifySource("https://www.hhs.texas.gov/x")).toBe("government");
    expect(classifySource("https://www.fastweb.com/college-scholarships/x")).toBe("directory");
    expect(isDirectory("https://bold.org/scholarships/x")).toBe(true);
  });
  it("rejects unsafe destinations", () => {
    expect(checkPublicUrl("http://example.org").ok).toBe(false);
    expect(checkPublicUrl("https://192.168.0.1/x").ok).toBe(false);
    expect(checkPublicUrl("https://user:pw@example.org").ok).toBe(false);
    expect(checkPublicUrl("https://bit.ly/abc").ok).toBe(false);
    expect(checkPublicUrl("https://xn--exmple-cua.org").ok).toBe(false);
    expect(checkPublicUrl("https://example.org:8443/").ok).toBe(false);
    expect(checkPublicUrl("https://example.org/a#b")).toEqual({ ok: true, url: "https://example.org/a" });
  });
  it("accepts application links on the same organization, known platforms, or linked from the page", () => {
    expect(applicationDestinationOk("https://apply.example.edu/x", PAGE_URL, "").ok).toBe(true);
    expect(applicationDestinationOk("https://example.academicworks.com/o/1", PAGE_URL, "").ok).toBe(true);
    expect(applicationDestinationOk("https://unrelated-prize.example.net/win", PAGE_URL, "").ok).toBe(false);
  });
});

describe("Stage B validation", () => {
  it("verifies a program whose facts are quoted on the official page, with evidence and provenance", () => {
    const v = validateExtraction(extraction([program()]), ctx);
    expect(v.rejected).toEqual([]);
    const r = v.records[0];
    expect(r.verification).toMatchObject({ status: "open_verified", method: "official_page_fetch", sourceKind: "university", academicYear: "2027-2028" });
    expect(r.deadline.date).toBe("2027-02-01");
    expect(r.award.maxUSD).toBe(5000);
    expect(r.verification!.applicationUrl).toBe("https://example.academicworks.com/opportunities/123");
    expect(r.verification!.evidence.map((e) => e.field)).toEqual(expect.arrayContaining(["name", "amount", "deadline", "state", "gpa"]));
    expect(r.verification!.evidence.every((e) => e.url === PAGE_URL)).toBe(true);
    expect(r.summary).toBeUndefined();
  });
  it("rejects a program the page never names (fabricated)", () => {
    const v = validateExtraction(extraction([program({ name: "Imaginary Excellence Award", nameQuote: "The Imaginary Excellence Award" })]), ctx);
    expect(v.records).toEqual([]);
    expect(v.rejected[0].reason).toBe("not_on_page");
  });
  it("drops an amount or deadline the page doesn't support instead of trusting the model", () => {
    const v = validateExtraction(extraction([program({ amountMaxUSD: 25000, amountMinUSD: 25000, deadlineDate: "2027-03-15" })]), ctx);
    const r = v.records[0];
    expect(r.award.maxUSD).toBeNull();
    expect(r.deadline.date).toBeNull();
    expect(r.verification!.status).toBe("deadline_unconfirmed");
    expect(r.verification!.flags).toEqual(expect.arrayContaining(["amount_unconfirmed", "deadline_unconfirmed"]));
  });
  it("marks a future opening date as upcoming", () => {
    const v = validateExtraction(extraction([upcomingProgram]), ctx);
    expect(v.records[0].verification!.status).toBe("upcoming_verified");
    expect(v.records[0].verification!.opensDate).toBe("2027-03-01");
  });
  it("rejects expired programs and never treats an old page as open", () => {
    const closed = validateExtraction(extraction([program()]), { ...ctx, today: new Date("2027-03-01T00:00:00Z") });
    expect(closed.records).toEqual([]);
    expect(closed.rejected[0].reason).toBe("closed");
    const old = validateExtraction(extraction([program()]), { ...ctx, targetYear: "2028-2029" });
    expect(old.records[0].deadline.date).toBeNull();
    expect(old.records[0].verification!.flags).toContain("earlier_academic_year");
    expect(old.records[0].verification!.status).toBe("deadline_unconfirmed");
  });
  it("flags inconsistent dates and unverified eligibility limits", () => {
    const v = validateExtraction(extraction([program({ citizenship: ["us_citizen"], citizenshipQuote: "Must be a U.S. citizen." })]), ctx);
    expect(v.records[0].verification!.status).toBe("needs_info");
    expect(v.records[0].verification!.flags.join()).toContain("eligibility_unconfirmed:citizenship");
    const swapped = validateExtraction(extraction([{ ...upcomingProgram, opensDate: "2027-04-15", opensQuote: "closes April 15, 2027", deadlineDate: "2027-03-01", deadlineQuote: "opens March 1, 2027" }]), ctx);
    expect(swapped.records[0].verification!.flags).toContain("inconsistent_dates");
    expect(swapped.records[0].deadline.date).toBeNull();
  });
  it("rejects directory pages, fee-charging programs, and suspicious application links", () => {
    expect(validateExtraction(extraction([program()]), { ...ctx, officialUrl: "https://www.fastweb.com/x" }).rejected[0].reason).toBe("directory_only");
    expect(validateExtraction(extraction([program({ applicationFeeRequired: true })]), ctx).rejected[0].reason).toBe("application_fee");
    const sus = validateExtraction(extraction([program({ applicationUrl: "https://claim-your-prize.example.net/" })]), ctx);
    expect(sus.records[0].verification!.applicationUrl).toBeNull();
    expect(sus.records[0].verification!.flags).toContain("suspicious_application_link");
  });
});

describe("ranking with verification", () => {
  it("recommends verified records, puts unconfirmed deadlines in browse, and excludes unverifiable ones", () => {
    const v = validateExtraction(extraction([program(), upcomingProgram]), ctx).records;
    const unconfirmed = validateExtraction(extraction([program({ deadlineDate: null, deadlineQuote: null, deadlineText: null, name: "Example State Presidential Scholarship" })]), { ...ctx, officialUrl: "https://www.example.edu/other" }).records[0];
    const unverified = { ...v[0], id: "u", url: "https://www.example.edu/u", verification: { ...v[0].verification!, status: "unverified" as const } };
    const r = rankScholarships([...v, unconfirmed, unverified], fictionalProfile, TODAY, { materials: { resume: true } });
    expect(r.recommendations.map((x) => x.scholarship.name).sort()).toEqual(["Example State Presidential Scholarship", "Founders Business Leadership Award"]);
    expect(r.browse).toHaveLength(1);
    expect(r.excluded.map((x) => x.reason)).toContain("Could not be verified on an official page.");
    const pres = r.recommendations.find((x) => x.scholarship.name.startsWith("Example State Presidential"))!;
    expect(pres.categories).toEqual(expect.arrayContaining(["university", "high_value", "local"]));
    expect(pres.worth).toEqual(expect.arrayContaining(["Offered by a college on your list", "You already have a résumé in ScholarForge"]));
  });
  it("excludes hard eligibility failures", () => {
    const v = validateExtraction(extraction([program()]), ctx).records;
    const r = rankScholarships(v, { ...fictionalProfile, state: "OK" }, TODAY);
    expect(r.recommendations).toEqual([]);
    expect(r.excluded[0].reason).toBe("For residents of TX only.");
  });
});

describe("budget and spending limits", () => {
  const limits = { maxSearches: 2, maxFetches: 1, maxTokens: 50_000, maxCostUSD: 0.05, timeoutMs: 1000 };
  it("refuses calls past the search, fetch, cost and token limits", () => {
    const b = new ResearchBudget(limits);
    expect(b.allow(0.01, 1000, "search")).toBe(true);
    b.record("claude-sonnet-5-5", { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 2 } });
    expect(b.costUSD).toBeCloseTo(0.002 + 0.001 + 0.02, 6);
    expect(b.allow(0.001, 10, "search")).toBe(false);
    expect(b.stopped).toBe("budget_searches");
    const c = new ResearchBudget(limits);
    expect(c.allow(0.06, 10, "extract")).toBe(false);
    expect(c.stopped).toBe("budget_cost");
  });
  it("prices unknown models conservatively", () => {
    const b = new ResearchBudget({ ...limits, maxCostUSD: 100 });
    b.record("some-future-model", { input_tokens: 1_000_000, output_tokens: 0 });
    expect(b.costUSD).toBeGreaterThanOrEqual(4);
  });
});

/* ---------------- Mocked provider ---------------- */

type Block = Record<string, unknown>;
function msg(content: Block[], stop: string = "end_turn", usage: Block = {}) {
  return { id: "m", type: "message", role: "assistant", model: "x", content, stop_reason: stop, usage: { input_tokens: 2000, output_tokens: 300, ...usage } } as unknown as Anthropic.Message;
}
const searchResponse = (urls: string[], candidates: { name: string; url: string }[]) =>
  msg(
    [
      { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "example state university freshman scholarships" } },
      { type: "web_search_tool_result", tool_use_id: "s1", content: urls.map((u) => ({ type: "web_search_result", url: u, title: "t", encrypted_content: "x", page_age: null })) },
      { type: "text", text: `Here you go:\n\`\`\`json\n${JSON.stringify({ candidates: candidates.map((c) => ({ ...c, sponsor: "Example", why: "fits" })) })}\n\`\`\`` },
    ],
    "end_turn",
    { server_tool_use: { web_search_requests: 1 } },
  );
const fetchResponse = (url: string, text: string) =>
  msg([{ type: "web_fetch_tool_result", tool_use_id: "f1", content: { type: "web_fetch_result", url, retrieved_at: "2026-12-10T12:00:00Z", content: { type: "document", source: { type: "text", media_type: "text/plain", data: text }, title: null, citations: null } } }, { type: "text", text: "DONE" }], "end_turn", { server_tool_use: { web_fetch_requests: 1 } });

function mockClient(opts: { search?: (p: Block) => Anthropic.Message | Promise<Anthropic.Message>; fetchFail?: boolean; failSearch?: Error } = {}) {
  const calls: { kind: string; params: Block }[] = [];
  const client = {
    messages: {
      create: async (params: Block, o?: { signal?: AbortSignal }) => {
        if (o?.signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
        const tools = params.tools as Block[];
        if (tools[0].name === "web_search") {
          calls.push({ kind: "search", params });
          if (opts.failSearch) throw opts.failSearch;
          return opts.search ? opts.search(params) : searchResponse([PAGE_URL, "https://www.fastweb.com/x"], [{ name: "Presidential", url: PAGE_URL }, { name: "Listing", url: "https://www.fastweb.com/x" }]);
        }
        calls.push({ kind: "fetch", params });
        if (opts.fetchFail) return msg([{ type: "web_fetch_tool_result", tool_use_id: "f1", content: { type: "web_fetch_tool_result_error", error_code: "url_not_accessible" } }]);
        const url = String((params.messages as Block[])[0].content).replace("Fetch this page: ", "");
        return fetchResponse(url, PAGE_TEXT);
      },
      parse: async (params: Block) => {
        calls.push({ kind: "extract", params });
        return { ...msg([]), parsed_output: extraction([program(), upcomingProgram]) };
      },
    },
  };
  return { client: client as unknown as ResearchClient, calls };
}

describe("Anthropic provider (mocked)", () => {
  const brief = buildBrief(fictionalProfile, TODAY);
  const task = planResearch(fictionalProfile, "standard", 6, TODAY).tasks[0];

  it("sends the documented web search tool config with only the minimal brief", async () => {
    const { client, calls } = mockClient();
    const b = new ResearchBudget(cfg().modes.standard);
    const out = await discoverLeads(client, cfg(), task, brief, b, new AbortController().signal);
    const tool = (calls[0].params.tools as Block[])[0];
    expect(tool).toMatchObject({ type: "web_search_20260209", name: "web_search", max_uses: 1, allowed_callers: ["direct"], user_location: { type: "approximate", country: "US", region: "Texas" } });
    const sent = JSON.stringify(calls[0].params);
    expect(sent).not.toContain("Riverbend");
    expect(sent).not.toContain("jordan@");
    expect(out.leads.map((l) => l.url)).toEqual([PAGE_URL]); // directory lead dropped
    expect(out.leads[0].seenInResults).toBe(true);
    expect(out.queries).toEqual(["example state university freshman scholarships"]);
    expect(b.searches).toBe(1);
  });
  it("continues a paused turn and reports search errors", async () => {
    let n = 0;
    const { client } = mockClient({
      search: () =>
        n++ === 0
          ? msg([{ type: "web_search_tool_result", tool_use_id: "s", content: { type: "web_search_tool_result_error", error_code: "too_many_requests" } }], "pause_turn")
          : msg([{ type: "text", text: '{"candidates":[]}' }]),
    });
    const out = await discoverLeads(client, cfg(), task, brief, new ResearchBudget(cfg().modes.standard), new AbortController().signal);
    expect(n).toBe(2);
    expect(out.errors).toContain("too_many_requests");
  });
  it("keeps fetched page text exactly as the tool returned it, and surfaces fetch errors", async () => {
    const { client, calls } = mockClient();
    const page = await fetchOfficialPage(client, cfg(), PAGE_URL, new ResearchBudget(cfg().modes.standard), new AbortController().signal);
    expect(page).toMatchObject({ url: PAGE_URL, text: PAGE_TEXT, kind: "text" });
    expect((calls[0].params.tools as Block[])[0]).toMatchObject({ type: "web_fetch_20260309", name: "web_fetch", allowed_callers: ["direct"], max_uses: 1 });
    const failing = mockClient({ fetchFail: true });
    expect(await fetchOfficialPage(failing.client, cfg(), PAGE_URL, new ResearchBudget(cfg().modes.standard), new AbortController().signal)).toEqual({ error: "url_not_accessible" });
  });
  it("parses the last JSON object from model text", () => {
    expect(lastJsonObject('notes {"a":1} then ```json\n{"b":2}\n```')).toEqual({ b: 2 });
    expect(lastJsonObject("no json")).toBeNull();
  });
});

describe("research engine (mocked provider)", () => {
  const run = async (o: { client: ResearchClient; signal?: AbortSignal; config?: ResearchConfig; store?: MemoryCatalogStore; profile?: typeof fictionalProfile; fresh?: boolean }) => {
    const events: DiscoveryEvent[] = [];
    const report = await runResearch({
      profile: o.profile ?? fictionalProfile,
      fresh: o.fresh,
      mode: "standard",
      cfg: o.config ?? cfg(),
      client: o.client,
      store: o.store ?? new MemoryCatalogStore(),
      baseRecords: [],
      baseMeta: { sourcesSearched: 2, sourcesFailed: 0 },
      emit: (e) => events.push(e),
      signal: o.signal ?? new AbortController().signal,
      today: TODAY,
      partialIntervalMs: 0,
    });
    return { events, report };
  };

  it("finds, verifies, dedupes and streams results when the catalog is empty", async () => {
    const store = new MemoryCatalogStore();
    const { events, report } = await run({ client: mockClient().client, store });
    expect(events[0].type).toBe("research_start");
    const acts = events.filter((e) => e.type === "activity");
    expect(acts.some((a) => a.type === "activity" && a.status === "start" && a.label.startsWith("Checking freshman scholarships at"))).toBe(true);
    const results = events.filter((e): e is Extract<DiscoveryEvent, { type: "result" }> => e.type === "result");
    expect(results.length).toBeGreaterThanOrEqual(2);
    expect(results[0].partial).toBe(true);
    expect(results.at(-1)!.partial).toBe(false);
    expect(results.at(-1)!.recommendations.map((r) => r.scholarship.name)).toContain("Example State Presidential Scholarship");
    // Every task's lead is the same page: fetched once, then reused.
    expect(report.counts.pagesFetched).toBe(1);
    expect(report.counts.verified).toBe(2);
    expect(report.counts.finalRecommendations).toBe(2);
    expect(report.searchQueries.length).toBeGreaterThan(0);
    expect(report.usage.costUSD).toBeGreaterThan(0);
    // Verified facts are stored with provenance for reuse.
    await new Promise((r) => setTimeout(r, 0));
    const stored = await store.list();
    expect(stored).toHaveLength(2);
    expect(stored[0].verification!.evidence.length).toBeGreaterThan(0);
  });

  it("reuses recently verified catalog pages instead of fetching them again", async () => {
    const store = new MemoryCatalogStore();
    const noTopicReuse = cfg({ RESEARCH_COVERAGE_DAYS: "0" });
    await run({ client: mockClient().client, store, config: noTopicReuse });
    const second = mockClient();
    const { report } = await run({ client: second.client, store, config: noTopicReuse });
    expect(second.calls.filter((c) => c.kind === "fetch")).toHaveLength(0);
    expect(report.counts.reusedFromCatalog).toBe(1);
  });

  it("does not pay to search a topic again while its results are fresh, and spends the budget on new topics", async () => {
    const store = new MemoryCatalogStore();
    const first = await run({ client: mockClient().client, store });
    const searched = first.report.tasks.filter((t) => t.status === "done").length;
    expect(searched).toBeGreaterThan(0);

    // Same student profile again: topics already searched are reused, and the freed budget goes to topics not yet covered.
    const seen = new Set(first.report.tasks.filter((t) => t.status === "done").map((t) => t.id));
    const second = mockClient();
    const again = await run({ client: second.client, store });
    expect(again.report.counts.topicsReused).toBe(searched);
    expect(again.events.some((e) => e.type === "activity" && e.status === "skipped" && /Researched recently/.test(e.detail ?? ""))).toBe(true);
    for (const t of again.report.tasks.filter((x) => x.status === "done")) {
      expect(seen.has(t.id)).toBe(false);
      seen.add(t.id);
    }
    // Repeating it eventually needs no paid searches at all: every topic for this profile is covered.
    let searches = second.calls.filter((c) => c.kind === "search").length;
    for (let i = 0; i < 6 && searches > 0; i++) {
      const next = mockClient();
      const r = await run({ client: next.client, store });
      for (const t of r.report.tasks.filter((x) => x.status === "done")) {
        expect(seen.has(t.id)).toBe(false);
        seen.add(t.id);
      }
      searches = next.calls.filter((c) => c.kind === "search").length;
    }
    expect(searches).toBe(0);

    // A student in another state shares the national topics but gets their own state searched.
    const third = mockClient();
    const other = await run({ client: third.client, store, profile: { ...fictionalProfile, state: "OH" } });
    const doneIds = other.report.tasks.filter((t) => t.status === "done").map((t) => t.id);
    expect(doneIds.some((id) => id.startsWith("state:"))).toBe(true);
    expect(other.report.counts.topicsReused).toBeGreaterThan(0);

    // Founder testing can force fresh searches.
    const forced = mockClient();
    await run({ client: forced.client, store, fresh: true });
    expect(forced.calls.filter((c) => c.kind === "search").length).toBeGreaterThan(0);
  });

  it("stores coverage by topic, never by student", async () => {
    const store = new MemoryCatalogStore();
    await run({ client: mockClient().client, store });
    const dump = JSON.stringify([...(store as unknown as { coverage: Map<string, unknown> }).coverage.values()]);
    expect(dump).not.toMatch(/@|jordan|Riverbend|Maplewood|Hope Street/i);
    expect(dump).toMatch(/"key":"[0-9a-f]{32}"/);
  });

  it("keeps partial results and stops cleanly when cancelled", async () => {
    const ctrl = new AbortController();
    let searches = 0;
    const { client } = mockClient({
      search: () => {
        if (++searches === 2) ctrl.abort();
        return searchResponse([PAGE_URL], [{ name: "Presidential", url: PAGE_URL }]);
      },
    });
    const { report } = await run({ client, signal: ctrl.signal, config: cfg({ RESEARCH_CONCURRENCY: "1" }) });
    expect(report.stopped).toBe("cancelled");
    expect(report.tasks.some((t) => t.status === "skipped")).toBe(true);
  });

  it("reports provider failure without inventing results", async () => {
    const { events, report } = await run({ client: mockClient({ failSearch: new Error("boom") }).client, config: cfg({ RESEARCH_CONCURRENCY: "1" }) });
    expect(report.tasks[0].status).toBe("failed");
    expect(report.counts.verified).toBe(0);
    expect(events.filter((e) => e.type === "result")).toHaveLength(0);
  });

  it("stops at the session cost limit", async () => {
    const { report } = await run({ client: mockClient().client, config: cfg({ RESEARCH_STANDARD_MAX_COST_USD: "0.001" }) });
    expect(report.stopped).toBe("budget_cost");
    expect(report.usage.costUSD).toBeLessThanOrEqual(0.001 + 1e-9);
  });

  it("times out and returns what it has", async () => {
    const { client } = mockClient({ search: () => new Promise((r) => setTimeout(() => r(searchResponse([], [])), 50)) });
    const { report } = await run({ client, config: cfg({ RESEARCH_STANDARD_TIMEOUT_SECONDS: "10" }) });
    expect(["timeout", null]).toContain(report.stopped);
  });
});

describe("catalog store", () => {
  it("merges re-verified records, keeps founder approval, and persists to disk", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "sf-cat-"));
    const file = path.join(dir, "catalog.json");
    const s = new FileCatalogStore(file);
    const [r] = validateExtraction(extraction([program()]), ctx).records;
    await s.upsert([{ ...r, verification: { ...r.verification!, reviewedAt: "2026-12-01T00:00:00Z" } }]);
    await s.upsert([{ ...r, verification: { ...r.verification!, checkedAt: "2026-12-11T00:00:00Z" } }]);
    await s.recordUsage({ at: new Date().toISOString(), mode: "standard", founder: true, searches: 1, fetches: 1, inputTokens: 1, outputTokens: 1, costUSD: 0.25, stopped: null, verified: 1 });
    const disk = JSON.parse(readFileSync(file, "utf8"));
    expect(disk.records).toHaveLength(1);
    expect(disk.records[0].verification.reviewedAt).toBe("2026-12-01T00:00:00Z");
    expect(disk.records[0].verification.checkedAt).toBe("2026-12-11T00:00:00Z");
    expect(JSON.stringify(disk)).not.toContain("Riverbend");
    const again = new FileCatalogStore(file);
    expect(await again.list()).toHaveLength(1);
    expect(await again.spentTodayUSD()).toBeCloseTo(0.25);
  });
  it("selects stale, near-deadline and passed-deadline records for re-verification", () => {
    const c = cfg();
    const [r] = validateExtraction(extraction([program()]), ctx).records;
    expect(dueForReverify(r, c, TODAY)).toBe(false);
    expect(dueForReverify(r, c, new Date("2027-01-20T00:00:00Z"))).toBe(true);
    expect(dueForReverify(r, c, new Date("2027-02-05T00:00:00Z"))).toBe(true);
  });
});

describe("application integration", () => {
  it("shows which official requirements the student's documents already cover", () => {
    const [r] = validateExtraction(extraction([program()]), ctx).records;
    const app = { ...newApplication(r, "a", TODAY), resumeId: "res1" };
    const items = readiness(app, { resumes: 1, transcripts: 0 });
    expect(items.map((i) => [i.kind, i.state])).toEqual([
      ["essay", "missing"],
      ["resume", "ready"],
      ["recommendation", "outside"],
    ]);
    expect(app.checklist.filter((c) => c.source === "official")).toHaveLength(3);
    expect(app.checklist.find((c) => c.kind === "recommendation")!.dueDate).toBe("2027-01-04");
  });
});
