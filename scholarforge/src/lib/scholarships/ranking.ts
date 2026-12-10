/**
 * Recommendation ranking. Relevance describes how well a program's stated focus
 * and rules fit the student's profile. It is NOT a probability of winning.
 */
import { CONCEPTS, isConcept, profileConcepts, type ConceptId } from "./concepts";
import { evaluateEligibility, type Eligibility } from "./eligibility";
import { deadlineState, isStale, type DeadlineState } from "./freshness";
import type { Requirement, Scholarship, StudentProfile } from "./schema";

export type Effort = "light" | "moderate" | "substantial";
export interface Recommendation {
  scholarship: Scholarship;
  eligibility: Eligibility;
  /** 0–100. Higher means a closer fit to the profile; shown as a band, not a percentage. */
  relevance: number;
  band: "strong" | "good" | "possible";
  reasons: string[];
  effort: Effort;
  deadline: DeadlineState;
  stale: boolean;
}
export interface Excluded {
  scholarship: Scholarship;
  reason: string;
}

const EFFORT_POINTS: Record<Requirement["kind"], number> = {
  essay: 2, recommendation: 1.5, project: 3, portfolio: 3, video: 2.5, interview: 1.5, nomination: 2,
  transcript: 0.5, financial_aid_form: 1, test_scores: 0.5, resume: 0.5, other: 0.5,
};
export function estimateEffort(reqs: Requirement[]): Effort {
  const pts = reqs.reduce((n, r) => n + EFFORT_POINTS[r.kind], 0);
  return pts < 3 ? "light" : pts < 6 ? "moderate" : "substantial";
}

// Weights for the parts of the relevance score; they sum to 100.
const W_FIT = 70;
const W_CERTAINTY = 20;
const W_PREFS = 10;

export function scoreScholarship(s: Scholarship, p: StudentProfile, concepts = profileConcepts(p), today = new Date()): Recommendation {
  const eligibility = evaluateEligibility(s, p, today);
  const focus = s.focus.filter(isConcept) as ConceptId[];
  const reasons: string[] = [];

  // Fit: average strength of the student's evidence across the program's focus areas,
  // with diminishing credit after the best two matches.
  let fit = 0;
  if (focus.length) {
    const hits = focus
      .map((c) => ({ c, e: concepts.get(c) }))
      .filter((x): x is { c: ConceptId; e: NonNullable<typeof x.e> } => Boolean(x.e))
      .sort((a, b) => b.e.weight - a.e.weight);
    const score = hits.reduce((n, h, i) => n + h.e.weight * (i < 2 ? 1 : 0.5), 0);
    fit = Math.min(1, score / Math.min(2, focus.length));
    for (const h of hits.slice(0, 3)) reasons.push(`${CONCEPTS[h.c]}: ${h.e.because}`);
  }
  const elig = eligibility.results.filter((r) => r.outcome === "met");
  for (const r of elig.slice(0, 2)) reasons.push(r.explanation);
  if (!focus.length && !elig.length) reasons.push("Broad eligibility; no specific focus area is stated.");

  const certainty = eligibility.status === "eligible" ? 1 : eligibility.status === "needs_confirmation" ? 0.5 : 0;

  let prefs = 1;
  const effort = estimateEffort(s.requirements);
  if (p.preferences.essays === "fewer" && s.requirements.some((r) => r.kind === "essay")) prefs -= 0.5;
  if (p.preferences.minAwardUSD && (s.award.maxUSD ?? s.award.minUSD ?? 0) < p.preferences.minAwardUSD) prefs -= 0.5;
  if (p.preferences.renewableOnly && s.award.renewable === false) prefs -= 0.5;

  const relevance = Math.round(W_FIT * fit + W_CERTAINTY * certainty + W_PREFS * Math.max(0, prefs));
  const band = relevance >= 65 ? "strong" : relevance >= 40 ? "good" : "possible";
  return { scholarship: s, eligibility, relevance, band, reasons, effort, deadline: deadlineState(s, today), stale: isStale(s, today) };
}

/** Ranks records, setting aside closed and ineligible ones with the reason. */
export function rankScholarships(records: Scholarship[], p: StudentProfile, today = new Date()): { recommendations: Recommendation[]; excluded: Excluded[] } {
  const concepts = profileConcepts(p);
  const recommendations: Recommendation[] = [];
  const excluded: Excluded[] = [];
  for (const s of records) {
    const r = scoreScholarship(s, p, concepts, today);
    if (r.deadline === "closed") excluded.push({ scholarship: s, reason: "The stated deadline has passed." });
    else if (r.eligibility.status === "ineligible") excluded.push({ scholarship: s, reason: r.eligibility.results.find((x) => x.outcome === "unmet")!.explanation });
    else recommendations.push(r);
  }
  recommendations.sort((a, b) => b.relevance - a.relevance || (a.scholarship.deadline.date ?? "9999").localeCompare(b.scholarship.deadline.date ?? "9999"));
  return { recommendations, excluded };
}

export type SortKey = "relevance" | "deadline" | "amount" | "effort";
const EFFORT_ORDER: Record<Effort, number> = { light: 0, moderate: 1, substantial: 2 };
export function sortRecommendations(list: Recommendation[], key: SortKey): Recommendation[] {
  const by: Record<SortKey, (a: Recommendation, b: Recommendation) => number> = {
    relevance: (a, b) => b.relevance - a.relevance,
    deadline: (a, b) => (a.scholarship.deadline.date ?? "9999").localeCompare(b.scholarship.deadline.date ?? "9999"),
    amount: (a, b) => (b.scholarship.award.maxUSD ?? b.scholarship.award.minUSD ?? -1) - (a.scholarship.award.maxUSD ?? a.scholarship.award.minUSD ?? -1),
    effort: (a, b) => EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort],
  };
  return [...list].sort((a, b) => by[key](a, b) || b.relevance - a.relevance);
}
