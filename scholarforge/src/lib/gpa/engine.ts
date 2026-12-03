/**
 * ScholarForge GPA engine.
 *
 * Design rules:
 *  - Pure functions only. No rounding happens until values are formatted for display.
 *  - GPA = Σ(quality points × credits attempted) / Σ(credits attempted) over included courses.
 *  - Every excluded course carries an explicit reason so the UI can explain the result.
 *  - Schools differ: the scale, level weights, weight cap, and incomplete / pass-fail /
 *    in-progress treatment all come from the GradingPolicy.
 */
import type {
  AcademicTerm,
  Course,
  CourseLevel,
  GradeScaleEntry,
  GradingPolicy,
  GraduationRequirement,
  Subject,
} from "@/types";

export type ExclusionReason =
  | "in_progress"
  | "withdrawn"
  | "pass_fail"
  | "incomplete"
  | "unrecognized_grade"
  | "no_credits";

export const EXCLUSION_LABELS: Record<ExclusionReason, string> = {
  in_progress: "In progress — not yet graded",
  withdrawn: "Withdrawn",
  pass_fail: "Pass/fail — excluded from GPA",
  incomplete: "Incomplete — excluded by policy",
  unrecognized_grade: "Grade not found on the active scale",
  no_credits: "Zero credits attempted",
};

export interface ResolvedGrade {
  letter: string;
  points: number;
}

/** Normalises a grade token such as " a- " to "A-". */
function normaliseLetter(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "").replace("–", "-").replace("−", "-");
}

/**
 * Converts a grade string (letter or numeric percentage) into quality points using the scale.
 * Returns null when the grade cannot be resolved; it never guesses.
 */
export function resolveGrade(grade: string, scale: GradeScaleEntry[]): ResolvedGrade | null {
  if (!grade || !grade.trim()) return null;
  const token = normaliseLetter(grade);

  const byLetter = scale.find((e) => normaliseLetter(e.letter) === token);
  if (byLetter) return { letter: byLetter.letter, points: byLetter.points };

  const numeric = Number(token.replace("%", ""));
  if (token !== "" && Number.isFinite(numeric) && numeric >= 0 && numeric <= 110) {
    const sorted = [...scale].sort((a, b) => b.minPercent - a.minPercent);
    const match = sorted.find((e) => numeric >= e.minPercent);
    if (match) return { letter: match.letter, points: match.points };
  }
  return null;
}

const PASS_TOKENS = new Set(["P", "PASS", "S", "CR"]);
const FAIL_TOKENS = new Set(["NP", "FAIL", "U", "NC"]);
const INCOMPLETE_TOKENS = new Set(["I", "INC", "INCOMPLETE"]);
const WITHDRAWN_TOKENS = new Set(["W", "WD", "WITHDRAWN"]);
const IN_PROGRESS_TOKENS = new Set(["IP", "INPROGRESS"]);

/** Derives the effective status, honouring grade tokens like "P", "W" or "IP". */
export function effectiveStatus(course: Pick<Course, "status" | "grade">): Course["status"] {
  const token = normaliseLetter(course.grade ?? "");
  if (PASS_TOKENS.has(token)) return "pass";
  if (FAIL_TOKENS.has(token)) return "fail";
  if (INCOMPLETE_TOKENS.has(token)) return "incomplete";
  if (WITHDRAWN_TOKENS.has(token)) return "withdrawn";
  if (IN_PROGRESS_TOKENS.has(token)) return "in_progress";
  return course.status;
}

export function levelWeight(level: CourseLevel, policy: GradingPolicy): number {
  return policy.weights[level] ?? 0;
}

export interface CourseEvaluation {
  course: Course;
  included: boolean;
  reason?: ExclusionReason;
  unweightedPoints: number;
  weightedPoints: number;
  gpaCredits: number;
  creditsEarned: number;
  letter?: string;
}

/** Evaluates a single course under a policy. */
export function evaluateCourse(course: Course, policy: GradingPolicy): CourseEvaluation {
  const status = effectiveStatus(course);
  const attempted = Math.max(0, Number(course.creditsAttempted) || 0);
  const earnedRaw = Math.max(0, Number(course.creditsEarned) || 0);
  const base: CourseEvaluation = {
    course,
    included: false,
    unweightedPoints: 0,
    weightedPoints: 0,
    gpaCredits: 0,
    creditsEarned: 0,
  };

  // Credits are only earned for completed or passed work.
  const earnedForStatus = status === "completed" || status === "pass" ? earnedRaw : 0;

  if (status === "withdrawn") return { ...base, reason: "withdrawn" };

  if (status === "pass" || status === "fail") {
    if (status === "fail" && policy.passFailHandling === "fail_counts_as_zero" && attempted > 0) {
      return { ...base, included: true, gpaCredits: attempted, letter: "F" };
    }
    return { ...base, reason: "pass_fail", creditsEarned: earnedForStatus, letter: status === "pass" ? "P" : "F" };
  }

  if (status === "incomplete") {
    if (policy.incompleteHandling === "count_as_zero" && attempted > 0) {
      return { ...base, included: true, gpaCredits: attempted, letter: "I" };
    }
    return { ...base, reason: "incomplete", letter: "I" };
  }

  const resolved = resolveGrade(course.grade, policy.scale);

  if (status === "in_progress") {
    if (!policy.includeInProgress || !resolved) return { ...base, reason: "in_progress" };
  } else if (!resolved) {
    return { ...base, reason: "unrecognized_grade", creditsEarned: 0 };
  }

  if (attempted <= 0) {
    return { ...base, reason: "no_credits", creditsEarned: earnedForStatus, letter: resolved?.letter };
  }

  const points = resolved!.points;
  const bonus = points > 0 || policy.weightFailingGrades ? levelWeight(course.level, policy) : 0;
  let weighted = points + bonus;
  if (policy.weightedCap !== null && policy.weightedCap !== undefined) {
    weighted = Math.min(weighted, policy.weightedCap);
  }

  return {
    ...base,
    included: true,
    unweightedPoints: points,
    weightedPoints: weighted,
    gpaCredits: attempted,
    creditsEarned: earnedForStatus,
    letter: resolved!.letter,
  };
}

export interface GpaResult {
  unweighted: number | null;
  weighted: number | null;
  gpaCredits: number;
  creditsEarned: number;
  creditsAttempted: number;
  includedCount: number;
  courseCount: number;
  excluded: { course: Course; reason: ExclusionReason }[];
}

/** Computes GPA across any set of courses. Returns null GPAs when nothing is gradable. */
export function computeGpa(courses: Course[], policy: GradingPolicy): GpaResult {
  let qualityU = 0;
  let qualityW = 0;
  let gpaCredits = 0;
  let creditsEarned = 0;
  let creditsAttempted = 0;
  let includedCount = 0;
  const excluded: GpaResult["excluded"] = [];

  for (const course of courses) {
    const ev = evaluateCourse(course, policy);
    creditsEarned += ev.creditsEarned;
    const status = effectiveStatus(course);
    if (status !== "withdrawn") creditsAttempted += Math.max(0, Number(course.creditsAttempted) || 0);
    if (ev.included) {
      qualityU += ev.unweightedPoints * ev.gpaCredits;
      qualityW += ev.weightedPoints * ev.gpaCredits;
      gpaCredits += ev.gpaCredits;
      includedCount += 1;
    } else if (ev.reason) {
      excluded.push({ course, reason: ev.reason });
    }
  }

  return {
    unweighted: gpaCredits > 0 ? qualityU / gpaCredits : null,
    weighted: gpaCredits > 0 ? qualityW / gpaCredits : null,
    gpaCredits,
    creditsEarned,
    creditsAttempted,
    includedCount,
    courseCount: courses.length,
    excluded,
  };
}

export interface TermGpa extends GpaResult {
  term: AcademicTerm;
  /** Cumulative GPA through the end of this term, in the order given. */
  cumulative: GpaResult;
}

/** Annual / per-term GPA with a running cumulative value. */
export function computeTermGpas(terms: AcademicTerm[], courses: Course[], policy: GradingPolicy): TermGpa[] {
  const seen: Course[] = [];
  return terms.map((term) => {
    const termCourses = courses.filter((c) => c.termId === term.id);
    seen.push(...termCourses);
    return { term, ...computeGpa(termCourses, policy), cumulative: computeGpa([...seen], policy) };
  });
}

export interface SemesterGpa extends GpaResult {
  term: AcademicTerm;
  semester: Course["semester"];
}

/** Semester-level GPA. Full-year courses are counted in every semester of their year. */
export function computeSemesterGpas(terms: AcademicTerm[], courses: Course[], policy: GradingPolicy): SemesterGpa[] {
  const out: SemesterGpa[] = [];
  for (const term of terms) {
    const termCourses = courses.filter((c) => c.termId === term.id);
    const semesters = Array.from(new Set(termCourses.map((c) => c.semester))).filter((s) => s !== "full_year");
    if (semesters.length === 0) continue;
    for (const semester of semesters) {
      const set = termCourses.filter((c) => c.semester === semester || c.semester === "full_year");
      out.push({ term, semester, ...computeGpa(set, policy) });
    }
  }
  return out;
}

export interface SubjectGpa extends GpaResult {
  subject: Subject;
}

export function computeSubjectGpas(courses: Course[], policy: GradingPolicy): SubjectGpa[] {
  const subjects = Array.from(new Set(courses.map((c) => c.subject || "Elective")));
  return subjects
    .map((subject) => ({ subject, ...computeGpa(courses.filter((c) => (c.subject || "Elective") === subject), policy) }))
    .sort((a, b) => b.creditsEarned - a.creditsEarned || String(a.subject).localeCompare(String(b.subject)));
}

export interface RequirementProgress {
  requirement: GraduationRequirement;
  earned: number;
  remaining: number;
  complete: boolean;
}

export interface GraduationProgress {
  items: RequirementProgress[];
  requiredTotal: number;
  /** Earned credits counted toward requirements, capped per subject. */
  appliedTotal: number;
  percent: number;
}

export function computeGraduationProgress(
  courses: Course[],
  requirements: GraduationRequirement[],
  policy: GradingPolicy,
): GraduationProgress {
  const earnedBySubject = new Map<string, number>();
  for (const c of courses) {
    const ev = evaluateCourse(c, policy);
    const key = String(c.subject || "Elective").toLowerCase();
    earnedBySubject.set(key, (earnedBySubject.get(key) ?? 0) + ev.creditsEarned);
  }
  const items = requirements.map((requirement) => {
    const earned = earnedBySubject.get(String(requirement.subject).toLowerCase()) ?? 0;
    return {
      requirement,
      earned,
      remaining: Math.max(0, requirement.required - earned),
      complete: earned >= requirement.required,
    };
  });
  const requiredTotal = requirements.reduce((s, r) => s + Math.max(0, r.required), 0);
  const appliedTotal = items.reduce((s, i) => s + Math.min(i.earned, i.requirement.required), 0);
  return { items, requiredTotal, appliedTotal, percent: requiredTotal > 0 ? appliedTotal / requiredTotal : 0 };
}

/** Rounds half-up for display only. Returns an em dash when GPA is unavailable. */
export function formatGpa(value: number | null | undefined, precision: number = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const factor = 10 ** precision;
  return (Math.round((value + Number.EPSILON) * factor) / factor).toFixed(precision);
}

export function formatCredits(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? value.toFixed(1) : String(Math.round(value * 100) / 100);
}

/** Plain-language statements about the active policy, shown beside every GPA figure. */
export function describePolicy(policy: GradingPolicy): string[] {
  const weighted = (Object.entries(policy.weights) as [CourseLevel, number][])
    .filter(([, w]) => w > 0)
    .map(([level, w]) => `${LEVEL_NAMES[level]} +${w}`);
  const lines = [
    `Scale: ${policy.scaleName}. Unweighted GPA uses the scale's quality points only.`,
    weighted.length
      ? `Weighted GPA adds ${weighted.join(", ")}${policy.weightFailingGrades ? "" : " to passing grades"}.`
      : "No course weighting is applied, so weighted and unweighted GPA are equal.",
  ];
  if (policy.weightedCap !== null) lines.push(`Weighted course points are capped at ${policy.weightedCap.toFixed(1)}.`);
  lines.push(
    "GPA is credit-weighted: each course counts in proportion to its credits attempted.",
    policy.incompleteHandling === "exclude"
      ? "Incomplete courses are excluded from GPA and earn no credit."
      : "Incomplete courses count as 0.0 quality points and earn no credit.",
    policy.passFailHandling === "exclude"
      ? "Pass/fail courses earn credit when passed but never affect GPA."
      : "Passed pass/fail courses earn credit without affecting GPA; failed ones count as 0.0.",
    policy.includeInProgress
      ? "In-progress courses with a current grade are included in GPA but earn no credit yet."
      : "In-progress courses are excluded from GPA and credit totals until completed.",
    "Withdrawn courses are excluded entirely.",
  );
  return lines;
}

export const LEVEL_NAMES: Record<CourseLevel, string> = {
  standard: "Standard",
  college_prep: "College Prep",
  honors: "Honors",
  ap: "AP",
  ib: "IB",
  dual_enrollment: "Dual Enrollment",
};

/** Grade options for dropdowns: scale letters plus common status tokens. */
export function gradeOptions(scale: GradeScaleEntry[]): string[] {
  return [...scale.map((e) => e.letter), "P", "I", "W", "IP"];
}
