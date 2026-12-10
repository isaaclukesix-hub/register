/**
 * Scholarship discovery domain types. Everything that crosses a trust boundary
 * (API bodies, stored records, AI output) is validated with these schemas.
 */
import { z } from "zod";

/* ---------------- Student profile ---------------- */

export const GRADE_LEVELS = ["grade_9", "grade_10", "grade_11", "grade_12", "gap_year", "college"] as const;
export const SCHOOL_KINDS = ["public", "private", "charter", "homeschool", "online", "other"] as const;
export const CITIZENSHIP = ["us_citizen", "permanent_resident", "daca", "international"] as const;
export const ACTIVITY_CATEGORIES = [
  "debate", "community_service", "entrepreneurship", "athletics", "arts", "music", "stem_research", "robotics",
  "journalism", "student_government", "work", "faith", "tutoring", "environment", "health", "other",
] as const;
export const COLLEGE_STATUS = ["considering", "applying", "applied", "admitted", "committed"] as const;

export const activitySchema = z.object({
  id: z.string().max(64),
  category: z.enum(ACTIVITY_CATEGORIES),
  name: z.string().trim().min(1).max(120),
  years: z.number().min(0).max(14).optional(),
  role: z.string().trim().max(120).optional(),
  leadership: z.boolean().optional(),
  founded: z.boolean().optional(),
  competitive: z.enum(["none", "local", "state", "national", "international"]).optional(),
  awards: z.array(z.string().trim().min(1).max(160)).max(12).optional(),
  hoursPerWeek: z.number().min(0).max(80).optional(),
  details: z.string().trim().max(600).optional(),
});
export type Activity = z.infer<typeof activitySchema>;

export const studentProfileSchema = z.object({
  graduationYear: z.number().int().min(2020).max(2040).optional(),
  gradeLevel: z.enum(GRADE_LEVELS).optional(),
  schoolKind: z.enum(SCHOOL_KINDS).optional(),
  homeschool: z
    .object({
      structure: z.enum(["parent_led", "co_op", "online_program", "umbrella_school", "hybrid"]).optional(),
      organizations: z.array(z.string().trim().max(120)).max(10).optional(),
    })
    .optional(),
  state: z.string().regex(/^[A-Z]{2}$/).optional(),
  citizenship: z.enum(CITIZENSHIP).optional(),
  gpa: z.object({ value: z.number().min(0).max(6), scale: z.number().min(4).max(6), weighted: z.boolean().optional() }).optional(),
  tests: z.object({ sat: z.number().int().min(400).max(1600).optional(), act: z.number().int().min(1).max(36).optional() }).optional(),
  collegePlan: z.enum(["four_year", "two_year", "trade", "undecided"]).optional(),
  colleges: z.array(z.object({ name: z.string().trim().min(1).max(120), status: z.enum(COLLEGE_STATUS).optional() })).max(20).default([]),
  majors: z.array(z.string().trim().min(1).max(80)).max(8).default([]),
  activities: z.array(activitySchema).max(30).default([]),
  interests: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  financialNeed: z.enum(["yes", "no", "unsure"]).optional(),
  firstGeneration: z.boolean().optional(),
  preferences: z
    .object({
      minAwardUSD: z.number().min(0).max(1_000_000).optional(),
      essays: z.enum(["fine", "fewer"]).optional(),
      renewableOnly: z.boolean().optional(),
    })
    .default({}),
});
export type StudentProfile = z.infer<typeof studentProfileSchema>;

export function emptyProfile(): StudentProfile {
  return { colleges: [], majors: [], activities: [], interests: [], preferences: {} };
}

/* ---------------- Scholarship records ---------------- */

export const REQUIREMENT_KINDS = [
  "essay", "transcript", "recommendation", "financial_aid_form", "test_scores", "resume", "project", "interview", "nomination", "video", "portfolio", "other",
] as const;

export const requirementSchema = z.object({
  kind: z.enum(REQUIREMENT_KINDS),
  label: z.string().trim().min(1).max(200),
  detail: z.string().trim().max(600).optional(),
});
export type Requirement = z.infer<typeof requirementSchema>;

export const sourceSchema = z.object({
  url: z.url().refine((u) => /^https:\/\//.test(u), "Sources must be https URLs"),
  label: z.string().trim().max(120).optional(),
  /** When a person (or a permitted integration) last checked this source. */
  checkedAt: z.iso.date(),
});

export const VERIFICATION_STATUS = ["open_verified", "upcoming_verified", "deadline_unconfirmed", "needs_info", "closed", "unverified"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUS)[number];
export const SOURCE_KINDS = ["university", "government", "community_foundation", "foundation", "professional", "nonprofit", "company", "directory", "other"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/**
 * How a record was verified against its official source. Present on records
 * found by live research; catalog and curated records were checked by a person.
 * Evidence holds short quotes from the official page (provenance), never page copy.
 */
export const verificationSchema = z.object({
  status: z.enum(VERIFICATION_STATUS),
  method: z.enum(["official_page_fetch", "curator"]),
  /** ISO timestamp of the fetch that produced this record. */
  checkedAt: z.string().max(40),
  sourceKind: z.enum(SOURCE_KINDS),
  evidence: z
    .array(z.object({ field: z.string().max(40), quote: z.string().max(300), url: z.string().max(2000) }))
    .max(30)
    .default([]),
  flags: z.array(z.string().max(80)).max(20).default([]),
  academicYear: z.string().max(20).nullable().default(null),
  opensDate: z.iso.date().nullable().default(null),
  /** Where the student applies, when the official page links somewhere other than itself. */
  applicationUrl: z.string().max(2000).nullable().default(null),
  /** The research category that surfaced it (e.g. "combination"). */
  foundBy: z.string().max(40).optional(),
  /** Set when the founder reviewed and approved the record. */
  reviewedAt: z.string().max(40).optional(),
  /** When the program first entered the shared catalog; kept across re-verification. */
  firstVerifiedAt: z.string().max(40).optional(),
});
export type Verification = z.infer<typeof verificationSchema>;

export const scholarshipSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(2).max(160),
  provider: z.string().trim().min(2).max(160),
  /** Official page where students apply or learn more. */
  url: z.url().refine((u) => /^https:\/\//.test(u), "Use the official https URL"),
  sources: z.array(sourceSchema).min(1),
  /** Who verified the record: a person curating it, or a named provider integration. */
  verifiedBy: z.enum(["curator", "provider"]),
  providerId: z.string().max(60),
  scope: z.enum(["national", "state", "university", "local"]),
  award: z.object({
    text: z.string().trim().max(200).nullable(),
    minUSD: z.number().min(0).nullable(),
    maxUSD: z.number().min(0).nullable(),
    renewable: z.boolean().nullable(),
  }),
  deadline: z.object({
    text: z.string().trim().max(200).nullable(),
    /** ISO date, only when the official source states a specific date. */
    date: z.iso.date().nullable(),
    rolling: z.boolean().default(false),
  }),
  eligibility: z.object({
    gradeLevels: z.array(z.enum(GRADE_LEVELS)).default([]),
    citizenship: z.array(z.enum(CITIZENSHIP)).default([]),
    states: z.array(z.string().regex(/^[A-Z]{2}$/)).default([]),
    universities: z.array(z.string().trim().max(120)).default([]),
    minGpa: z.object({ value: z.number().min(0).max(6), scale: z.number().min(4).max(6) }).nullable().default(null),
    financialNeed: z.enum(["required", "considered", "not_mentioned"]).default("not_mentioned"),
    /** Conditions the system cannot check automatically; shown for the student to confirm. */
    other: z.array(z.string().trim().max(240)).default([]),
  }),
  requirements: z.array(requirementSchema).default([]),
  /** Concept ids (see concepts.ts) the program emphasizes, as stated by the source. */
  focus: z.array(z.string().max(40)).default([]),
  summary: z.string().trim().max(600).optional(),
  verification: verificationSchema.optional(),
});
export type Scholarship = z.infer<typeof scholarshipSchema>;

/* ---------------- Saved items, applications, feedback ---------------- */

export const APPLICATION_STATUS = ["saved", "planning", "in_progress", "submitted", "awarded", "not_awarded", "withdrawn"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUS)[number];

export const checklistItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  source: z.enum(["official", "suggested"]),
  kind: z.enum(REQUIREMENT_KINDS).or(z.literal("prep")),
  done: z.boolean(),
  dueDate: z.string().optional(),
});
export type ChecklistItem = z.infer<typeof checklistItemSchema>;

export const applicationSchema = z.object({
  id: z.string(),
  scholarshipId: z.string(),
  /** Snapshot so the workspace still makes sense if the record later changes. */
  scholarship: scholarshipSchema,
  status: z.enum(APPLICATION_STATUS),
  checklist: z.array(checklistItemSchema),
  notes: z.string().max(20_000).default(""),
  essays: z.array(z.object({ id: z.string(), prompt: z.string().max(1000), draft: z.string().max(30_000) })).default([]),
  recommenders: z.array(z.object({ id: z.string(), name: z.string().max(120), status: z.enum(["to_ask", "asked", "confirmed", "submitted"]) })).default([]),
  resumeId: z.string().optional(),
  transcriptId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Application = z.infer<typeof applicationSchema>;

export const FEEDBACK_LABELS = ["excellent", "useful", "irrelevant", "incorrect_eligibility", "expired", "broken_link", "new_to_me", "applied", "awarded"] as const;
export type FeedbackLabel = (typeof FEEDBACK_LABELS)[number];
export const feedbackSchema = z.object({
  id: z.string(),
  scholarshipId: z.string(),
  label: z.enum(FEEDBACK_LABELS),
  note: z.string().max(1000).optional(),
  score: z.number().optional(),
  createdAt: z.string(),
});
export type Feedback = z.infer<typeof feedbackSchema>;

export const discoveryStateSchema = z.object({
  profile: studentProfileSchema,
  /** Snapshots of saved scholarships, so they display even if a source goes away. */
  saved: z.array(scholarshipSchema).default([]),
  applications: z.array(applicationSchema).default([]),
  feedback: z.array(feedbackSchema).default([]),
  /** Records the student (or founder) curated from official pages. Private to them. */
  curated: z.array(scholarshipSchema).default([]),
});
export type DiscoveryState = z.infer<typeof discoveryStateSchema>;

export function emptyDiscovery(): DiscoveryState {
  return { profile: emptyProfile(), saved: [], applications: [], feedback: [], curated: [] };
}
