import type { Achievement, Resume, Transcript } from "@/types";
import { RESUME_SECTION_TYPES } from "@/types";
import { computeGpa, formatGpa } from "@/lib/gpa/engine";
import { achievementToEntry, newEntry } from "./factories";

/**
 * Fills a new résumé's sections with records the student already entered.
 * Copies data only; nothing is generated.
 */
export function prefillResume(r: Resume, opts: { achievements?: Achievement[]; transcript?: Transcript }): Resume {
  const used = new Set<string>();
  const sections = r.sections.map((s) => {
    if (s.type === "education" && opts.transcript) {
      const t = opts.transcript;
      const g = computeGpa(t.courses, t.policy);
      const parts = [
        g.weighted !== null ? `Weighted GPA ${formatGpa(g.weighted, t.policy.precision)}` : null,
        g.unweighted !== null ? `Unweighted GPA ${formatGpa(g.unweighted, t.policy.precision)}` : null,
      ].filter(Boolean);
      const year = t.student.graduationYear;
      return {
        ...s,
        entries: [
          newEntry({
            title: t.school.name || "School name",
            organization: year ? `High School Diploma, expected ${year}` : "High School Diploma",
            location: t.school.address,
            endDate: year && /^\d{4}$/.test(year) ? `${year}-06` : undefined,
            detail: parts.length ? parts.join(" · ") : undefined,
          }),
        ],
      };
    }
    const def = RESUME_SECTION_TYPES.find((d) => d.value === s.type);
    if (!def || def.kind === "text" || !opts.achievements?.length) return s;
    const matches = opts.achievements.filter((a) => def.achievementCategories.includes(a.category) && !used.has(a.id));
    matches.forEach((a) => used.add(a.id));
    return matches.length ? { ...s, entries: [...s.entries, ...matches.map(achievementToEntry)] } : s;
  });
  return { ...r, sections };
}
