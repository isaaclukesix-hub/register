import { describe, expect, it } from "vitest";
import type { AcademicTerm, Course, GradingPolicy } from "@/types";
import {
  computeGpa,
  computeGraduationProgress,
  computeSemesterGpas,
  computeSubjectGpas,
  computeTermGpas,
  describePolicy,
  effectiveStatus,
  evaluateCourse,
  formatGpa,
  resolveGrade,
} from "./engine";
import { defaultPolicy, SIMPLE_SCALE } from "./scales";

let n = 0;
function course(partial: Partial<Course>): Course {
  n += 1;
  return {
    id: `c${n}`,
    termId: "t9",
    name: `Course ${n}`,
    subject: "English",
    grade: "A",
    status: "completed",
    creditsAttempted: 1,
    creditsEarned: 1,
    level: "standard",
    semester: "full_year",
    ...partial,
  };
}

const policy = (overrides: Partial<GradingPolicy> = {}): GradingPolicy => ({ ...defaultPolicy(), ...overrides });

describe("resolveGrade", () => {
  const scale = defaultPolicy().scale;
  it("resolves letters case-insensitively and trims whitespace", () => {
    expect(resolveGrade(" b+ ", scale)).toEqual({ letter: "B+", points: 3.3 });
    expect(resolveGrade("A-", scale)?.points).toBe(3.7);
  });
  it("maps percentages using inclusive lower bounds", () => {
    expect(resolveGrade("93", scale)?.letter).toBe("A");
    expect(resolveGrade("92.9", scale)?.letter).toBe("A-");
    expect(resolveGrade("90%", scale)?.letter).toBe("A-");
    expect(resolveGrade("59", scale)?.letter).toBe("F");
  });
  it("returns null for unknown grades instead of guessing", () => {
    expect(resolveGrade("E", scale)).toBeNull();
    expect(resolveGrade("", scale)).toBeNull();
    expect(resolveGrade("abc", scale)).toBeNull();
    expect(resolveGrade("-5", scale)).toBeNull();
  });
});

describe("effectiveStatus", () => {
  it("derives status from grade tokens", () => {
    expect(effectiveStatus({ status: "completed", grade: "P" })).toBe("pass");
    expect(effectiveStatus({ status: "completed", grade: "w" })).toBe("withdrawn");
    expect(effectiveStatus({ status: "completed", grade: "INC" })).toBe("incomplete");
    expect(effectiveStatus({ status: "completed", grade: "IP" })).toBe("in_progress");
    expect(effectiveStatus({ status: "in_progress", grade: "B" })).toBe("in_progress");
  });
});

describe("computeGpa", () => {
  it("returns null GPA when no course is gradable", () => {
    const r = computeGpa([], policy());
    expect(r.unweighted).toBeNull();
    expect(r.weighted).toBeNull();
    expect(formatGpa(r.unweighted)).toBe("—");
  });

  it("computes a credit-weighted unweighted GPA", () => {
    const r = computeGpa(
      [course({ grade: "A", creditsAttempted: 1 }), course({ grade: "B", creditsAttempted: 0.5, creditsEarned: 0.5 })],
      policy(),
    );
    // (4*1 + 3*0.5) / 1.5 = 3.6667
    expect(r.unweighted).toBeCloseTo(3.6667, 4);
    expect(r.weighted).toBeCloseTo(3.6667, 4);
    expect(r.creditsEarned).toBe(1.5);
    expect(formatGpa(r.unweighted)).toBe("3.67");
    expect(formatGpa(r.unweighted, 3)).toBe("3.667");
  });

  it("adds level weights only to the weighted GPA", () => {
    const r = computeGpa(
      [course({ grade: "A", level: "ap" }), course({ grade: "B", level: "honors" }), course({ grade: "B" })],
      policy(),
    );
    expect(r.unweighted).toBeCloseTo((4 + 3 + 3) / 3, 6);
    expect(r.weighted).toBeCloseTo((5 + 3.5 + 3) / 3, 6);
  });

  it("does not weight failing grades unless the policy says so", () => {
    const failing = [course({ grade: "F", level: "ap", creditsEarned: 0 })];
    expect(computeGpa(failing, policy()).weighted).toBe(0);
    expect(computeGpa(failing, policy({ weightFailingGrades: true })).weighted).toBe(1);
  });

  it("applies a weighted cap", () => {
    const r = computeGpa([course({ grade: "A", level: "ap" })], policy({ weightedCap: 4.5 }));
    expect(r.weighted).toBe(4.5);
    expect(r.unweighted).toBe(4);
  });

  it("respects custom level weights", () => {
    const p = policy();
    p.weights = { ...p.weights, honors: 1, ap: 2 };
    const r = computeGpa([course({ grade: "B", level: "honors" }), course({ grade: "B", level: "ap" })], p);
    expect(r.weighted).toBeCloseTo((4 + 5) / 2, 6);
  });

  it("excludes pass/fail courses from GPA but counts passed credits", () => {
    const r = computeGpa([course({ grade: "A" }), course({ grade: "P", creditsEarned: 0.5, creditsAttempted: 0.5 })], policy());
    expect(r.unweighted).toBe(4);
    expect(r.creditsEarned).toBe(1.5);
    expect(r.excluded.map((e) => e.reason)).toEqual(["pass_fail"]);
  });

  it("can count failed pass/fail courses as zero", () => {
    const r = computeGpa(
      [course({ grade: "A" }), course({ grade: "NP", creditsEarned: 0 })],
      policy({ passFailHandling: "fail_counts_as_zero" }),
    );
    expect(r.unweighted).toBe(2);
  });

  it("handles incompletes according to policy", () => {
    const courses = [course({ grade: "A" }), course({ grade: "I", creditsEarned: 1 })];
    const excluded = computeGpa(courses, policy());
    expect(excluded.unweighted).toBe(4);
    expect(excluded.creditsEarned).toBe(1); // incompletes never earn credit
    const zero = computeGpa(courses, policy({ incompleteHandling: "count_as_zero" }));
    expect(zero.unweighted).toBe(2);
  });

  it("excludes in-progress courses by default and never awards their credits", () => {
    const courses = [course({ grade: "A" }), course({ grade: "C", status: "in_progress", creditsEarned: 1 })];
    const r = computeGpa(courses, policy());
    expect(r.unweighted).toBe(4);
    expect(r.creditsEarned).toBe(1);
    const included = computeGpa(courses, policy({ includeInProgress: true }));
    expect(included.unweighted).toBe(3);
    expect(included.creditsEarned).toBe(1);
  });

  it("excludes withdrawn courses and unrecognized grades with reasons", () => {
    const r = computeGpa([course({ grade: "W" }), course({ grade: "Q" }), course({ grade: "B" })], policy());
    expect(r.unweighted).toBe(3);
    expect(r.excluded.map((e) => e.reason).sort()).toEqual(["unrecognized_grade", "withdrawn"]);
    expect(r.creditsAttempted).toBe(2); // withdrawn not attempted
  });

  it("ignores zero-credit courses in the GPA", () => {
    const r = computeGpa([course({ grade: "C", creditsAttempted: 0, creditsEarned: 0 }), course({ grade: "A" })], policy());
    expect(r.unweighted).toBe(4);
  });

  it("supports numeric percentage grades", () => {
    const r = computeGpa([course({ grade: "95" }), course({ grade: "85" })], policy({ scale: SIMPLE_SCALE }));
    expect(r.unweighted).toBe(3.5);
  });
});

describe("term, semester and subject GPA", () => {
  const terms: AcademicTerm[] = [
    { id: "t9", kind: "grade_9", label: "Ninth grade", schoolYear: "2022–2023" },
    { id: "t10", kind: "grade_10", label: "Tenth grade", schoolYear: "2023–2024" },
  ];
  const courses = [
    course({ termId: "t9", grade: "A", subject: "Mathematics" }),
    course({ termId: "t9", grade: "C", subject: "English" }),
    course({ termId: "t10", grade: "B", subject: "Mathematics", semester: "fall", creditsAttempted: 0.5, creditsEarned: 0.5 }),
    course({ termId: "t10", grade: "A", subject: "English", semester: "spring", creditsAttempted: 0.5, creditsEarned: 0.5 }),
    course({ termId: "t10", grade: "A", subject: "Science" }),
  ];

  it("computes annual and running cumulative GPA", () => {
    const rows = computeTermGpas(terms, courses, policy());
    expect(rows[0].unweighted).toBe(3);
    expect(rows[1].unweighted).toBeCloseTo((3 * 0.5 + 4 * 0.5 + 4) / 2, 6);
    expect(rows[1].cumulative.unweighted).toBeCloseTo((4 + 2 + 1.5 + 2 + 4) / 4, 6);
  });

  it("computes semester GPA with full-year courses in each semester", () => {
    const rows = computeSemesterGpas(terms, courses, policy());
    expect(rows).toHaveLength(2);
    const fall = rows.find((r) => r.semester === "fall")!;
    expect(fall.unweighted).toBeCloseTo((3 * 0.5 + 4) / 1.5, 6);
  });

  it("computes subject GPA", () => {
    const rows = computeSubjectGpas(courses, policy());
    const math = rows.find((r) => r.subject === "Mathematics")!;
    expect(math.unweighted).toBeCloseTo((4 + 1.5) / 1.5, 6);
  });
});

describe("graduation progress", () => {
  it("caps applied credits per requirement", () => {
    const progress = computeGraduationProgress(
      [course({ subject: "English", creditsEarned: 1 }), course({ subject: "English", creditsEarned: 1 }), course({ subject: "Science" })],
      [
        { id: "r1", subject: "English", required: 1 },
        { id: "r2", subject: "Science", required: 2 },
      ],
      policy(),
    );
    expect(progress.requiredTotal).toBe(3);
    expect(progress.appliedTotal).toBe(2);
    expect(progress.items[0].complete).toBe(true);
    expect(progress.items[1].remaining).toBe(1);
    expect(progress.percent).toBeCloseTo(2 / 3, 6);
  });
});

describe("evaluateCourse and policy description", () => {
  it("reports letter and points", () => {
    const ev = evaluateCourse(course({ grade: "87", level: "ib" }), policy());
    expect(ev.letter).toBe("B+");
    expect(ev.weightedPoints).toBeCloseTo(4.3, 6);
  });
  it("describes the active policy in plain language", () => {
    const lines = describePolicy(policy({ weightedCap: 5 }));
    expect(lines.join(" ")).toMatch(/capped at 5.0/);
    expect(lines.join(" ")).toMatch(/AP \+1/);
  });
  it("rounds half up for display", () => {
    expect(formatGpa(3.125)).toBe("3.13");
    expect(formatGpa(3.0)).toBe("3.00");
  });
});
