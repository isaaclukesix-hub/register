/**
 * Fictional sample data used on the marketing site, in template previews and
 * as optional starter content. "Avery Morgan" and "Maple Hollow Academy" are
 * invented; any resemblance to real people or schools is coincidental.
 */
import type { Achievement, Course, Resume, Transcript, Workspace } from "@/types";
import { achievementToEntry, newAchievement, newResume, newTranscript } from "./factories";
import { uid } from "@/lib/utils";
import { computeGpa, formatGpa } from "@/lib/gpa/engine";

const FIXED_TS = "2026-11-18T15:00:00.000Z";

export function sampleTranscript(): Transcript {
  const t = newTranscript({
    title: "Official Transcript Draft",
    studentName: "Avery Morgan",
    graduationYear: "2027",
    schoolName: "Maple Hollow Academy",
  });
  t.id = "sample-transcript";
  t.issuer = "parent_administrator";
  t.school = {
    name: "Maple Hollow Academy",
    type: "homeschool",
    address: "Portland, Oregon",
    email: "records@maplehollow.example",
    administratorName: "Dana Morgan",
    administratorTitle: "Home School Administrator",
  };
  const [g9, g10, g11, g12] = t.terms;
  const c = (termId: string, name: string, subject: string, grade: string, level: Course["level"] = "standard", credits = 1, extra: Partial<Course> = {}): Course => ({
    id: uid(),
    termId,
    name,
    subject,
    grade,
    status: "completed",
    creditsAttempted: credits,
    creditsEarned: credits,
    level,
    semester: "full_year",
    ...extra,
  });
  t.courses = [
    c(g9.id, "English 9: Literature & Composition", "English", "A"),
    c(g9.id, "Algebra I", "Mathematics", "A-"),
    c(g9.id, "Biology", "Science", "B+"),
    c(g9.id, "World History", "Social Studies", "A"),
    c(g9.id, "Spanish I", "World Languages", "A"),
    c(g9.id, "Studio Art", "Fine Arts", "A", "standard", 0.5),
    c(g9.id, "Physical Education", "Physical Education", "P", "standard", 0.5),
    c(g10.id, "English 10: American Literature", "English", "A", "honors"),
    c(g10.id, "Geometry", "Mathematics", "B+", "honors"),
    c(g10.id, "Chemistry", "Science", "A-"),
    c(g10.id, "U.S. History", "Social Studies", "A"),
    c(g10.id, "Spanish II", "World Languages", "A-"),
    c(g10.id, "Introduction to Programming", "Computer Science", "A", "standard", 0.5),
    c(g11.id, "AP English Language", "English", "A-", "ap"),
    c(g11.id, "Algebra II / Trigonometry", "Mathematics", "A", "honors"),
    c(g11.id, "AP Biology", "Science", "B+", "ap"),
    c(g11.id, "Government & Economics", "Social Studies", "A"),
    c(g11.id, "Spanish III", "World Languages", "B+", "honors"),
    c(g11.id, "Statistics (MTH 243)", "Mathematics", "A", "dual_enrollment", 1, {
      institution: "Willamette Community College",
      semester: "fall",
    }),
    c(g12.id, "AP Literature & Composition", "English", "A", "ap", 1, { status: "in_progress", creditsEarned: 0 }),
    c(g12.id, "AP Calculus AB", "Mathematics", "A-", "ap", 1, { status: "in_progress", creditsEarned: 0 }),
    c(g12.id, "Physics", "Science", "A", "standard", 1, { status: "in_progress", creditsEarned: 0 }),
  ];
  t.testScores = [
    { id: uid(), name: "SAT", score: "1450", date: "2026-03", detail: "EBRW 720 · Math 730" },
    { id: uid(), name: "AP English Language", score: "5", date: "2026-05" },
  ];
  t.honors = [
    { id: uid(), title: "National Merit Commended Student", year: "2026" },
    { id: uid(), title: "Regional Science Fair, Second Place", year: "2025" },
  ];
  t.visibility.requirements = true;
  t.createdAt = FIXED_TS;
  t.updatedAt = FIXED_TS;
  return t;
}

export function sampleAchievements(): Achievement[] {
  const a = (partial: Partial<Achievement> & Pick<Achievement, "title" | "category">) => {
    const item = newAchievement(partial.category, partial);
    item.createdAt = FIXED_TS;
    item.updatedAt = FIXED_TS;
    return item;
  };
  return [
    a({
      title: "Robotics Club",
      category: "leadership",
      organization: "Maple Hollow Co-op Robotics",
      position: "Team Captain",
      startDate: "2024-09",
      current: true,
      hoursPerWeek: 6,
      weeksPerYear: 30,
      bullets: [
        "Lead a 12-member team through design, build and competition cycles",
        "Organized weekly mentoring sessions for six first-year members",
      ],
    }),
    a({
      title: "Library Literacy Program",
      category: "volunteer",
      organization: "Eastside Public Library",
      position: "Reading Tutor",
      startDate: "2023-10",
      current: true,
      totalHours: 140,
      bullets: ["Tutor elementary students in reading fluency twice a month"],
    }),
    a({
      title: "Cashier",
      category: "employment",
      organization: "Corner Market Grocery",
      position: "Part-time Cashier",
      startDate: "2025-06",
      endDate: "2026-08",
      hoursPerWeek: 12,
      bullets: ["Handled customer transactions and opening-shift inventory counts"],
    }),
    a({ title: "Regional Science Fair, Second Place", category: "competition", organization: "Regional Science & Engineering Fair", endDate: "2025-03" }),
    a({ title: "Python", category: "skill" }),
    a({ title: "Spanish (intermediate)", category: "language" }),
  ];
}

export function sampleResume(): Resume {
  const r = newResume({ title: "College Résumé", purpose: "college", fullName: "Avery Morgan", email: "avery.morgan@example.com" });
  r.id = "sample-resume";
  r.contact.location = "Portland, OR";
  r.contact.phone = "(555) 010-0199";
  const ach = sampleAchievements();
  const t = sampleTranscript();
  const gpa = computeGpa(t.courses, t.policy);
  const byCat = (cat: string) => ach.filter((x) => x.category === cat).map(achievementToEntry);
  r.sections = r.sections.map((s) => {
    switch (s.type) {
      case "summary":
        return {
          ...s,
          text: "Curious, team-minded student pursuing engineering, with experience leading a robotics team and tutoring young readers.",
        };
      case "education":
        return {
          ...s,
          entries: [
            {
              id: uid(),
              title: "High School Diploma (expected)",
              organization: "Maple Hollow Academy",
              location: "Portland, OR",
              startDate: "2023-09",
              endDate: "2027-06",
              detail: `Weighted GPA ${formatGpa(gpa.weighted)} · Unweighted GPA ${formatGpa(gpa.unweighted)}`,
              bullets: ["Coursework: AP Biology, AP English Language, Statistics (dual enrollment)"],
            },
          ],
        };
      case "leadership":
        return { ...s, entries: byCat("leadership") };
      case "volunteer":
        return { ...s, entries: byCat("volunteer") };
      case "awards":
        return { ...s, entries: [...byCat("competition"), { id: uid(), title: "National Merit Commended Student", endDate: "2026-09", bullets: [] }] };
      case "skills":
        return { ...s, entries: [{ id: uid(), title: "Python", bullets: [] }, { id: uid(), title: "CAD (Onshape)", bullets: [] }, { id: uid(), title: "Spanish (intermediate)", bullets: [] }] };
      case "activities":
        return { ...s, visible: false };
      case "academic":
        return { ...s, visible: false };
      default:
        return s;
    }
  });
  r.createdAt = FIXED_TS;
  r.updatedAt = FIXED_TS;
  return r;
}

export function sampleWorkspace(): Workspace {
  const transcript = sampleTranscript();
  transcript.id = uid();
  const resume = sampleResume();
  resume.id = uid();
  return {
    version: 1,
    profile: {
      fullName: "Avery Morgan",
      graduationYear: "2027",
      schoolName: "Maple Hollow Academy",
      schoolType: "homeschool",
      primaryTranscriptId: transcript.id,
    },
    transcripts: [transcript],
    resumes: [resume],
    achievements: sampleAchievements(),
    goals: [
      { id: uid(), title: "Finalize senior-year course list", dueDate: "2026-12-15", done: false },
      { id: uid(), title: "Request recommendation letters", dueDate: "2027-01-10", done: false },
    ],
    versions: [],
    activity: [],
  };
}
