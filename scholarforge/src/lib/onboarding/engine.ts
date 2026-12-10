/**
 * Adaptive, deterministic questionnaire. Questions are data; whether each one is
 * asked depends only on the profile built so far. Follow-ups are generated per
 * activity and per college the student mentions, so nobody sees an irrelevant
 * sequence. AI is never needed to decide the next question.
 */
import { ACTIVITY_CATEGORIES, type Activity, type StudentProfile } from "@/lib/scholarships/schema";

export const STAGES = [
  { id: "academic", label: "Academic background" },
  { id: "college", label: "College plans" },
  { id: "activities", label: "Activities and achievements" },
  { id: "preferences", label: "Scholarship preferences" },
] as const;
export type StageId = (typeof STAGES)[number]["id"];

export type Option<V extends string = string> = { value: V; label: string; hint?: string };

export type Question =
  | { kind: "single"; id: string; stage: StageId; prompt: string; help?: string; optional?: boolean; options: Option[]; value: (p: StudentProfile) => string | undefined; apply: (p: StudentProfile, v: string) => StudentProfile }
  | { kind: "multi"; id: string; stage: StageId; prompt: string; help?: string; optional?: boolean; options: Option[]; value: (p: StudentProfile) => string[]; apply: (p: StudentProfile, v: string[]) => StudentProfile }
  | { kind: "year" | "gpa" | "tests" | "colleges" | "majors" | "story" | "state"; id: string; stage: StageId; prompt: string; help?: string; optional?: boolean }
  | { kind: "activity"; id: string; stage: StageId; prompt: string; help?: string; optional: true; activityId: string; category: Activity["category"] }
  | { kind: "college_status"; id: string; stage: StageId; prompt: string; help?: string; optional: true; collegeIndex: number };

export const ACTIVITY_LABELS: Record<Activity["category"], string> = {
  debate: "Speech and debate", community_service: "Community service", entrepreneurship: "Business or entrepreneurship", athletics: "Sports",
  arts: "Visual arts or film", music: "Music", stem_research: "Science or research", robotics: "Robotics or engineering", journalism: "Writing or journalism",
  student_government: "Student government", work: "A job", faith: "Faith community", tutoring: "Tutoring or mentoring", environment: "Environment",
  health: "Health or medicine", other: "Something else",
};

/** Category-specific follow-up wording, so a debater and an athlete get different questions. */
export const ACTIVITY_FOLLOW_UP: Record<Activity["category"], { prompt: string; help: string; roleLabel: string; showCompetitive: boolean; showHours: boolean }> = {
  debate: { prompt: "Tell us about speech and debate.", help: "Years competing, the level you've reached and any awards.", roleLabel: "Events or role (e.g. Lincoln-Douglas, team captain)", showCompetitive: true, showHours: false },
  community_service: { prompt: "What does your service involve?", help: "Who you help and what you're responsible for.", roleLabel: "Your responsibilities", showCompetitive: false, showHours: true },
  entrepreneurship: { prompt: "Tell us about what you've built.", help: "A business, club, initiative or independent project.", roleLabel: "Your role (e.g. founder, treasurer)", showCompetitive: false, showHours: true },
  athletics: { prompt: "Tell us about your sport.", help: "Years played, level and any leadership.", roleLabel: "Position or role (e.g. varsity captain)", showCompetitive: true, showHours: false },
  arts: { prompt: "Tell us about your art.", help: "Mediums, exhibitions or recognition.", roleLabel: "Focus or role", showCompetitive: true, showHours: false },
  music: { prompt: "Tell us about your music.", help: "Instrument or voice, ensembles, honors.", roleLabel: "Instrument, ensemble or role", showCompetitive: true, showHours: false },
  stem_research: { prompt: "Tell us about your research or science work.", help: "Projects, competitions or programs.", roleLabel: "Project or program", showCompetitive: true, showHours: false },
  robotics: { prompt: "Tell us about robotics or engineering.", help: "Team, competitions and your role.", roleLabel: "Role (e.g. build lead, programmer)", showCompetitive: true, showHours: false },
  journalism: { prompt: "Tell us about your writing.", help: "Publications, roles or awards.", roleLabel: "Role (e.g. editor, staff writer)", showCompetitive: false, showHours: false },
  student_government: { prompt: "Tell us about student government.", help: "Your position and what you worked on.", roleLabel: "Position", showCompetitive: false, showHours: false },
  work: { prompt: "Tell us about your job.", help: "Where you work and how much.", roleLabel: "Job title", showCompetitive: false, showHours: true },
  faith: { prompt: "Tell us about your faith community involvement.", help: "Roles or service, only if you'd like it considered.", roleLabel: "Role", showCompetitive: false, showHours: true },
  tutoring: { prompt: "Tell us about tutoring or mentoring.", help: "Who you work with and how often.", roleLabel: "Subject or program", showCompetitive: false, showHours: true },
  environment: { prompt: "Tell us about your environmental work.", help: "Projects, clubs or campaigns.", roleLabel: "Role", showCompetitive: false, showHours: true },
  health: { prompt: "Tell us about your health or medical involvement.", help: "Volunteering, programs or research.", roleLabel: "Role", showCompetitive: false, showHours: true },
  other: { prompt: "Tell us about this activity.", help: "What it is and your part in it.", roleLabel: "Your role", showCompetitive: false, showHours: true },
};

export const US_STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");

const base: Question[] = [
  { kind: "year", id: "graduation", stage: "academic", prompt: "When do you graduate from high school?", help: "Many scholarships are only open to certain grades." },
  {
    kind: "single", id: "school", stage: "academic", prompt: "What kind of school do you attend?", optional: true,
    options: [
      { value: "public", label: "Public" }, { value: "private", label: "Private" }, { value: "charter", label: "Charter" },
      { value: "homeschool", label: "Homeschool" }, { value: "online", label: "Online school" }, { value: "other", label: "Other" },
    ],
    value: (p) => p.schoolKind,
    apply: (p, v) => ({ ...p, schoolKind: v as StudentProfile["schoolKind"], homeschool: v === "homeschool" ? p.homeschool : undefined }),
  },
  {
    kind: "single", id: "homeschool_structure", stage: "academic", prompt: "How is your homeschool organized?", optional: true,
    help: "Some programs are run through co-ops, umbrella schools or homeschool associations.",
    options: [
      { value: "parent_led", label: "Parent-led" }, { value: "co_op", label: "Through a co-op" }, { value: "online_program", label: "An online program" },
      { value: "umbrella_school", label: "An umbrella school" }, { value: "hybrid", label: "A mix" },
    ],
    value: (p) => p.homeschool?.structure,
    apply: (p, v) => ({ ...p, homeschool: { ...p.homeschool, structure: v as NonNullable<StudentProfile["homeschool"]>["structure"] } }),
  },
  { kind: "gpa", id: "gpa", stage: "academic", prompt: "What's your GPA?", optional: true, help: "Used only to check minimum-GPA rules. Skip if you're not sure." },
  { kind: "tests", id: "tests", stage: "academic", prompt: "Any SAT or ACT scores?", optional: true, help: "Optional. A few awards use them." },
  {
    kind: "single", id: "college_plan", stage: "college", prompt: "What are you planning after high school?", optional: true,
    options: [
      { value: "four_year", label: "A four-year college" }, { value: "two_year", label: "Community college" },
      { value: "trade", label: "Trade or technical school" }, { value: "undecided", label: "Not sure yet" },
    ],
    value: (p) => p.collegePlan,
    apply: (p, v) => ({ ...p, collegePlan: v as StudentProfile["collegePlan"] }),
  },
  { kind: "colleges", id: "colleges", stage: "college", prompt: "Where are you thinking about going?", optional: true, help: "Add any schools you're considering. Some scholarships come from the colleges themselves." },
  { kind: "majors", id: "majors", stage: "college", prompt: "What are you interested in studying?", optional: true, help: "Pick a few, or type your own." },
  { kind: "story", id: "story", stage: "activities", prompt: "Tell us what you do outside class.", optional: true, help: "Write it the way you'd say it. We'll turn it into a list for you to check." },
  {
    kind: "multi", id: "activity_categories", stage: "activities", prompt: "Which of these are part of your life?", optional: true,
    help: "Pick everything that applies. We'll ask a little about each.",
    options: ACTIVITY_CATEGORIES.map((c) => ({ value: c, label: ACTIVITY_LABELS[c] })),
    value: (p) => [...new Set(p.activities.map((a) => a.category))],
    apply: (p, v) => {
      const keep = p.activities.filter((a) => v.includes(a.category));
      const added = v.filter((c) => !keep.some((a) => a.category === c)).map((c) => ({ id: `act-${c}`, category: c as Activity["category"], name: ACTIVITY_LABELS[c as Activity["category"]] }));
      return { ...p, activities: [...keep, ...added] };
    },
  },
  { kind: "state", id: "state", stage: "preferences", prompt: "Which state do you live in?", optional: true, help: "Many scholarships are for residents of one state." },
  {
    kind: "single", id: "citizenship", stage: "preferences", prompt: "What's your citizenship status?", optional: true,
    help: "Optional. Many programs set citizenship rules; we use this only to check them, and you can skip it.",
    options: [
      { value: "us_citizen", label: "U.S. citizen" }, { value: "permanent_resident", label: "Permanent resident" },
      { value: "daca", label: "DACA" }, { value: "international", label: "International student" },
    ],
    value: (p) => p.citizenship,
    apply: (p, v) => ({ ...p, citizenship: v as StudentProfile["citizenship"] }),
  },
  {
    kind: "single", id: "need", stage: "preferences", prompt: "Would financial need be part of your story?", optional: true,
    help: "Optional. Some awards are need-based. We never ask for income or documents.",
    options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }, { value: "unsure", label: "Not sure" }],
    value: (p) => p.financialNeed,
    apply: (p, v) => ({ ...p, financialNeed: v as StudentProfile["financialNeed"] }),
  },
  {
    kind: "single", id: "first_gen", stage: "preferences", prompt: "Would you be the first in your family to go to college?", optional: true,
    help: "Optional. Some programs support first-generation students.",
    options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }],
    value: (p) => (p.firstGeneration === undefined ? undefined : p.firstGeneration ? "yes" : "no"),
    apply: (p, v) => ({ ...p, firstGeneration: v === "yes" }),
  },
  {
    kind: "single", id: "essays", stage: "preferences", prompt: "How do you feel about essays?", optional: true,
    options: [{ value: "fine", label: "Happy to write them" }, { value: "fewer", label: "Prefer fewer essays" }],
    value: (p) => p.preferences.essays,
    apply: (p, v) => ({ ...p, preferences: { ...p.preferences, essays: v as "fine" | "fewer" } }),
  },
];

/** The full question list for the current profile, follow-ups included, in asking order. */
export function questionsFor(p: StudentProfile): Question[] {
  const out: Question[] = [];
  for (const q of base) {
    if (q.id === "homeschool_structure" && p.schoolKind !== "homeschool") continue;
    if (q.id === "colleges" && p.collegePlan === "trade") continue;
    out.push(q);
    if (q.id === "colleges") {
      p.colleges.forEach((c, i) =>
        out.push({ kind: "college_status", id: `college:${c.name}`, stage: "college", prompt: `Where are you with ${c.name}?`, help: "Some awards are only for admitted or committed students.", optional: true, collegeIndex: i }),
      );
    }
    if (q.id === "activity_categories") {
      for (const a of p.activities) {
        const f = ACTIVITY_FOLLOW_UP[a.category];
        out.push({ kind: "activity", id: `activity:${a.id}`, stage: "activities", prompt: a.name !== ACTIVITY_LABELS[a.category] ? `Tell us more about “${a.name}”.` : f.prompt, help: f.help, optional: true, activityId: a.id, category: a.category });
      }
    }
  }
  return out;
}

export interface FlowState {
  profile: StudentProfile;
  /** Question ids answered or skipped, in order; the last one is where "Back" goes. */
  history: string[];
}

export function nextQuestion(s: FlowState): Question | null {
  return questionsFor(s.profile).find((q) => !s.history.includes(q.id)) ?? null;
}

export function previousQuestion(s: FlowState): { question: Question | null; history: string[] } {
  const history = s.history.slice(0, -1);
  const id = s.history.at(-1);
  return { question: questionsFor(s.profile).find((q) => q.id === id) ?? null, history };
}

/** True once there's enough to produce useful results; the student may stop here. */
export function hasEnoughForResults(p: StudentProfile): boolean {
  return Boolean(p.graduationYear || p.gradeLevel) && (p.activities.length > 0 || p.majors.length > 0);
}

/** Stage progress without pretending to know how many questions remain. */
export function stageProgress(s: FlowState, current: Question | null): { stage: StageId | "results"; completedStages: StageId[] } {
  const stage = current?.stage ?? "results";
  const idx = stage === "results" ? STAGES.length : STAGES.findIndex((x) => x.id === stage);
  return { stage, completedStages: STAGES.slice(0, idx).map((x) => x.id) };
}
