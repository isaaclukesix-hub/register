/** Deadline handling. Dates are compared as calendar days in UTC. */
import type { Scholarship } from "./schema";

export type DeadlineState = "open" | "closing_soon" | "closed" | "unknown" | "rolling";
const DAY = 86_400_000;

export function daysUntil(dateIso: string, today = new Date()): number {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((Date.parse(`${dateIso}T00:00:00Z`) - t) / DAY);
}

export function deadlineState(s: Scholarship, today = new Date()): DeadlineState {
  if (s.deadline.rolling) return "rolling";
  if (!s.deadline.date) return "unknown";
  const d = daysUntil(s.deadline.date, today);
  return d < 0 ? "closed" : d <= 21 ? "closing_soon" : "open";
}

/** Records not checked against a source within this many days are flagged as stale. */
export const STALE_AFTER_DAYS = 120;
export function isStale(s: Scholarship, today = new Date()): boolean {
  const latest = s.sources.map((x) => x.checkedAt).sort().at(-1);
  return !latest || -daysUntil(latest, today) > STALE_AFTER_DAYS;
}
