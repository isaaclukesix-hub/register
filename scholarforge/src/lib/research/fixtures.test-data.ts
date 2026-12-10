/**
 * TEST FIXTURES ONLY. Fictional programs on reserved example domains
 * (example.edu, example.org). Nothing here is a real scholarship, and none of
 * it is ever loaded by production code. Passing tests built on these mocks do
 * not prove that live discovery works against the real web.
 */
import type { StudentProfile } from "@/lib/scholarships/schema";
import type { Extraction, ExtractedProgram } from "./validate";

export const TODAY = new Date("2026-12-10T12:00:00Z");

/** A fictional student. Contains a name-like activity and org names on purpose, to prove they never reach queries. */
export const fictionalProfile: StudentProfile = {
  graduationYear: 2027,
  schoolKind: "homeschool",
  homeschool: { structure: "co_op", organizations: ["Maplewood Family Learning Co-op"] },
  state: "TX",
  citizenship: "us_citizen",
  gpa: { value: 3.9, scale: 4 },
  tests: { sat: 1420 },
  collegePlan: "four_year",
  colleges: [{ name: "Example State University", status: "applying" }],
  majors: ["Finance"],
  activities: [
    { id: "a1", category: "other", name: "Riverbend Teen Investment Club", role: "President", leadership: true, founded: true, years: 2, details: "Taught budgeting workshops at the library. Contact jordan@example.com" },
    { id: "a2", category: "debate", name: "Speech and debate", years: 3, competitive: "state" },
    { id: "a3", category: "community_service", name: "Hope Street food pantry", years: 2 },
  ],
  interests: ["economics"],
  financialNeed: "unsure",
  preferences: {},
};

export const PAGE_URL = "https://www.example.edu/financial-aid/freshman-scholarships";
export const PAGE_TEXT = `# Freshman Scholarships | Example State University

The Example State Presidential Scholarship is awarded to incoming first-year students for the 2027-2028 academic year.
Award: $5,000 per year, renewable for four years.
Eligibility: Open to high school seniors who are Texas residents. Applicants must have a minimum 3.5 GPA on a 4.0 scale.
The priority deadline is February 1, 2027.
Required materials: one essay (500 words), a current resume, and one letter of recommendation.
Apply through the ScholarshipUniverse portal at https://example.academicworks.com/opportunities/123.

The Founders Business Leadership Award recognizes students entering the College of Business.
Amount varies.
The application opens March 1, 2027 and closes April 15, 2027.`;

const base: ExtractedProgram = {
  name: "Example State Presidential Scholarship",
  nameQuote: "The Example State Presidential Scholarship is awarded to incoming first-year students",
  sponsor: "Example State University",
  amountText: "$5,000 per year, renewable for four years",
  amountMinUSD: 5000,
  amountMaxUSD: 5000,
  amountQuote: "Award: $5,000 per year, renewable for four years.",
  renewable: true,
  deadlineText: "February 1, 2027",
  deadlineDate: "2027-02-01",
  deadlineQuote: "The priority deadline is February 1, 2027.",
  rolling: false,
  opensDate: null,
  opensQuote: null,
  academicYear: "2027-2028",
  academicYearQuote: "for the 2027-2028 academic year",
  gradeLevels: ["grade_12"],
  gradeQuote: "Open to high school seniors who are Texas residents.",
  citizenship: [],
  citizenshipQuote: null,
  states: ["TX"],
  statesQuote: "Open to high school seniors who are Texas residents.",
  universities: ["Example State University"],
  universitiesQuote: "awarded to incoming first-year students",
  minGpa: 3.5,
  minGpaScale: 4,
  gpaQuote: "Applicants must have a minimum 3.5 GPA on a 4.0 scale.",
  financialNeed: "not_mentioned",
  needQuote: null,
  otherEligibility: [],
  requirements: [
    { kind: "essay", label: "Essay (500 words)" },
    { kind: "resume", label: "Current résumé" },
    { kind: "recommendation", label: "One letter of recommendation" },
  ],
  applicationUrl: "https://example.academicworks.com/opportunities/123",
  applicationFeeRequired: false,
  focus: ["academic_excellence", "leadership"],
  scope: "university",
};

export function program(over: Partial<ExtractedProgram> = {}): ExtractedProgram {
  return { ...base, ...over };
}

export const upcomingProgram = program({
  name: "Founders Business Leadership Award",
  nameQuote: "The Founders Business Leadership Award recognizes students entering the College of Business.",
  amountText: "Amount varies",
  amountMinUSD: null,
  amountMaxUSD: null,
  amountQuote: "Amount varies.",
  deadlineText: "April 15, 2027",
  deadlineDate: "2027-04-15",
  deadlineQuote: "The application opens March 1, 2027 and closes April 15, 2027.",
  opensDate: "2027-03-01",
  opensQuote: "The application opens March 1, 2027 and closes April 15, 2027.",
  academicYear: null,
  academicYearQuote: null,
  gradeLevels: [],
  gradeQuote: null,
  states: [],
  statesQuote: null,
  minGpa: null,
  gpaQuote: null,
  universities: ["Example State University"],
  applicationUrl: null,
  focus: ["business", "leadership"],
});

export function extraction(programs: ExtractedProgram[], pageKind: Extraction["pageKind"] = "program_list"): Extraction {
  return { pageKind, programs };
}
