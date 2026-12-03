import type { CourseLevel, GradeScaleEntry, GradingPolicy } from "@/types";

/** Common plus/minus 4.0 scale. Percent cut-offs vary by school and are editable. */
export const PLUS_MINUS_SCALE: GradeScaleEntry[] = [
  { letter: "A+", points: 4.0, minPercent: 97 },
  { letter: "A", points: 4.0, minPercent: 93 },
  { letter: "A-", points: 3.7, minPercent: 90 },
  { letter: "B+", points: 3.3, minPercent: 87 },
  { letter: "B", points: 3.0, minPercent: 83 },
  { letter: "B-", points: 2.7, minPercent: 80 },
  { letter: "C+", points: 2.3, minPercent: 77 },
  { letter: "C", points: 2.0, minPercent: 73 },
  { letter: "C-", points: 1.7, minPercent: 70 },
  { letter: "D+", points: 1.3, minPercent: 67 },
  { letter: "D", points: 1.0, minPercent: 63 },
  { letter: "D-", points: 0.7, minPercent: 60 },
  { letter: "F", points: 0, minPercent: 0 },
];

/** Whole-letter 4.0 scale with ten-point bands. */
export const SIMPLE_SCALE: GradeScaleEntry[] = [
  { letter: "A", points: 4, minPercent: 90 },
  { letter: "B", points: 3, minPercent: 80 },
  { letter: "C", points: 2, minPercent: 70 },
  { letter: "D", points: 1, minPercent: 60 },
  { letter: "F", points: 0, minPercent: 0 },
];

/** Seven-point-band scale used by some districts and many homeschool programs. */
export const SEVEN_POINT_SCALE: GradeScaleEntry[] = [
  { letter: "A", points: 4, minPercent: 93 },
  { letter: "B", points: 3, minPercent: 85 },
  { letter: "C", points: 2, minPercent: 77 },
  { letter: "D", points: 1, minPercent: 70 },
  { letter: "F", points: 0, minPercent: 0 },
];

export const SCALE_PRESETS: { id: string; name: string; description: string; scale: GradeScaleEntry[] }[] = [
  {
    id: "plus-minus-4",
    name: "4.0 plus/minus",
    description: "A through F with plus and minus grades. A+ and A both earn 4.0.",
    scale: PLUS_MINUS_SCALE,
  },
  {
    id: "simple-4",
    name: "4.0 whole letter, 10-point bands",
    description: "A (90–100), B (80–89), C (70–79), D (60–69), F (below 60).",
    scale: SIMPLE_SCALE,
  },
  {
    id: "seven-point-4",
    name: "4.0 whole letter, 7-point bands",
    description: "A (93–100), B (85–92), C (77–84), D (70–76), F (below 70).",
    scale: SEVEN_POINT_SCALE,
  },
];

export const DEFAULT_WEIGHTS: Record<CourseLevel, number> = {
  standard: 0,
  college_prep: 0,
  honors: 0.5,
  ap: 1,
  ib: 1,
  dual_enrollment: 1,
};

export function defaultPolicy(): GradingPolicy {
  return {
    scaleId: "plus-minus-4",
    scaleName: "4.0 plus/minus",
    scale: PLUS_MINUS_SCALE.map((e) => ({ ...e })),
    weights: { ...DEFAULT_WEIGHTS },
    weightedCap: null,
    weightFailingGrades: false,
    incompleteHandling: "exclude",
    passFailHandling: "exclude",
    includeInProgress: false,
    precision: 2,
  };
}
