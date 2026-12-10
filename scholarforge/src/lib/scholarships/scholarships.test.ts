import { describe, expect, it } from "vitest";
import catalog from "@/data/scholarships/verified.json";
import { emptyProfile, scholarshipSchema, type Scholarship, type StudentProfile } from "./schema";
import { evaluateEligibility, inferGradeLevel } from "./eligibility";
import { rankScholarships, scoreScholarship, sortRecommendations, estimateEffort } from "./ranking";
import { dedupe } from "./dedupe";
import { deadlineState, isStale } from "./freshness";
import { runDiscovery, type DiscoveryEvent, type ScholarshipProvider } from "./providers";
import { buildChecklist, canTransition, newApplication, nextTasks, progress, transition } from "./checklist";
import { can, resolvePlan } from "./entitlements";
import { profileConcepts } from "./concepts";

// Fictional test fixtures. They exist only in tests and never ship as data.
const TODAY = new Date("2026-12-10T12:00:00Z");
function fx(over: Partial<Scholarship> & { id: string }): Scholarship {
  return scholarshipSchema.parse({
    name: `Test Award ${over.id}`,
    provider: "Example Foundation",
    url: `https://example.org/${over.id}`,
    sources: [{ url: `https://example.org/${over.id}`, checkedAt: "2026-12-01" }],
    verifiedBy: "curator",
    providerId: "test",
    scope: "national",
    award: { text: "$1,000", minUSD: 1000, maxUSD: 1000, renewable: false },
    deadline: { text: "March 1, 2027", date: "2027-03-01", rolling: false },
    eligibility: {},
    requirements: [],
    focus: [],
    ...over,
  });
}
const senior = (over: Partial<StudentProfile> = {}): StudentProfile => ({ ...emptyProfile(), graduationYear: 2027, ...over });

describe("catalog", () => {
  it("every shipped record is valid and unique", () => {
    const parsed = (catalog as unknown[]).map((r) => scholarshipSchema.parse(r));
    expect(new Set(parsed.map((r) => r.id)).size).toBe(parsed.length);
  });
});

describe("eligibility", () => {
  it("infers grade from graduation year with an August rollover", () => {
    expect(inferGradeLevel(senior(), TODAY)).toBe("grade_12");
    expect(inferGradeLevel(senior({ graduationYear: 2028 }), TODAY)).toBe("grade_11");
    expect(inferGradeLevel(senior({ graduationYear: 2027 }), new Date("2026-06-01"))).toBe("grade_11");
  });
  it("marks unmet, unknown and met rules", () => {
    const s = fx({ id: "a", eligibility: { gradeLevels: ["grade_12"], states: ["TX"], citizenship: ["us_citizen"], minGpa: { value: 3.0, scale: 4 }, financialNeed: "required", universities: [], other: [] } });
    expect(evaluateEligibility(s, senior({ state: "CA" }), TODAY).status).toBe("ineligible");
    const unknown = evaluateEligibility(s, senior({ state: "TX" }), TODAY);
    expect(unknown.status).toBe("needs_confirmation");
    expect(unknown.results.filter((r) => r.outcome === "unknown").map((r) => r.rule).sort()).toEqual(["citizenship", "gpa", "need"]);
    const ok = evaluateEligibility(s, senior({ state: "TX", citizenship: "us_citizen", gpa: { value: 3.5, scale: 4 }, financialNeed: "yes" }), TODAY);
    expect(ok.status).toBe("eligible");
  });
  it("does not treat a weighted GPA as meeting a minimum", () => {
    const s = fx({ id: "g", eligibility: { minGpa: { value: 3.5, scale: 4 } } as Scholarship["eligibility"] });
    expect(evaluateEligibility(s, senior({ gpa: { value: 3.9, scale: 4, weighted: true } }), TODAY).results[0].outcome).toBe("unknown");
    expect(evaluateEligibility(s, senior({ gpa: { value: 4.4, scale: 5 } }), TODAY).results[0].outcome).toBe("met");
  });
  it("matches university-specific awards against the college list", () => {
    const s = fx({ id: "u", scope: "university", eligibility: { universities: ["University of Example"] } as Scholarship["eligibility"] });
    expect(evaluateEligibility(s, senior({ colleges: [{ name: "the University of Example" }] }), TODAY).status).toBe("eligible");
    expect(evaluateEligibility(s, senior({ colleges: [{ name: "Other College" }] }), TODAY).status).toBe("ineligible");
    expect(evaluateEligibility(s, senior(), TODAY).status).toBe("needs_confirmation");
  });
  it("always asks the student to confirm free-text conditions", () => {
    const s = fx({ id: "o", eligibility: { other: ["Must be a member of a 4-H club"] } as Scholarship["eligibility"] });
    const r = evaluateEligibility(s, senior(), TODAY);
    expect(r.status).toBe("needs_confirmation");
    expect(r.toConfirm).toEqual(["Must be a member of a 4-H club"]);
  });
});

describe("concepts and ranking", () => {
  const finance = senior({ activities: [{ id: "1", category: "entrepreneurship", name: "Investment club", founded: true, years: 2 }] });
  it("connects a finance club to related areas beyond keywords", () => {
    const c = profileConcepts(finance);
    for (const k of ["entrepreneurship", "business", "economics", "financial_literacy", "leadership"]) expect(c.has(k as never)).toBe(true);
  });
  it("ranks a related program above an unrelated one, with reasons", () => {
    const biz = fx({ id: "biz", focus: ["business", "economics"] });
    const art = fx({ id: "art", focus: ["arts", "music"] });
    const { recommendations } = rankScholarships([art, biz], finance, TODAY);
    expect(recommendations[0].scholarship.id).toBe("biz");
    expect(recommendations[0].reasons.join(" ")).toMatch(/Investment club/);
    expect(recommendations[0].relevance).toBeGreaterThan(recommendations[1].relevance);
  });
  it("sets aside closed and ineligible programs with a reason", () => {
    const closed = fx({ id: "c", deadline: { text: "Jan 1, 2026", date: "2026-01-01", rolling: false } });
    const junior = fx({ id: "j", eligibility: { gradeLevels: ["grade_11"] } as Scholarship["eligibility"] });
    const r = rankScholarships([closed, junior, fx({ id: "ok" })], senior(), TODAY);
    expect(r.recommendations.map((x) => x.scholarship.id)).toEqual(["ok"]);
    expect(r.excluded.map((x) => x.reason)).toEqual(["The stated deadline has passed.", "Open to 11th grade only."]);
  });
  it("applies preferences and sorts", () => {
    const essay = fx({ id: "e", requirements: [{ kind: "essay", label: "Essay" }, { kind: "recommendation", label: "Letter" }], award: { text: "$5,000", minUSD: 5000, maxUSD: 5000, renewable: false } });
    const none = fx({ id: "n" });
    const p = senior({ preferences: { essays: "fewer" } });
    expect(scoreScholarship(essay, p, undefined, TODAY).relevance).toBeLessThan(scoreScholarship(none, p, undefined, TODAY).relevance);
    const list = rankScholarships([none, essay], senior(), TODAY).recommendations;
    expect(sortRecommendations(list, "amount")[0].scholarship.id).toBe("e");
    expect(sortRecommendations(list, "effort")[0].scholarship.id).toBe("n");
  });
  it("estimates effort from official requirements", () => {
    expect(estimateEffort([])).toBe("light");
    expect(estimateEffort([{ kind: "essay", label: "" }, { kind: "recommendation", label: "" }, { kind: "transcript", label: "" }])).toBe("moderate");
    expect(estimateEffort([{ kind: "project", label: "" }, { kind: "essay", label: "" }, { kind: "interview", label: "" }])).toBe("substantial");
  });
});

describe("dedupe and freshness", () => {
  it("merges the same program from two providers, keeping the newer record", () => {
    // Same official page and program name (one page can list several different programs).
    const a = fx({ id: "x1", name: "Test Award", url: "https://www.example.org/award/", sources: [{ url: "https://www.example.org/award/", checkedAt: "2026-10-01" }] });
    const b = fx({ id: "x2", name: "Test Award", url: "https://example.org/award", sources: [{ url: "https://example.org/award/faq", checkedAt: "2026-12-01" }] });
    const out = dedupe([a, b]);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("x2");
    expect(out[0].sources).toHaveLength(2);
  });
  it("classifies deadlines and stale sources", () => {
    expect(deadlineState(fx({ id: "s", deadline: { text: null, date: "2026-12-20", rolling: false } }), TODAY)).toBe("closing_soon");
    expect(deadlineState(fx({ id: "s", deadline: { text: null, date: null, rolling: false } }), TODAY)).toBe("unknown");
    expect(deadlineState(fx({ id: "s", deadline: { text: "Rolling", date: null, rolling: true } }), TODAY)).toBe("rolling");
    expect(isStale(fx({ id: "s", sources: [{ url: "https://example.org", checkedAt: "2026-01-01" }] }), TODAY)).toBe(true);
    expect(isStale(fx({ id: "s" }), TODAY)).toBe(false);
  });
});

describe("discovery pipeline", () => {
  const ok: ScholarshipProvider = { id: "ok", label: "OK", search: async () => [fx({ id: "p1" }), { bogus: true }] };
  const broken: ScholarshipProvider = { id: "broken", label: "Broken", search: async () => { throw new Error("down"); } };
  it("reports real stages in order, survives a failing provider and drops invalid records", async () => {
    const events: DiscoveryEvent[] = [];
    const r = await runDiscovery(senior(), [ok, broken], (e) => events.push(e), undefined, TODAY);
    expect(r.recommendations).toHaveLength(1);
    const stages = events.filter((e) => e.type === "stage" && e.status === "start").map((e) => (e as { stage: string }).stage);
    expect(stages).toEqual(["profile", "sources", "verify", "eligibility", "rank"]);
    expect(events.find((e) => e.type === "source" && e.provider === "ok")).toMatchObject({ count: 1, invalid: 1 });
    expect(events.find((e) => e.type === "source" && e.provider === "broken")).toMatchObject({ status: "failed" });
    expect(events.at(-1)).toMatchObject({ type: "result", sourcesFailed: 1 });
  });
  it("returns an empty result honestly when there are no records", async () => {
    const events: DiscoveryEvent[] = [];
    const r = await runDiscovery(senior(), [{ id: "e", label: "Empty", search: async () => [] }], (e) => events.push(e), undefined, TODAY);
    expect(r.recommendations).toEqual([]);
    expect(events.at(-1)).toMatchObject({ type: "result", totalRecords: 0 });
  });
  it("can be cancelled", async () => {
    const ctrl = new AbortController();
    const slow: ScholarshipProvider = { id: "slow", label: "Slow", search: () => new Promise((res) => setTimeout(() => res([]), 5000)) };
    const p = runDiscovery(senior(), [slow], () => {}, ctrl.signal, TODAY);
    ctrl.abort();
    await expect(p).rejects.toThrow(/cancel/i);
  });
});

describe("applications", () => {
  const s = fx({ id: "app", requirements: [{ kind: "essay", label: "Essay", detail: "500 words on service" }, { kind: "recommendation", label: "One recommendation" }, { kind: "transcript", label: "Transcript" }] });
  it("separates official requirements from suggestions and schedules them before the deadline", () => {
    const list = buildChecklist(s, TODAY);
    expect(list.filter((i) => i.source === "official").map((i) => i.kind)).toEqual(["essay", "recommendation", "transcript"]);
    expect(list.find((i) => i.kind === "recommendation")!.dueDate).toBe("2027-02-01");
    expect(list.some((i) => i.source === "suggested" && /recommenders/.test(i.label))).toBe(true);
  });
  it("enforces status transitions and tracks progress", () => {
    let a = newApplication(s, "a1", TODAY);
    expect(a.essays).toHaveLength(1);
    expect(canTransition("planning", "awarded")).toBe(false);
    expect(() => transition(a, "awarded")).toThrow();
    a = transition(a, "in_progress");
    a = { ...a, checklist: a.checklist.map((c, i) => (i === 0 ? { ...c, done: true } : c)) };
    expect(progress(a)).toEqual({ done: 1, total: 3 });
    expect(nextTasks([a])[0].item.label).toMatch(/recommenders/);
    expect(nextTasks([a])[1].item.kind).toBe("recommendation");
  });
});

describe("entitlements", () => {
  it("keeps discovery free and grants premium during early access", () => {
    expect(resolvePlan({ founder: false, paidPremium: false, premiumEnforced: true })).toBe("free");
    expect(resolvePlan({ founder: false, paidPremium: false, premiumEnforced: false })).toBe("premium");
    expect(resolvePlan({ founder: true, paidPremium: false, premiumEnforced: true })).toBe("founder");
    expect(can("free", "discovery")).toBe(true);
    expect(can("free", "application_workspace")).toBe(false);
    expect(can("premium", "curation")).toBe(false);
  });
});

import { applyHandoff } from "./handoff";
import { emptyDiscovery } from "./schema";
describe("profile persistence handoff", () => {
  it("moves the profile, saved records and feedback into the workspace without duplicates", () => {
    const rec = fx({ id: "h1" });
    const h = { profile: senior({ majors: ["Economics"] }), saved: ["h1"], records: [rec, fx({ id: "h2" })] };
    let d = applyHandoff(emptyDiscovery(), h, { h1: ["useful"] }, "2026-12-10T00:00:00Z");
    d = applyHandoff(d, h, { h1: ["useful"] }, "2026-12-10T00:00:00Z");
    expect(d.profile.majors).toEqual(["Economics"]);
    expect(d.saved.map((s) => s.id)).toEqual(["h1"]);
    expect(d.feedback).toHaveLength(1);
  });
});
