/**
 * A small, explicit concept graph used to connect what a student has done with
 * what scholarships look for, beyond exact keyword matches. Deterministic and
 * inspectable: every connection the ranker uses can be explained in words.
 */
import type { Activity, StudentProfile } from "./schema";

export const CONCEPTS = {
  leadership: "Leadership",
  service: "Community service",
  entrepreneurship: "Entrepreneurship",
  business: "Business",
  economics: "Economics",
  financial_literacy: "Financial literacy",
  community_education: "Community education",
  public_speaking: "Public speaking",
  debate: "Speech and debate",
  civics: "Civics and government",
  history: "History",
  writing: "Writing",
  journalism: "Journalism",
  stem: "STEM",
  research: "Research",
  engineering: "Engineering",
  computer_science: "Computer science",
  mathematics: "Mathematics",
  science: "Science",
  medicine: "Medicine and health",
  environment: "Environment",
  arts: "Visual arts",
  music: "Music",
  athletics: "Athletics",
  faith: "Faith",
  education: "Education and teaching",
  mentoring: "Mentoring and tutoring",
  hunger: "Hunger and food security",
  work: "Work experience",
  academic_excellence: "Academic achievement",
  financial_need: "Financial need",
  first_generation: "First-generation college",
  homeschool: "Homeschool",
  innovation: "Innovation",
  character: "Character",
} as const;
export type ConceptId = keyof typeof CONCEPTS;
export const isConcept = (s: string): s is ConceptId => s in CONCEPTS;

/** Related concepts with a strength in (0, 1]. Edges are one-directional on purpose. */
const RELATED: Partial<Record<ConceptId, Partial<Record<ConceptId, number>>>> = {
  debate: { public_speaking: 1, civics: 0.6, writing: 0.4, leadership: 0.2 },
  public_speaking: { debate: 0.5, leadership: 0.3 },
  entrepreneurship: { business: 0.9, innovation: 0.7, economics: 0.5, leadership: 0.5 },
  business: { economics: 0.6, entrepreneurship: 0.5, financial_literacy: 0.4 },
  financial_literacy: { economics: 0.7, business: 0.7, community_education: 0.5 },
  service: { character: 0.5, leadership: 0.2 },
  mentoring: { education: 0.8, service: 0.6, leadership: 0.4 },
  community_education: { education: 0.7, service: 0.6 },
  research: { stem: 0.8, science: 0.6, innovation: 0.5, academic_excellence: 0.3 },
  engineering: { stem: 1, innovation: 0.5 },
  computer_science: { stem: 1, innovation: 0.5, engineering: 0.4 },
  mathematics: { stem: 0.9 },
  science: { stem: 0.9, research: 0.4 },
  medicine: { science: 0.6, service: 0.3 },
  journalism: { writing: 0.9, civics: 0.4 },
  civics: { history: 0.4, leadership: 0.3 },
  hunger: { service: 0.9 },
  environment: { science: 0.5, service: 0.4 },
  athletics: { character: 0.3, leadership: 0.2 },
};

const CATEGORY_CONCEPTS: Record<Activity["category"], ConceptId[]> = {
  debate: ["debate", "public_speaking"],
  community_service: ["service"],
  entrepreneurship: ["entrepreneurship"],
  athletics: ["athletics"],
  arts: ["arts"],
  music: ["music"],
  stem_research: ["research", "stem"],
  robotics: ["engineering", "stem"],
  journalism: ["journalism", "writing"],
  student_government: ["civics", "leadership"],
  work: ["work"],
  faith: ["faith"],
  tutoring: ["mentoring", "education"],
  environment: ["environment"],
  health: ["medicine"],
  other: [],
};

/** Words in free text (activity names, majors, interests) that point at a concept. */
const KEYWORDS: [RegExp, ConceptId[]][] = [
  [/\b(invest|finance|financial|stock|banking)/i, ["financial_literacy", "business", "economics"]],
  [/\b(business|marketing|accounting|management)/i, ["business"]],
  [/\b(econ)/i, ["economics"]],
  [/\b(startup|entrepreneur|founded|founder|small business)/i, ["entrepreneurship"]],
  [/\b(debate|forensics|speech|model un|mun|mock trial)/i, ["debate", "public_speaking"]],
  [/\b(volunteer|service|nonprofit|charity)/i, ["service"]],
  [/\b(food bank|food pantry|hunger|meal)/i, ["hunger", "service"]],
  [/\b(tutor|mentor|teach|coach)/i, ["mentoring"]],
  [/\b(children|kids|youth)/i, ["mentoring", "service"]],
  [/\b(robot|engineer)/i, ["engineering"]],
  [/\b(computer|coding|programming|software|cs\b|data science|ai\b)/i, ["computer_science"]],
  [/\b(math|statistics)/i, ["mathematics"]],
  [/\b(biology|chemistry|physics|science)/i, ["science"]],
  [/\b(research|lab\b|science fair)/i, ["research"]],
  [/\b(medicine|pre-?med|nursing|health|doctor)/i, ["medicine"]],
  [/\b(environment|climate|sustainab|conservation)/i, ["environment"]],
  [/\b(newspaper|journalism|yearbook|reporter)/i, ["journalism"]],
  [/\b(writing|poetry|creative writing|english|literature)/i, ["writing"]],
  [/\b(history)/i, ["history"]],
  [/\b(political|government|law|policy|student council)/i, ["civics"]],
  [/\b(art|design|painting|photography|film)/i, ["arts"]],
  [/\b(music|band|orchestra|choir|piano|violin)/i, ["music"]],
  [/\b(education|teaching)/i, ["education"]],
  [/\b(tennis|soccer|basketball|football|swim|track|baseball|volleyball|golf|sport)/i, ["athletics"]],
  [/\b(church|faith|ministry|youth group)/i, ["faith"]],
];

export function conceptsInText(text: string): ConceptId[] {
  const out = new Set<ConceptId>();
  for (const [re, cs] of KEYWORDS) if (re.test(text)) cs.forEach((c) => out.add(c));
  return [...out];
}

/** Why a student has a concept: shown to them in match explanations. */
export interface ConceptEvidence {
  concept: ConceptId;
  weight: number;
  because: string;
}

/**
 * Collects the student's concepts with evidence, then spreads one hop through
 * the graph with reduced weight. The strongest evidence per concept wins.
 */
export function profileConcepts(p: StudentProfile): Map<ConceptId, ConceptEvidence> {
  const direct: ConceptEvidence[] = [];
  const add = (concept: ConceptId, weight: number, because: string) => direct.push({ concept, weight, because });

  for (const a of p.activities) {
    const years = a.years ?? 1;
    const depth = Math.min(1, 0.6 + 0.1 * years) + (a.competitive && a.competitive !== "none" && a.competitive !== "local" ? 0.1 : 0);
    for (const c of CATEGORY_CONCEPTS[a.category]) add(c, Math.min(1, depth), a.name);
    for (const c of conceptsInText(`${a.name} ${a.role ?? ""} ${a.details ?? ""}`)) add(c, Math.min(1, depth) * 0.9, a.name);
    if (a.leadership || a.founded || /president|captain|founder|lead|chair|director/i.test(a.role ?? "")) add("leadership", 0.9, a.role ? `${a.role}, ${a.name}` : a.founded ? `Started ${a.name}` : `Leadership in ${a.name}`);
    if (a.founded) add("entrepreneurship", 0.6, `Started ${a.name}`);
    if (a.category === "work") add("character", 0.3, a.name);
  }
  for (const m of p.majors) for (const c of conceptsInText(m)) add(c, 0.8, `Interest in studying ${m}`);
  for (const i of p.interests) for (const c of conceptsInText(i)) add(c, 0.6, `Interest in ${i}`);
  if (p.gpa && p.gpa.value / p.gpa.scale >= 0.875) add("academic_excellence", 0.8, `GPA ${p.gpa.value.toFixed(2)} on a ${p.gpa.scale}.0 scale`);
  if (p.financialNeed === "yes") add("financial_need", 1, "You said financial need applies");
  if (p.firstGeneration) add("first_generation", 1, "You said you'd be first in your family to attend college");
  if (p.schoolKind === "homeschool") add("homeschool", 1, "Homeschooled");

  const best = new Map<ConceptId, ConceptEvidence>();
  const keep = (e: ConceptEvidence) => {
    const cur = best.get(e.concept);
    if (!cur || e.weight > cur.weight) best.set(e.concept, e);
  };
  direct.forEach(keep);
  for (const e of [...best.values()]) {
    for (const [rel, strength] of Object.entries(RELATED[e.concept] ?? {}) as [ConceptId, number][]) {
      keep({ concept: rel, weight: e.weight * strength * 0.7, because: `${e.because} (related: ${CONCEPTS[e.concept]})` });
    }
  }
  return best;
}
