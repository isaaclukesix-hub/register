/**
 * Rule-based document checks. They run locally, need no AI service, and only
 * report what is verifiably true about the document.
 */
import type { Resume, ResumeSectionType, Transcript } from "@/types";
import { RESUME_SECTION_TYPES } from "@/types";
import { computeGpa, evaluateCourse } from "@/lib/gpa/engine";

export interface ReviewIssue {
  level: "error" | "warning" | "suggestion";
  message: string;
  /** Editor area that resolves the issue. */
  area?: string;
}

export function reviewTranscript(t: Transcript): ReviewIssue[] {
  const out: ReviewIssue[] = [];
  if (!t.student.fullName.trim()) out.push({ level: "error", message: "Student name is missing.", area: "details" });
  if (!t.school.name.trim()) out.push({ level: "error", message: "School name is missing.", area: "details" });
  if (!/^\d{4}$/.test(t.student.graduationYear)) out.push({ level: "warning", message: "Graduation year is missing or not a four-digit year.", area: "details" });
  if (t.courses.length === 0) out.push({ level: "error", message: "No courses have been added yet.", area: "courses" });

  const unnamed = t.courses.filter((c) => !c.name.trim()).length;
  if (unnamed) out.push({ level: "error", message: `${unnamed} course${unnamed > 1 ? "s have" : " has"} no name.`, area: "courses" });

  const unrecognized = t.courses.filter((c) => evaluateCourse(c, t.policy).reason === "unrecognized_grade");
  if (unrecognized.length)
    out.push({
      level: "warning",
      message: `${unrecognized.length} grade${unrecognized.length > 1 ? "s are" : " is"} missing or not on the active scale (${unrecognized
        .slice(0, 3)
        .map((c) => c.name || "untitled")
        .join(", ")}${unrecognized.length > 3 ? "…" : ""}).`,
      area: "courses",
    });

  const overEarned = t.courses.filter((c) => c.creditsEarned > c.creditsAttempted);
  if (overEarned.length) out.push({ level: "warning", message: `${overEarned.length} course${overEarned.length > 1 ? "s show" : " shows"} more credits earned than attempted.`, area: "courses" });

  const failedWithCredit = t.courses.filter((c) => c.status === "completed" && evaluateCourse(c, t.policy).unweightedPoints === 0 && evaluateCourse(c, t.policy).included && c.creditsEarned > 0);
  if (failedWithCredit.length) out.push({ level: "warning", message: "A failing grade is recorded with credits earned. Check whether credit was actually awarded.", area: "courses" });

  const emptyTerms = t.terms.filter((term) => !t.courses.some((c) => c.termId === term.id) && !["grade_12"].includes(term.kind));
  if (emptyTerms.length && t.courses.length) out.push({ level: "suggestion", message: `${emptyTerms.map((x) => x.label).join(", ")} ${emptyTerms.length > 1 ? "have" : "has"} no courses.`, area: "courses" });

  const de = t.courses.filter((c) => c.level === "dual_enrollment" && !c.institution);
  if (de.length) out.push({ level: "suggestion", message: "Name the college for dual enrollment courses (course menu › Institution & notes).", area: "courses" });

  if (t.issuer === "parent_administrator" && !t.school.administratorName) out.push({ level: "warning", message: "Add the administrator's name, since this record is administrator-issued.", area: "details" });
  if (!t.visibility.gradingScale) out.push({ level: "suggestion", message: "The grading scale is hidden. Readers interpret GPA more accurately when the policy is shown.", area: "design" });
  if (t.status === "draft" && t.courses.length > 0) out.push({ level: "suggestion", message: "This transcript is marked Draft, and the label prints on exports. Mark it Final when it is complete.", area: "details" });

  const g = computeGpa(t.courses, t.policy);
  if (g.unweighted !== null && g.unweighted > 4.0 + 1e-9 && t.policy.scale.every((e) => e.points <= 4)) {
    out.push({ level: "error", message: "Unweighted GPA exceeds 4.0, which suggests a scale error.", area: "grading" });
  }
  return out;
}

const WEAK_STARTS = /^(helped|worked|did|was|were|responsible for|in charge of|participated in|involved in|assisted|tried)\b/i;
const RECOMMENDED: Record<Resume["purpose"], ResumeSectionType[]> = {
  college: ["education", "activities", "leadership", "volunteer", "awards"],
  scholarship: ["education", "awards", "volunteer", "leadership"],
  job: ["employment", "education", "skills"],
  internship: ["education", "projects", "skills"],
  leadership: ["leadership", "activities", "volunteer"],
  general: ["education", "skills"],
};

export function reviewResume(r: Resume, pages?: number): ReviewIssue[] {
  const out: ReviewIssue[] = [];
  if (!r.contact.fullName.trim()) out.push({ level: "error", message: "Your name is missing from the header.", area: "contact" });
  if (!(r.contact.email && r.contactVisibility.email)) out.push({ level: "warning", message: "Add a visible email address so readers can contact you.", area: "contact" });

  const visible = r.sections.filter((s) => s.visible);
  for (const type of RECOMMENDED[r.purpose]) {
    const s = r.sections.find((x) => x.type === type);
    const label = RESUME_SECTION_TYPES.find((d) => d.value === type)?.label;
    if (!s || !s.visible || (s.entries.length === 0 && !s.text?.trim()))
      out.push({ level: "suggestion", message: `${label} is usually expected for this purpose. Add it if you have relevant experience.`, area: "sections" });
  }

  for (const s of visible) {
    for (const e of s.entries) {
      if (!e.title.trim()) out.push({ level: "error", message: `An entry in ${s.title} has no title.`, area: "sections" });
      for (const b of e.bullets) {
        const words = b.trim().split(/\s+/).filter(Boolean).length;
        if (words > 32) out.push({ level: "suggestion", message: `A bullet in “${e.title || s.title}” is ${words} words. Aim for under 25.`, area: "sections" });
        if (WEAK_STARTS.test(b.trim())) out.push({ level: "suggestion", message: `“${b.trim().slice(0, 48)}…” starts with a weak verb. Lead with a specific action.`, area: "sections" });
      }
      const kind = RESUME_SECTION_TYPES.find((d) => d.value === s.type)?.kind;
      if (kind === "entries" && s.type !== "education" && e.bullets.filter((b) => b.trim()).length === 0 && !e.detail)
        out.push({ level: "suggestion", message: `“${e.title || "Untitled"}” has no description. One line about what you did helps readers.`, area: "sections" });
    }
  }
  const summary = r.sections.find((s) => s.type === "summary");
  if (summary?.visible && (summary.text ?? "").split(/\s+/).length > 70) out.push({ level: "suggestion", message: "The summary is long. Two or three sentences work best.", area: "sections" });
  if (pages && pages > 1 && !r.appearance.onePage) out.push({ level: "suggestion", message: `The résumé runs ${pages} pages. Most high school résumés fit on one; turn on one-page fitting or trim entries.`, area: "design" });
  return out;
}
