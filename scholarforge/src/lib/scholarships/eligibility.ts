/**
 * Deterministic eligibility checks. Each rule reports met / unmet / unknown with a
 * plain explanation. "Unknown" is never treated as a pass: the student is asked
 * to confirm it against the official page.
 */
import type { Scholarship, StudentProfile } from "./schema";

export type RuleResult = { rule: string; outcome: "met" | "unmet" | "unknown"; explanation: string };
export type EligibilityStatus = "eligible" | "needs_confirmation" | "ineligible";
export interface Eligibility {
  status: EligibilityStatus;
  results: RuleResult[];
  /** Conditions only the student can confirm (from the source's own wording). */
  toConfirm: string[];
}

const GRADE_LABEL: Record<string, string> = {
  grade_9: "9th grade", grade_10: "10th grade", grade_11: "11th grade", grade_12: "12th grade (seniors)", gap_year: "gap year", college: "current college students",
};
const CITIZEN_LABEL: Record<string, string> = { us_citizen: "U.S. citizens", permanent_resident: "permanent residents", daca: "DACA recipients", international: "international students" };

/** Grade level from an explicit answer, else inferred from graduation year and today's date. */
export function inferGradeLevel(p: StudentProfile, today = new Date()): StudentProfile["gradeLevel"] {
  if (p.gradeLevel) return p.gradeLevel;
  if (!p.graduationYear) return undefined;
  // School years roll over in August.
  const seniorYearEnds = today.getMonth() >= 7 ? today.getFullYear() + 1 : today.getFullYear();
  const diff = p.graduationYear - seniorYearEnds;
  if (diff < 0) return undefined;
  return (["grade_12", "grade_11", "grade_10", "grade_9"] as const)[diff];
}

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(the|of|at)\b/g, "").trim();

export function evaluateEligibility(s: Scholarship, p: StudentProfile, today = new Date()): Eligibility {
  const e = s.eligibility;
  const results: RuleResult[] = [];

  if (e.gradeLevels.length) {
    const g = inferGradeLevel(p, today);
    const allowed = e.gradeLevels.map((x) => GRADE_LABEL[x]).join(", ");
    results.push(
      !g
        ? { rule: "grade", outcome: "unknown", explanation: `Open to ${allowed}. Add your graduation year to check.` }
        : e.gradeLevels.includes(g)
          ? { rule: "grade", outcome: "met", explanation: `Open to ${allowed}, which includes you.` }
          : { rule: "grade", outcome: "unmet", explanation: `Open to ${allowed} only.` },
    );
  }

  if (e.citizenship.length) {
    const allowed = e.citizenship.map((x) => CITIZEN_LABEL[x]).join(", ");
    results.push(
      !p.citizenship
        ? { rule: "citizenship", outcome: "unknown", explanation: `Open to ${allowed}. Confirm your status on the official page.` }
        : e.citizenship.includes(p.citizenship)
          ? { rule: "citizenship", outcome: "met", explanation: `Open to ${allowed}.` }
          : { rule: "citizenship", outcome: "unmet", explanation: `Open to ${allowed} only.` },
    );
  }

  if (e.states.length) {
    results.push(
      !p.state
        ? { rule: "state", outcome: "unknown", explanation: `For residents of ${e.states.join(", ")}. Add your state to check.` }
        : e.states.includes(p.state)
          ? { rule: "state", outcome: "met", explanation: `For residents of ${e.states.join(", ")}.` }
          : { rule: "state", outcome: "unmet", explanation: `For residents of ${e.states.join(", ")} only.` },
    );
  }

  if (e.universities.length) {
    const mine = p.colleges.filter((c) => e.universities.some((u) => normalize(u) === normalize(c.name)));
    results.push(
      mine.length
        ? { rule: "university", outcome: "met", explanation: `Offered at ${mine.map((m) => m.name).join(", ")}, on your list.` }
        : p.colleges.length
          ? { rule: "university", outcome: "unmet", explanation: `Only for students at ${e.universities.join(", ")}.` }
          : { rule: "university", outcome: "unknown", explanation: `Only for students at ${e.universities.join(", ")}. Add your colleges to check.` },
    );
  }

  if (e.minGpa) {
    const need = e.minGpa;
    if (!p.gpa) results.push({ rule: "gpa", outcome: "unknown", explanation: `Requires a ${need.value.toFixed(1)} GPA on a ${need.scale}.0 scale. Add your GPA to check.` });
    else if (p.gpa.weighted && p.gpa.scale === need.scale && p.gpa.value >= need.value)
      // A weighted GPA can overstate an unweighted minimum, so don't call it met.
      results.push({ rule: "gpa", outcome: "unknown", explanation: `Requires ${need.value.toFixed(1)}. Your GPA is weighted; check whether they use unweighted GPA.` });
    else {
      const mine = (p.gpa.value / p.gpa.scale) * need.scale;
      results.push(
        mine >= need.value
          ? { rule: "gpa", outcome: "met", explanation: `Requires a ${need.value.toFixed(1)} GPA; yours meets it.` }
          : { rule: "gpa", outcome: "unmet", explanation: `Requires a ${need.value.toFixed(1)} GPA on a ${need.scale}.0 scale.` },
      );
    }
  }

  if (e.financialNeed === "required") {
    results.push(
      p.financialNeed === "yes"
        ? { rule: "need", outcome: "met", explanation: "Based on financial need, which you said applies." }
        : p.financialNeed === "no"
          ? { rule: "need", outcome: "unmet", explanation: "Requires demonstrated financial need." }
          : { rule: "need", outcome: "unknown", explanation: "Requires demonstrated financial need; the program decides how it's measured." },
    );
  }

  const status: EligibilityStatus = results.some((r) => r.outcome === "unmet")
    ? "ineligible"
    : results.some((r) => r.outcome === "unknown") || e.other.length
      ? "needs_confirmation"
      : "eligible";
  return { status, results, toConfirm: e.other };
}
