import { z } from "zod";

/** Writing actions that operate on one piece of text (a bullet, description or summary). */
export const TEXT_ACTIONS = [
  { value: "improve", label: "Improve", hint: "Tighten wording and make the impact clearer." },
  { value: "action_verbs", label: "Stronger verbs", hint: "Lead with specific action verbs." },
  { value: "shorten", label: "Shorten", hint: "Say the same thing in fewer words." },
  { value: "clarity", label: "Clarify", hint: "Make it easier to read at a glance." },
  { value: "rewrite", label: "Rewrite", hint: "Restructure the sentence while keeping every fact." },
] as const;
export type TextAction = (typeof TEXT_ACTIONS)[number]["value"];

export const textRequestSchema = z.object({
  action: z.enum(["improve", "action_verbs", "shorten", "clarity", "rewrite"]),
  text: z.string().trim().min(2).max(1500),
  /** Non-identifying context such as "Volunteer Experience" or "Robotics Club". */
  context: z.string().max(200).optional(),
});

export const reviewRequestSchema = z.object({
  action: z.literal("review"),
  purpose: z.string().max(60),
  /** Section titles with entry titles and bullets. Contact details are never sent. */
  outline: z.string().min(1).max(12000),
});

export const discoverRequestSchema = z.object({
  action: z.literal("discover"),
  focus: z.string().max(120).optional(),
  /** Titles of what the student already listed, to avoid redundant questions. */
  known: z.array(z.string().max(120)).max(60).default([]),
});

export const aiRequestSchema = z.discriminatedUnion("action", [
  textRequestSchema.extend({ action: z.literal("improve") }),
  textRequestSchema.extend({ action: z.literal("action_verbs") }),
  textRequestSchema.extend({ action: z.literal("shorten") }),
  textRequestSchema.extend({ action: z.literal("clarity") }),
  textRequestSchema.extend({ action: z.literal("rewrite") }),
  reviewRequestSchema,
  discoverRequestSchema,
]);
export type AiRequest = z.infer<typeof aiRequestSchema>;

export const textResultSchema = z.object({
  suggestions: z
    .array(
      z.object({
        text: z.string().describe("The revised text. Uses only facts present in the original."),
        rationale: z.string().describe("One short sentence on what changed and why."),
      }),
    )
    .describe("Two or three alternative revisions."),
  needsInfo: z.array(z.string()).describe("Questions to ask the student when a stronger version would need facts the original lacks. Empty if none."),
});
export type TextResult = z.infer<typeof textResultSchema>;

export const reviewResultSchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(["missing_section", "organization", "clarity", "consistency"]),
      message: z.string().describe("A specific, actionable suggestion in one or two sentences."),
    }),
  ),
});
export type ReviewResult = z.infer<typeof reviewResultSchema>;

export const discoverResultSchema = z.object({
  questions: z.array(
    z.object({
      question: z.string(),
      category: z.enum(["activity", "leadership", "volunteer", "employment", "internship", "athletics", "project", "award", "certification", "competition", "publication", "skill", "language"]),
    }),
  ),
});
export type DiscoverResult = z.infer<typeof discoverResultSchema>;
