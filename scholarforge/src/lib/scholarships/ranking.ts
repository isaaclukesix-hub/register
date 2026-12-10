/**
 * Recommendation ranking. Relevance describes how well a program's stated focus
 * and rules fit the student's profile. It is NOT a probability of winning.
 */
import { CONCEPTS, isConcept, profileConcepts, type ConceptId } from "./concepts";
import { evaluateEligibility, type Eligibility } from "./eligibility";
import { daysUntil, deadlineState, isStale, type DeadlineState } from "./freshness";
import type { Requirement, Scholarship, StudentProfile } from "./schema";

export type Effort = "light" | "moderate" | "substantial";

export const REC_CATEGORIES = ["apply_first", "strongest", "university", "quick", "high_value", "local", "hidden"] as const;
export type RecCategory = (typeof REC_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<RecCategory, string> = {
  apply_first: "Apply first",
  strongest: "Strongest personal matches",
  university: "University-specific",
  quick: "Quick applications",
  high_value: "High-value",
  local: "Local and state",
  hidden: "You may not have known about",
};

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
  /** Short, factual reasons the program is worth a look (separate from eligibility). */
  worth: string[];
  categories: RecCategory[];
}
export interface Excluded {
  scholarship: Scholarship;
  reason: string;
}

/** Documents the student already has in ScholarForge, which make some requirements easier. */
export interface Materials {
  resume?: boolean;
  transcript?: boolean;
}
export interface RankOptions {
  materials?: Materials;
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
const W_FIT = 55;
const W_CERTAINTY = 20;
const W_PREFS = 5;
const W_PLACE = 10;
const W_PRACTICAL = 10;

const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(the|of|at)\b/g, "").trim();
const awardOf = (s: Scholarship) => s.award.maxUSD ?? s.award.minUSD ?? null;

export function scoreScholarship(
  s: Scholarship,
  p: StudentProfile,
  concepts = profileConcepts(p),
  today = new Date(),
  opts: RankOptions = {},
): Recommendation {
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

  // Place: a program tied to a college on the student's list, or to their state.
  const worth: string[] = [];
  const atMyCollege = s.eligibility.universities.length > 0 && p.colleges.some((c) => s.eligibility.universities.some((u) => norm(u) === norm(c.name)));
  const inMyState = Boolean(p.state && s.eligibility.states.includes(p.state));
  const place = atMyCollege ? 1 : inMyState ? 0.7 : s.scope === "national" ? 0.3 : 0;
  if (atMyCollege) worth.push("Offered by a college on your list");
  else if (inMyState) worth.push("Limited to students in your state");

  // Practical value: award size, time left, effort, and documents already prepared.
  const award = awardOf(s);
  const awardScore = award == null ? 0.3 : Math.min(1, Math.log10(Math.max(award, 100)) / 4.3);
  if (award != null && award >= 5000) worth.push(`Award up to $${award.toLocaleString("en-US")}${s.award.renewable ? ", renewable" : ""}`);
  const dl = deadlineState(s, today);
  const days = s.deadline.date ? daysUntil(s.deadline.date, today) : null;
  const timeScore = days == null ? 0.4 : days < 7 ? 0.3 : days <= 60 ? 1 : days <= 180 ? 0.7 : 0.5;
  const effortScore = effort === "light" ? 1 : effort === "moderate" ? 0.6 : 0.3;
  if (effort === "light" && s.requirements.length) worth.push("Short application");
  const needsResume = s.requirements.some((r) => r.kind === "resume");
  const needsTranscript = s.requirements.some((r) => r.kind === "transcript");
  const haveResume = needsResume && Boolean(opts.materials?.resume);
  const haveTranscript = needsTranscript && Boolean(opts.materials?.transcript);
  const asks = Number(needsResume) + Number(needsTranscript);
  const ready = Number(haveResume) + Number(haveTranscript);
  if (ready) worth.push(`You already have ${haveResume && haveTranscript ? "a résumé and a transcript" : haveResume ? "a résumé" : "a transcript"} in ScholarForge`);
  const practical = 0.4 * awardScore + 0.3 * timeScore + 0.3 * (asks ? (effortScore + ready / asks) / 2 : effortScore);

  const relevance = Math.round(W_FIT * fit + W_CERTAINTY * certainty + W_PREFS * Math.max(0, prefs) + W_PLACE * place + W_PRACTICAL * practical);
  const band = relevance >= 65 ? "strong" : relevance >= 40 ? "good" : "possible";
  const rec: Recommendation = { scholarship: s, eligibility, relevance, band, reasons, effort, deadline: dl, stale: isStale(s, today), worth, categories: [] };
  rec.categories = categorize(rec, { atMyCollege, inMyState, days, award, concepts, focus });
  return rec;
}

function categorize(
  r: Recommendation,
  x: { atMyCollege: boolean; inMyState: boolean; days: number | null; award: number | null; concepts: ReturnType<typeof profileConcepts>; focus: ConceptId[] },
): RecCategory[] {
  const out: RecCategory[] = [];
  const s = r.scholarship;
  if (x.days != null && x.days >= 0 && x.days <= 45 && r.relevance >= 40 && r.eligibility.status !== "ineligible") out.push("apply_first");
  if (r.band === "strong") out.push("strongest");
  if (x.atMyCollege || s.scope === "university") out.push("university");
  if (r.effort === "light") out.push("quick");
  if ((x.award ?? 0) >= 5000) out.push("high_value");
  if (x.inMyState || s.scope === "local" || s.scope === "state") out.push("local");
  // A match that comes only through related experience (no direct interest), or one a combination search found.
  const isRelated = (c: ConceptId) => Boolean(x.concepts.get(c)?.because.includes("(related:"));
  const direct = x.focus.some((c) => x.concepts.has(c) && !isRelated(c));
  const related = x.focus.some(isRelated);
  if ((related && !direct) || s.verification?.foundBy === "combination") out.push("hidden");
  return out;
}

/** Whether a record can be recommended, only browsed, or must be set aside, by how it was verified. Records without verification were checked by a person. */
export function verificationBucket(s: Scholarship): "recommend" | "browse" | "exclude" {
  const v = s.verification?.status;
  if (!v || v === "open_verified" || v === "upcoming_verified" || v === "needs_info") return "recommend";
  if (v === "deadline_unconfirmed") return "browse";
  return "exclude";
}

/**
 * Ranks records. Closed, unverifiable and ineligible programs are set aside
 * with the reason. Legitimate programs whose current deadline could not be
 * confirmed go to `browse`, never to recommendations.
 */
export function rankScholarships(
  records: Scholarship[],
  p: StudentProfile,
  today = new Date(),
  opts: RankOptions = {},
): { recommendations: Recommendation[]; browse: Recommendation[]; excluded: Excluded[] } {
  const concepts = profileConcepts(p);
  const recommendations: Recommendation[] = [];
  const browse: Recommendation[] = [];
  const excluded: Excluded[] = [];
  for (const s of records) {
    const r = scoreScholarship(s, p, concepts, today, opts);
    const bucket = verificationBucket(s);
    if (r.deadline === "closed" || s.verification?.status === "closed") excluded.push({ scholarship: s, reason: "The stated deadline has passed." });
    else if (bucket === "exclude") excluded.push({ scholarship: s, reason: "Could not be verified on an official page." });
    else if (r.eligibility.status === "ineligible") excluded.push({ scholarship: s, reason: r.eligibility.results.find((x) => x.outcome === "unmet")!.explanation });
    else if (bucket === "browse") browse.push(r);
    else recommendations.push(r);
  }
  const order = (a: Recommendation, b: Recommendation) =>
    b.relevance - a.relevance || (a.scholarship.deadline.date ?? "9999").localeCompare(b.scholarship.deadline.date ?? "9999");
  recommendations.sort(order);
  browse.sort(order);
  return { recommendations, browse, excluded };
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
