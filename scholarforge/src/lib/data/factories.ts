import type {
  AcademicTerm,
  Achievement,
  AchievementCategory,
  Course,
  Resume,
  ResumeEntry,
  ResumePurpose,
  ResumeSection,
  ResumeSectionType,
  TermKind,
  Transcript,
  TranscriptVisibility,
  Workspace,
} from "@/types";
import { RESUME_SECTION_TYPES, TERM_KINDS } from "@/types";
import { defaultPolicy } from "@/lib/gpa/scales";
import { getTemplate } from "@/lib/documents/templates";
import { nowIso, uid } from "@/lib/utils";

export function emptyWorkspace(): Workspace {
  return {
    version: 1,
    profile: { fullName: "" },
    transcripts: [],
    resumes: [],
    achievements: [],
    goals: [],
    versions: [],
    activity: [],
  };
}

export function schoolYearFor(graduationYear: number, kind: TermKind): string {
  const offset: Partial<Record<TermKind, number>> = { grade_9: 4, grade_10: 3, grade_11: 2, grade_12: 1 };
  const o = offset[kind];
  if (!o || !Number.isFinite(graduationYear)) return "";
  const start = graduationYear - o;
  return `${start}–${start + 1}`;
}

export function newTerm(kind: TermKind, graduationYear?: number): AcademicTerm {
  const label = TERM_KINDS.find((k) => k.value === kind)?.label ?? "Additional year";
  return { id: uid(), kind, label, schoolYear: graduationYear ? schoolYearFor(graduationYear, kind) : "" };
}

export function newCourse(termId: string, partial: Partial<Course> = {}): Course {
  return {
    id: uid(),
    termId,
    name: "",
    subject: "English",
    grade: "",
    status: "completed",
    creditsAttempted: 1,
    creditsEarned: 1,
    level: "standard",
    semester: "full_year",
    ...partial,
  };
}

export const DEFAULT_VISIBILITY: TranscriptVisibility = {
  studentId: false,
  dateOfBirth: false,
  studentAddress: false,
  studentContact: false,
  schoolContact: true,
  gradingScale: true,
  signature: true,
  annualGpa: true,
  creditSummary: true,
  testScores: true,
  honors: true,
  requirements: false,
  courseLevelColumn: true,
  logo: true,
};

export function newTranscript(input: { title?: string; studentName?: string; graduationYear?: string; schoolName?: string } = {}): Transcript {
  const gy = Number(input.graduationYear);
  const terms = (["grade_9", "grade_10", "grade_11", "grade_12"] as TermKind[]).map((k) =>
    newTerm(k, Number.isFinite(gy) && gy > 1900 ? gy : undefined),
  );
  const template = getTemplate("academic-classic");
  const ts = nowIso();
  return {
    id: uid(),
    title: input.title || "High School Transcript",
    status: "draft",
    issuer: "student_prepared",
    student: { fullName: input.studentName ?? "", graduationYear: input.graduationYear ?? "" },
    school: { name: input.schoolName ?? "", type: "homeschool" },
    terms,
    courses: [],
    policy: defaultPolicy(),
    testScores: [],
    honors: [],
    requirements: [
      { id: uid(), subject: "English", required: 4 },
      { id: uid(), subject: "Mathematics", required: 4 },
      { id: uid(), subject: "Science", required: 3 },
      { id: uid(), subject: "Social Studies", required: 3 },
      { id: uid(), subject: "World Languages", required: 2 },
      { id: uid(), subject: "Fine Arts", required: 1 },
      { id: uid(), subject: "Physical Education", required: 1 },
    ],
    appearance: { templateId: template.id, accent: template.defaultAccent, fontScale: 1, margin: 0.6 },
    visibility: { ...DEFAULT_VISIBILITY },
    signatureLines: [{ id: uid(), label: "School Administrator" }],
    createdAt: ts,
    updatedAt: ts,
  };
}

export function newSection(type: ResumeSectionType): ResumeSection {
  const def = RESUME_SECTION_TYPES.find((s) => s.value === type)!;
  return { id: uid(), type, title: def.label, visible: true, text: type === "summary" ? "" : undefined, entries: [] };
}

export function newEntry(partial: Partial<ResumeEntry> = {}): ResumeEntry {
  return { id: uid(), title: "", bullets: [], ...partial };
}

const PURPOSE_SECTIONS: Record<ResumePurpose, ResumeSectionType[]> = {
  college: ["summary", "education", "academic", "leadership", "activities", "volunteer", "awards", "skills"],
  scholarship: ["summary", "education", "awards", "leadership", "volunteer", "activities", "skills"],
  job: ["summary", "employment", "education", "volunteer", "skills", "certifications"],
  internship: ["summary", "education", "projects", "employment", "skills", "certifications"],
  leadership: ["summary", "leadership", "activities", "volunteer", "education", "awards"],
  general: ["summary", "education", "activities", "employment", "volunteer", "awards", "skills"],
};

export function newResume(input: { title?: string; purpose?: ResumePurpose; fullName?: string; email?: string } = {}): Resume {
  const purpose = input.purpose ?? "college";
  const template = getTemplate(purpose === "job" ? "minimal" : "modern-scholar");
  const ts = nowIso();
  return {
    id: uid(),
    title: input.title || "Résumé",
    purpose,
    contact: { fullName: input.fullName ?? "", email: input.email },
    contactVisibility: { email: true, phone: true, location: true, website: true, linkedin: true },
    sections: PURPOSE_SECTIONS[purpose].map(newSection),
    appearance: {
      templateId: template.id,
      accent: template.defaultAccent,
      fontScale: 1,
      margin: 0.6,
      fontFamily: template.bodyFont === "inter" ? "sans" : "serif",
      lineHeight: 1.35,
      onePage: true,
    },
    createdAt: ts,
    updatedAt: ts,
  };
}

export function newAchievement(category: AchievementCategory = "activity", partial: Partial<Achievement> = {}): Achievement {
  const ts = nowIso();
  return { id: uid(), title: "", category, bullets: [], createdAt: ts, updatedAt: ts, ...partial };
}

/** Converts an achievement into a résumé entry without inventing any details. */
export function achievementToEntry(a: Achievement): ResumeEntry {
  const hours =
    a.totalHours ? `${a.totalHours} hours` : a.hoursPerWeek ? `${a.hoursPerWeek} hrs/week${a.weeksPerYear ? `, ${a.weeksPerYear} wks/yr` : ""}` : undefined;
  const bullets = a.bullets.length ? [...a.bullets] : a.description ? [a.description] : [];
  return {
    id: uid(),
    title: a.position || a.title,
    organization: a.position ? a.organization || a.title : a.organization,
    startDate: a.startDate,
    endDate: a.endDate,
    current: a.current,
    detail: hours,
    bullets,
    achievementId: a.id,
  };
}
