/**
 * Application checklists. Items from the official requirements are marked
 * "official"; preparation steps ScholarForge suggests are marked "suggested" so
 * the two are never confused.
 */
import type { Application, ChecklistItem, Scholarship } from "./schema";
import { daysUntil } from "./freshness";

function minusDays(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/** Lead time in days before the deadline for each kind of preparation. */
const LEAD: Partial<Record<ChecklistItem["kind"], number>> = { recommendation: 28, essay: 14, transcript: 14, financial_aid_form: 21, project: 30, portfolio: 30, video: 14 };

export function buildChecklist(s: Scholarship, today = new Date()): ChecklistItem[] {
  const due = s.deadline.date;
  const items: ChecklistItem[] = s.requirements.map((r, i) => ({
    id: `official-${i}`,
    label: r.detail ? `${r.label}: ${r.detail}` : r.label,
    source: "official",
    kind: r.kind,
    done: false,
    dueDate: due && LEAD[r.kind] && daysUntil(minusDays(due, LEAD[r.kind]!), today) > 0 ? minusDays(due, LEAD[r.kind]!) : due ?? undefined,
  }));
  const suggested: Omit<ChecklistItem, "id">[] = [
    { label: "Confirm eligibility and the current deadline on the official page", source: "suggested", kind: "prep", done: false },
  ];
  if (s.eligibility.other.length) suggested.push({ label: "Check the conditions listed under “to confirm”", source: "suggested", kind: "prep", done: false });
  if (s.requirements.some((r) => r.kind === "recommendation")) suggested.push({ label: "Choose recommenders and ask at least four weeks ahead", source: "suggested", kind: "prep", done: false, dueDate: due ? minusDays(due, 35) : undefined });
  if (s.requirements.some((r) => r.kind === "essay")) suggested.push({ label: "Outline the essay from experiences in your profile", source: "suggested", kind: "prep", done: false });
  suggested.push({ label: "Proofread everything and submit a few days early", source: "suggested", kind: "prep", done: false, dueDate: due ? minusDays(due, 3) : undefined });
  return [...items, ...suggested.map((x, i) => ({ ...x, id: `suggested-${i}` }))];
}

/* ---------------- Application state machine ---------------- */

const TRANSITIONS: Record<Application["status"], Application["status"][]> = {
  saved: ["planning", "withdrawn"],
  planning: ["in_progress", "withdrawn", "saved"],
  in_progress: ["submitted", "planning", "withdrawn"],
  submitted: ["awarded", "not_awarded", "in_progress"],
  awarded: [],
  not_awarded: [],
  withdrawn: ["planning"],
};
export function canTransition(from: Application["status"], to: Application["status"]): boolean {
  return TRANSITIONS[from].includes(to);
}
export function transition(a: Application, to: Application["status"], now = new Date().toISOString()): Application {
  if (!canTransition(a.status, to)) throw new Error(`Cannot move an application from ${a.status} to ${to}.`);
  return { ...a, status: to, updatedAt: now };
}
export function progress(a: Application): { done: number; total: number } {
  const official = a.checklist.filter((c) => c.source === "official");
  const list = official.length ? official : a.checklist;
  return { done: list.filter((c) => c.done).length, total: list.length };
}

export function newApplication(s: Scholarship, id: string, now = new Date()): Application {
  const iso = now.toISOString();
  return {
    id, scholarshipId: s.id, scholarship: s, status: "planning", checklist: buildChecklist(s, now), notes: "",
    essays: s.requirements.filter((r) => r.kind === "essay").map((r, i) => ({ id: `essay-${i}`, prompt: r.detail ?? r.label, draft: "" })),
    recommenders: [], createdAt: iso, updatedAt: iso,
  };
}

/** "What should I work on next": open official items, soonest due first. */
export function nextTasks(apps: Application[], limit = 5) {
  return apps
    .filter((a) => a.status === "planning" || a.status === "in_progress")
    .flatMap((a) => a.checklist.filter((c) => !c.done).map((c) => ({ app: a, item: c })))
    .sort((x, y) => (x.item.dueDate ?? x.app.scholarship.deadline.date ?? "9999").localeCompare(y.item.dueDate ?? y.app.scholarship.deadline.date ?? "9999") || (x.item.source === "official" ? -1 : 1))
    .slice(0, limit);
}

/* ---------------- Readiness: what the student already has ---------------- */

export type ReadinessState = "ready" | "available" | "in_progress" | "missing" | "outside";
export interface ReadinessItem {
  kind: ChecklistItem["kind"];
  label: string;
  state: ReadinessState;
  note: string;
}

/**
 * For each official requirement, whether ScholarForge already covers it
 * (a linked résumé, a drafted essay), could cover it (a document exists but
 * isn't linked), or it must come from elsewhere. Suggestions only: the
 * official page decides what counts.
 */
export function readiness(a: Application, have: { resumes: number; transcripts: number }): ReadinessItem[] {
  return a.scholarship.requirements.map((r) => {
    const base = { kind: r.kind, label: r.label };
    switch (r.kind) {
      case "resume":
        return a.resumeId
          ? { ...base, state: "ready", note: "Résumé linked. Review it against this program before you submit." }
          : have.resumes
            ? { ...base, state: "available", note: "You have a résumé in ScholarForge. Link it below." }
            : { ...base, state: "missing", note: "Create a résumé from your information." };
      case "transcript":
        return a.transcriptId
          ? { ...base, state: "ready", note: "Transcript linked. If they require an official transcript, request it from your school or homeschool program." }
          : have.transcripts
            ? { ...base, state: "available", note: "You have a transcript in ScholarForge. Link it below." }
            : { ...base, state: "missing", note: "Build a transcript, or request an official one from your school." };
      case "essay": {
        const drafted = a.essays.some((e) => e.draft.trim().split(/\s+/).length >= 50);
        return drafted ? { ...base, state: "in_progress", note: "A draft is started below." } : { ...base, state: "missing", note: "Start a draft below from experiences in your profile." };
      }
      case "recommendation": {
        const confirmed = a.recommenders.filter((x) => x.status === "confirmed" || x.status === "submitted").length;
        return confirmed ? { ...base, state: "in_progress", note: `${confirmed} recommender${confirmed === 1 ? "" : "s"} confirmed.` } : { ...base, state: "outside", note: "Ask a teacher, coach or mentor early." };
      }
      case "financial_aid_form":
        return { ...base, state: "outside", note: "Comes from the aid form itself (for example the FAFSA or CSS Profile)." };
      case "test_scores":
        return { ...base, state: "outside", note: "Send or report scores as the program directs." };
      default:
        return { ...base, state: "outside", note: "Prepare this as the official page describes." };
    }
  });
}
