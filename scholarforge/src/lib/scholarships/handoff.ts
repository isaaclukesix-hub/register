/** Merges what a student saved during anonymous discovery into their workspace state. */
import { z } from "zod";
import { scholarshipSchema, studentProfileSchema, type DiscoveryState, type FeedbackLabel, FEEDBACK_LABELS } from "./schema";

export const handoffSchema = z.object({
  profile: studentProfileSchema,
  saved: z.array(z.string()),
  records: z.array(scholarshipSchema),
  focusId: z.string().optional(),
});
export type Handoff = z.infer<typeof handoffSchema>;

export function applyHandoff(d: DiscoveryState, h: Handoff, feedback: Record<string, FeedbackLabel[]> = {}, now = new Date().toISOString()): DiscoveryState {
  const saved = [...d.saved];
  for (const r of h.records) if (h.saved.includes(r.id) && !saved.some((x) => x.id === r.id)) saved.push(r);
  const fb = [...d.feedback];
  for (const [id, labels] of Object.entries(feedback)) {
    for (const label of labels) {
      if (!FEEDBACK_LABELS.includes(label) || fb.some((f) => f.scholarshipId === id && f.label === label)) continue;
      fb.push({ id: `${id}:${label}`, scholarshipId: id, label, createdAt: now });
    }
  }
  return { ...d, profile: h.profile, saved, feedback: fb };
}
