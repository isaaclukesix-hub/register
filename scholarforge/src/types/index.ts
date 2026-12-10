/**
 * Core domain types for ScholarForge.
 * These shapes are shared by the editors, the document renderers, the PDF
 * service and the persistence layer (local storage or Supabase).
 */

export type ID = string;

/* ------------------------------------------------------------------ */
/* Grading                                                             */
/* ------------------------------------------------------------------ */

export type CourseLevel =
  | "standard"
  | "college_prep"
  | "honors"
  | "ap"
  | "ib"
  | "dual_enrollment";

export const COURSE_LEVELS: { value: CourseLevel; label: string; short: string }[] = [
  { value: "standard", label: "Standard", short: "" },
  { value: "college_prep", label: "College Preparatory", short: "CP" },
  { value: "honors", label: "Honors", short: "H" },
  { value: "ap", label: "Advanced Placement", short: "AP" },
  { value: "ib", label: "International Baccalaureate", short: "IB" },
  { value: "dual_enrollment", label: "Dual Enrollment", short: "DE" },
];

export interface GradeScaleEntry {
  /** Letter or label shown on the transcript, e.g. "A-". */
  letter: string;
  /** Unweighted quality points, e.g. 3.7. */
  points: number;
  /** Lowest numeric percentage that maps to this letter (inclusive). */
  minPercent: number;
}

export type IncompleteHandling = "exclude" | "count_as_zero";
export type PassFailHandling = "exclude" | "fail_counts_as_zero";

export interface GradingPolicy {
  scaleId: string;
  scaleName: string;
  scale: GradeScaleEntry[];
  /** Extra quality points added for each level when computing weighted GPA. */
  weights: Record<CourseLevel, number>;
  /** Optional ceiling for weighted course points, e.g. 5.0. Null = no cap. */
  weightedCap: number | null;
  /** Weighting only applies to courses with a passing grade (points > 0). */
  weightFailingGrades: boolean;
  incompleteHandling: IncompleteHandling;
  passFailHandling: PassFailHandling;
  /** Whether in-progress courses are included in GPA (they never earn credits). */
  includeInProgress: boolean;
  /** Number of decimals to display. Calculations are never rounded midway. */
  precision: 2 | 3;
}

/* ------------------------------------------------------------------ */
/* Transcripts                                                         */
/* ------------------------------------------------------------------ */

export type SchoolType =
  | "homeschool"
  | "public"
  | "private"
  | "charter"
  | "co_op"
  | "online"
  | "other";

export const SCHOOL_TYPES: { value: SchoolType; label: string }[] = [
  { value: "homeschool", label: "Homeschool" },
  { value: "public", label: "Public school" },
  { value: "private", label: "Private school" },
  { value: "charter", label: "Charter school" },
  { value: "co_op", label: "Co-op" },
  { value: "online", label: "Online / virtual school" },
  { value: "other", label: "Other" },
];

export type TermKind =
  | "grade_9"
  | "grade_10"
  | "grade_11"
  | "grade_12"
  | "summer"
  | "dual_enrollment"
  | "other";

export const TERM_KINDS: { value: TermKind; label: string }[] = [
  { value: "grade_9", label: "Ninth grade" },
  { value: "grade_10", label: "Tenth grade" },
  { value: "grade_11", label: "Eleventh grade" },
  { value: "grade_12", label: "Twelfth grade" },
  { value: "summer", label: "Summer courses" },
  { value: "dual_enrollment", label: "Dual enrollment" },
  { value: "other", label: "Additional year" },
];

export interface AcademicTerm {
  id: ID;
  kind: TermKind;
  label: string;
  /** e.g. "2023–2024" */
  schoolYear: string;
}

export type Semester = "full_year" | "fall" | "spring" | "summer" | "semester_1" | "semester_2";

export const SEMESTERS: { value: Semester; label: string }[] = [
  { value: "full_year", label: "Full year" },
  { value: "fall", label: "Fall" },
  { value: "spring", label: "Spring" },
  { value: "semester_1", label: "Semester 1" },
  { value: "semester_2", label: "Semester 2" },
  { value: "summer", label: "Summer" },
];

export type CourseStatus = "completed" | "in_progress" | "incomplete" | "withdrawn" | "pass" | "fail";

export const SUBJECTS = [
  "English",
  "Mathematics",
  "Science",
  "Social Studies",
  "World Languages",
  "Fine Arts",
  "Physical Education",
  "Health",
  "Computer Science",
  "Career & Technical",
  "Elective",
] as const;
export type Subject = (typeof SUBJECTS)[number] | string;

export interface Course {
  id: ID;
  termId: ID;
  name: string;
  subject: Subject;
  /** Letter grade (matching the scale) or a numeric percentage as text. */
  grade: string;
  status: CourseStatus;
  creditsAttempted: number;
  creditsEarned: number;
  level: CourseLevel;
  semester: Semester;
  institution?: string;
  notes?: string;
}

export interface TestScore {
  id: ID;
  name: string;
  score: string;
  date: string;
  detail?: string;
}

export interface Honor {
  id: ID;
  title: string;
  year: string;
}

export interface GraduationRequirement {
  id: ID;
  subject: Subject;
  required: number;
}

export type TranscriptIssuer = "student_prepared" | "parent_administrator" | "school_issued";

export const ISSUERS: { value: TranscriptIssuer; label: string; footnote: string }[] = [
  {
    value: "student_prepared",
    label: "Student-prepared record",
    footnote: "Prepared by the student for reference. This is not an official school transcript.",
  },
  {
    value: "parent_administrator",
    label: "Parent / administrator issued",
    footnote:
      "Issued by the school administrator named above. The administrator is responsible for the accuracy of this record.",
  },
  {
    value: "school_issued",
    label: "School-issued copy",
    footnote: "Reproduced from school records. Contact the school to verify or request an official copy.",
  },
];

export interface TranscriptStudent {
  fullName: string;
  graduationYear: string;
  studentId?: string;
  dateOfBirth?: string;
  address?: string;
  email?: string;
  phone?: string;
}

export interface TranscriptSchool {
  name: string;
  type: SchoolType;
  address?: string;
  phone?: string;
  email?: string;
  ceebCode?: string;
  administratorName?: string;
  administratorTitle?: string;
}

export interface TranscriptVisibility {
  studentId: boolean;
  dateOfBirth: boolean;
  studentAddress: boolean;
  studentContact: boolean;
  schoolContact: boolean;
  gradingScale: boolean;
  signature: boolean;
  annualGpa: boolean;
  creditSummary: boolean;
  testScores: boolean;
  honors: boolean;
  requirements: boolean;
  courseLevelColumn: boolean;
  logo: boolean;
}

export interface DocumentAppearance {
  templateId: TemplateId;
  accent: string;
  /** Multiplier applied to the template's base font size. */
  fontScale: number;
  /** Page margins in inches. */
  margin: number;
}

export interface Transcript {
  id: ID;
  title: string;
  status: "draft" | "final";
  issuer: TranscriptIssuer;
  student: TranscriptStudent;
  school: TranscriptSchool;
  terms: AcademicTerm[];
  courses: Course[];
  policy: GradingPolicy;
  testScores: TestScore[];
  honors: Honor[];
  requirements: GraduationRequirement[];
  appearance: DocumentAppearance;
  visibility: TranscriptVisibility;
  logoDataUrl?: string;
  signatureLines: { id: ID; label: string }[];
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Achievements                                                        */
/* ------------------------------------------------------------------ */

export type AchievementCategory =
  | "activity"
  | "leadership"
  | "volunteer"
  | "employment"
  | "internship"
  | "athletics"
  | "project"
  | "award"
  | "certification"
  | "competition"
  | "publication"
  | "skill"
  | "language";

export const ACHIEVEMENT_CATEGORIES: { value: AchievementCategory; label: string; group: "experience" | "recognition" }[] = [
  { value: "activity", label: "Extracurricular activity", group: "experience" },
  { value: "leadership", label: "Leadership", group: "experience" },
  { value: "volunteer", label: "Volunteer service", group: "experience" },
  { value: "employment", label: "Employment", group: "experience" },
  { value: "internship", label: "Internship", group: "experience" },
  { value: "athletics", label: "Athletics", group: "experience" },
  { value: "project", label: "Personal project", group: "recognition" },
  { value: "award", label: "Award or honor", group: "recognition" },
  { value: "certification", label: "Certification", group: "recognition" },
  { value: "competition", label: "Competition result", group: "recognition" },
  { value: "publication", label: "Publication", group: "recognition" },
  { value: "skill", label: "Skill", group: "recognition" },
  { value: "language", label: "Language", group: "recognition" },
];

export interface Achievement {
  id: ID;
  title: string;
  category: AchievementCategory;
  organization?: string;
  position?: string;
  startDate?: string;
  endDate?: string;
  current?: boolean;
  hoursPerWeek?: number;
  weeksPerYear?: number;
  totalHours?: number;
  description?: string;
  bullets: string[];
  link?: string;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Résumés                                                             */
/* ------------------------------------------------------------------ */

export type ResumeSectionType =
  | "summary"
  | "education"
  | "academic"
  | "leadership"
  | "activities"
  | "employment"
  | "internships"
  | "volunteer"
  | "awards"
  | "certifications"
  | "skills"
  | "languages"
  | "projects"
  | "athletics"
  | "publications";

export const RESUME_SECTION_TYPES: {
  value: ResumeSectionType;
  label: string;
  kind: "text" | "entries" | "list";
  achievementCategories: AchievementCategory[];
}[] = [
  { value: "summary", label: "Professional Summary", kind: "text", achievementCategories: [] },
  { value: "education", label: "Education", kind: "entries", achievementCategories: [] },
  { value: "academic", label: "Academic Accomplishments", kind: "entries", achievementCategories: ["award", "competition"] },
  { value: "leadership", label: "Leadership", kind: "entries", achievementCategories: ["leadership"] },
  { value: "activities", label: "Extracurricular Activities", kind: "entries", achievementCategories: ["activity"] },
  { value: "employment", label: "Employment", kind: "entries", achievementCategories: ["employment"] },
  { value: "internships", label: "Internships", kind: "entries", achievementCategories: ["internship"] },
  { value: "volunteer", label: "Volunteer Experience", kind: "entries", achievementCategories: ["volunteer"] },
  { value: "awards", label: "Awards & Honors", kind: "entries", achievementCategories: ["award", "competition"] },
  { value: "certifications", label: "Certifications", kind: "entries", achievementCategories: ["certification"] },
  { value: "skills", label: "Skills", kind: "list", achievementCategories: ["skill"] },
  { value: "languages", label: "Languages", kind: "list", achievementCategories: ["language"] },
  { value: "projects", label: "Personal Projects", kind: "entries", achievementCategories: ["project"] },
  { value: "athletics", label: "Athletics", kind: "entries", achievementCategories: ["athletics"] },
  { value: "publications", label: "Publications", kind: "entries", achievementCategories: ["publication"] },
];

export interface ResumeEntry {
  id: ID;
  title: string;
  organization?: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  current?: boolean;
  detail?: string;
  bullets: string[];
  /** Set when the entry was imported from the achievement profile. */
  achievementId?: ID;
}

export interface ResumeSection {
  id: ID;
  type: ResumeSectionType;
  title: string;
  visible: boolean;
  /** Used by the summary section. */
  text?: string;
  entries: ResumeEntry[];
}

export type ResumePurpose = "college" | "scholarship" | "job" | "internship" | "leadership" | "general";

export const RESUME_PURPOSES: { value: ResumePurpose; label: string }[] = [
  { value: "college", label: "College applications" },
  { value: "scholarship", label: "Scholarship applications" },
  { value: "job", label: "Job applications" },
  { value: "internship", label: "Internship applications" },
  { value: "leadership", label: "Leadership opportunities" },
  { value: "general", label: "General purpose" },
];

export interface ResumeContact {
  fullName: string;
  email?: string;
  phone?: string;
  location?: string;
  website?: string;
  linkedin?: string;
}

export interface Resume {
  id: ID;
  title: string;
  purpose: ResumePurpose;
  contact: ResumeContact;
  contactVisibility: { email: boolean; phone: boolean; location: boolean; website: boolean; linkedin: boolean };
  sections: ResumeSection[];
  appearance: DocumentAppearance & {
    fontFamily: "serif" | "sans";
    lineHeight: number;
    onePage: boolean;
    /** Computed shrink factor applied when one-page mode is on. */
    fitScale?: number;
  };
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Templates, profile, workspace                                       */
/* ------------------------------------------------------------------ */

export type TemplateId = "academic-classic" | "modern-scholar" | "executive" | "minimal" | "collegiate" | "traditional";

export interface Goal {
  id: ID;
  title: string;
  dueDate?: string;
  done: boolean;
}

export interface Profile {
  fullName: string;
  preferredName?: string;
  email?: string;
  graduationYear?: string;
  schoolName?: string;
  schoolType?: SchoolType;
  primaryTranscriptId?: ID;
}

export interface DocumentVersion {
  id: ID;
  documentId: ID;
  documentType: "transcript" | "resume";
  label: string;
  snapshot: Transcript | Resume;
  createdAt: string;
}

export interface ActivityEvent {
  id: ID;
  message: string;
  href?: string;
  createdAt: string;
}

export interface Workspace {
  version: 1;
  profile: Profile;
  transcripts: Transcript[];
  resumes: Resume[];
  achievements: Achievement[];
  goals: Goal[];
  versions: DocumentVersion[];
  activity: ActivityEvent[];
  /** Scholarship profile, saved scholarships, applications and feedback. */
  discovery?: import("@/lib/scholarships/schema").DiscoveryState;
}
