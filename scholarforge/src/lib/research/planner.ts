/**
 * Personalized research planning. Turns a student profile into a short list of
 * research tasks (what to look for, and the minimal facts needed to look).
 *
 * Privacy: a task carries only coarse, non-identifying facts: graduation year,
 * state, college names, intended field and broad interest themes. It never
 * includes the student's name, contact details, address, school name, GPA,
 * test scores, homeschool organization names or the free-text names of their
 * activities (an activity name like "Rivera Family Food Drive" can identify
 * someone). Activities reach search only as concept themes from concepts.ts.
 */
import { CONCEPTS, profileConcepts, type ConceptId } from "@/lib/scholarships/concepts";
import { inferGradeLevel } from "@/lib/scholarships/eligibility";
import type { StudentProfile } from "@/lib/scholarships/schema";
import type { ResearchMode } from "./config";

export const TASK_CATEGORIES = [
  "university",
  "department",
  "state",
  "community_foundation",
  "homeschool",
  "field",
  "activity",
  "combination",
  "merit",
  "need",
  "first_generation",
] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export interface ResearchBrief {
  /** e.g. "high school class of 2027" */
  stage: string;
  /** The academic year the award would pay for, e.g. "2027-2028". */
  academicYear?: string;
  state?: string;
  stateCode?: string;
  homeschool: boolean;
  fields: string[];
  themes: string[];
}

export interface ResearchTask {
  id: string;
  category: TaskCategory;
  /** User-facing description of the research actually being run. */
  label: string;
  /** What to look for; sent to the research model with the brief. */
  goal: string;
  /** Suggested starting queries. Plain words only, no personal details. */
  queries: string[];
  /** Search budget this task may use. */
  searches: number;
  priority: number;
  university?: string;
}

export interface ResearchPlan {
  brief: ResearchBrief;
  tasks: ResearchTask[];
}

const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah",
  VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", PR: "Puerto Rico",
};
export const stateName = (code?: string) => (code ? STATE_NAMES[code] : undefined);

/** Strips anything that looks like contact details or identifiers from free text before it can reach a query. */
export function scrub(text: string, max = 60): string {
  return text
    .replace(/\S+@\S+/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, " ")
    .replace(/[^\p{L}\p{N}&,'’.\- ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Themes worth searching for, strongest first. Excludes concepts that describe circumstances rather than interests. */
const SEARCH_THEMES: ConceptId[] = (Object.keys(CONCEPTS) as ConceptId[]).filter(
  (c) => !["financial_need", "first_generation", "homeschool", "academic_excellence", "character"].includes(c),
);

/**
 * Meaningful combinations: a student's experiences point at scholarship
 * families they might not think to search for. Each entry needs every listed
 * concept present (directly or one hop away) and adds an angle to search.
 */
const COMBINATIONS: { needs: ConceptId[]; angle: string; label: string }[] = [
  { needs: ["financial_literacy", "community_education"], angle: "financial literacy education and economics", label: "financial literacy and economics" },
  { needs: ["financial_literacy", "leadership"], angle: "business leadership and financial literacy", label: "business leadership" },
  { needs: ["entrepreneurship", "service"], angle: "social entrepreneurship and community impact", label: "social entrepreneurship" },
  { needs: ["debate", "civics"], angle: "civic engagement, public policy and constitutional essay", label: "civics and public speaking" },
  { needs: ["debate", "leadership"], angle: "speech, debate and student leadership", label: "speech and leadership" },
  { needs: ["mentoring", "education"], angle: "future teachers and youth mentoring", label: "teaching and mentoring" },
  { needs: ["service", "leadership"], angle: "community service leadership", label: "service leadership" },
  { needs: ["stem", "service"], angle: "STEM outreach and service", label: "STEM outreach" },
  { needs: ["research", "stem"], angle: "student research and science achievement", label: "student research" },
  { needs: ["writing", "civics"], angle: "essay contests on government, history and citizenship", label: "civic essay contests" },
  { needs: ["hunger", "service"], angle: "hunger relief and food security volunteering", label: "hunger relief" },
  { needs: ["entrepreneurship", "stem"], angle: "innovation and technology entrepreneurship", label: "innovation" },
];

export function academicYearFor(graduationYear?: number): string | undefined {
  return graduationYear ? `${graduationYear}-${graduationYear + 1}` : undefined;
}

export function buildBrief(p: StudentProfile, today = new Date()): ResearchBrief {
  const grade = inferGradeLevel(p, today);
  const stage =
    grade === "college"
      ? "current college student"
      : p.graduationYear
        ? `high school class of ${p.graduationYear}`
        : grade
          ? `high school ${grade.replace("grade_", "")}th grader`
          : "high school student";
  const concepts = profileConcepts(p);
  const themes = [...concepts.values()]
    .filter((e) => SEARCH_THEMES.includes(e.concept))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 8)
    .map((e) => CONCEPTS[e.concept].toLowerCase());
  return {
    stage,
    academicYear: grade === "college" ? undefined : academicYearFor(p.graduationYear),
    state: stateName(p.state),
    stateCode: p.state,
    homeschool: p.schoolKind === "homeschool",
    fields: p.majors.map((m) => scrub(m, 50)).filter(Boolean).slice(0, 3),
    themes,
  };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

/** Plans research tasks for a profile, deduplicated and trimmed to the mode's search budget. */
export function planResearch(p: StudentProfile, mode: ResearchMode, maxSearches: number, today = new Date()): ResearchPlan {
  const brief = buildBrief(p, today);
  const concepts = profileConcepts(p);
  const year = brief.academicYear ? ` ${brief.academicYear}` : "";
  const st = brief.state ?? "";
  const field = brief.fields[0];
  const tasks: ResearchTask[] = [];
  const add = (t: Omit<ResearchTask, "id" | "searches"> & { searches?: number }) => {
    const id = `${t.category}:${slug(t.university ?? t.label)}`;
    if (tasks.some((x) => x.id === id)) return;
    tasks.push({ searches: 1, ...t, id, queries: [...new Set(t.queries.map((q) => scrub(q, 120)).filter(Boolean))] });
  };

  // 1. Colleges the student named: freshman merit and departmental awards. Highest value per search.
  const colleges = [...p.colleges]
    .sort((a, b) => rankStatus(b.status) - rankStatus(a.status))
    .map((c) => scrub(c.name, 80))
    .filter(Boolean);
  colleges.forEach((c, i) => {
    add({
      category: "university",
      label: `Checking freshman scholarships at ${c}`,
      goal: `Institutional scholarships for incoming first-year students at ${c}: automatic merit awards, competitive scholarships and scholarship application portals. Use the university's own website.`,
      queries: [`${c} freshman scholarships${year}`, `${c} incoming first-year merit scholarship`],
      priority: 100 - i * 3,
      university: c,
      searches: mode === "deep" ? 2 : 1,
    });
    if (field)
      add({
        category: "department",
        label: `Looking for ${field} scholarships at ${c}`,
        goal: `Departmental or college-level scholarships at ${c} for incoming students who plan to study ${field}. Use the university's own website.`,
        queries: [`${c} ${field} department scholarships incoming freshmen`],
        priority: 80 - i * 3,
        university: c,
      });
  });

  // 2. State and community foundations. The student's state is the only location used.
  if (st) {
    add({
      category: "state",
      label: `Checking state scholarship programs in ${st}`,
      goal: `Scholarships run by ${st} state agencies or statewide organizations for ${brief.stage} students who live in ${st}.`,
      queries: [`${st} state scholarship high school seniors${year}`, `${st} higher education coordinating board scholarships`],
      priority: 75,
    });
    add({
      category: "community_foundation",
      label: `Searching community foundations in ${st}`,
      goal: `Community foundation scholarship programs that serve students in ${st}. Prefer the foundation's own site.`,
      queries: [`${st} community foundation scholarships high school seniors`],
      priority: 70,
      searches: mode === "deep" ? 2 : 1,
    });
  }

  // 3. Homeschool.
  if (brief.homeschool)
    add({
      category: "homeschool",
      label: "Looking for scholarships open to homeschooled students",
      goal: `Scholarships specifically for homeschooled students${st ? `, national or in ${st}` : ""}.`,
      queries: [`homeschool student scholarships${st ? ` ${st}` : ""}`, "scholarships for homeschooled high school seniors"],
      priority: 72,
    });

  // 4. Intended field.
  if (field)
    add({
      category: "field",
      label: `Searching ${field} scholarships from professional organizations`,
      goal: `Scholarships from professional associations, foundations and employers for students planning to study ${field}.`,
      queries: [`${field} scholarship high school seniors professional association`],
      priority: 65,
    });

  // 5. Activity themes (from concepts, never from activity names).
  const themeConcepts = [...concepts.values()]
    .filter((e) => SEARCH_THEMES.includes(e.concept) && e.weight >= 0.55)
    .sort((a, b) => b.weight - a.weight);
  themeConcepts.slice(0, mode === "deep" ? 6 : 3).forEach((e, i) => {
    const theme = CONCEPTS[e.concept].toLowerCase();
    add({
      category: "activity",
      label: `Searching ${theme} scholarships`,
      goal: `Scholarships that recognize ${theme} for ${brief.stage} students${st ? `, national or in ${st}` : ""}.`,
      queries: [`${theme} scholarship high school seniors${st ? ` ${st}` : ""}`],
      priority: 60 - i * 2,
    });
  });

  // 6. Combinations the student may not think to search for.
  const has = (c: ConceptId) => (concepts.get(c)?.weight ?? 0) >= 0.3;
  COMBINATIONS.filter((c) => c.needs.every(has))
    .slice(0, mode === "deep" ? 4 : 2)
    .forEach((c, i) =>
      add({
        category: "combination",
        label: `Exploring ${c.label} scholarships connected to your experience`,
        goal: `Scholarships about ${c.angle}. These connect several of the student's experiences; look for programs the student might not search for directly.`,
        queries: [`${c.angle} scholarship high school students`],
        priority: 55 - i * 2,
      }),
    );

  // 7. Academic merit, need and first-generation: only when the student's answers make them relevant.
  if (concepts.has("academic_excellence"))
    add({
      category: "merit",
      label: "Checking academic merit scholarships",
      goal: `Merit scholarships for high-achieving ${brief.stage} students${st ? ` in ${st}` : ""}.`,
      queries: [`academic merit scholarship${st ? ` ${st}` : ""} high school seniors`],
      priority: 50,
    });
  if (p.financialNeed === "yes")
    add({
      category: "need",
      label: "Checking need-based scholarships",
      goal: `Need-based scholarships for ${brief.stage} students${st ? ` in ${st}` : ""}.`,
      queries: [`need-based scholarship${st ? ` ${st}` : ""} high school seniors`],
      priority: 52,
    });
  if (p.firstGeneration)
    add({
      category: "first_generation",
      label: "Checking first-generation college scholarships",
      goal: `Scholarships for students who will be the first in their family to attend college${st ? `, national or in ${st}` : ""}.`,
      queries: [`first-generation college student scholarship${st ? ` ${st}` : ""}`],
      priority: 52,
    });

  tasks.sort((a, b) => b.priority - a.priority);
  // Trim to the search budget: every kept task gets at least one search.
  const kept: ResearchTask[] = [];
  let left = maxSearches;
  for (const t of tasks) {
    if (left <= 0) break;
    const s = Math.min(t.searches, left);
    kept.push({ ...t, searches: s });
    left -= s;
  }
  return { brief, tasks: kept };
}

function rankStatus(s?: string): number {
  return { committed: 5, admitted: 4, applied: 3, applying: 2, considering: 1 }[s ?? ""] ?? 0;
}

/** The brief as plain text for a prompt. Contains nothing beyond the ResearchBrief fields. */
export function briefText(b: ResearchBrief): string {
  return [
    `Student stage: ${b.stage}`,
    b.academicYear ? `Award year needed: ${b.academicYear} (first year of college)` : null,
    b.state ? `Home state: ${b.state}` : null,
    b.homeschool ? "Homeschooled: yes" : null,
    b.fields.length ? `Intended field: ${b.fields.join(", ")}` : null,
    b.themes.length ? `Interest themes: ${b.themes.join(", ")}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}
