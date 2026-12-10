/**
 * FICTIONAL test fixtures. These scholarships do not exist; they live at
 * example.org and are used only by the browser tests. Never ship them as data.
 */
const base = (id, over) => ({
  id,
  name: `Test Award ${id}`,
  provider: "Example Test Foundation (fictional)",
  url: `https://example.org/${id}`,
  sources: [{ url: `https://example.org/${id}`, label: "Test page", checkedAt: "2026-12-01" }],
  verifiedBy: "curator",
  providerId: "curated",
  scope: "national",
  award: { text: "$2,500", minUSD: 2500, maxUSD: 2500, renewable: false },
  deadline: { text: "March 1, 2027", date: "2027-03-01", rolling: false },
  eligibility: { gradeLevels: [], citizenship: [], states: [], universities: [], minGpa: null, financialNeed: "not_mentioned", other: [] },
  requirements: [],
  focus: [],
  ...over,
});

export const FIXTURES = [
  base("fx-founders", {
    name: "Fictional Young Founders Award",
    focus: ["entrepreneurship", "business", "leadership"],
    eligibility: { gradeLevels: ["grade_11", "grade_12"], citizenship: [], states: [], universities: [], minGpa: { value: 3.0, scale: 4 }, financialNeed: "not_mentioned", other: ["Must be nominated by a teacher"] },
    requirements: [{ kind: "essay", label: "Essay", detail: "Describe a problem you solved (500 words)" }, { kind: "recommendation", label: "One recommendation letter" }],
  }),
  base("fx-tutors", {
    name: "Fictional Community Tutors Scholarship",
    focus: ["mentoring", "community_education", "service"],
    award: { text: "$1,000", minUSD: 1000, maxUSD: 1000, renewable: false },
    deadline: { text: "Rolling", date: null, rolling: true },
  }),
  base("fx-closed", { name: "Fictional Closed Award", focus: ["entrepreneurship"], deadline: { text: "Jan 1, 2026", date: "2026-01-01", rolling: false } }),
  base("fx-texas", { name: "Fictional Texas-Only Award", focus: ["business"], eligibility: { gradeLevels: [], citizenship: [], states: ["TX"], universities: [], minGpa: null, financialNeed: "not_mentioned", other: [] } }),
];
