/** Display helpers. Never fill in missing values: say they're not stated. */
import type { Scholarship } from "./schema";
import { daysUntil, type DeadlineState } from "./freshness";

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export function awardLabel(s: Scholarship): string {
  const { minUSD, maxUSD, text } = s.award;
  if (minUSD != null && maxUSD != null) return minUSD === maxUSD ? usd(maxUSD) : `${usd(minUSD)}–${usd(maxUSD)}`;
  if (maxUSD != null) return `Up to ${usd(maxUSD)}`;
  if (minUSD != null) return `From ${usd(minUSD)}`;
  return text ?? "Amount not stated";
}

export function deadlineLabel(s: Scholarship, state: DeadlineState, today = new Date()): string {
  if (state === "rolling") return "Rolling deadline";
  if (!s.deadline.date) return s.deadline.text ? s.deadline.text : "Deadline not stated";
  const d = new Date(`${s.deadline.date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const left = daysUntil(s.deadline.date, today);
  return left < 0 ? `Closed ${d}` : left === 0 ? `Due today` : left <= 21 ? `${d} · ${left} day${left === 1 ? "" : "s"} left` : d;
}

export function checkedLabel(s: Scholarship): string {
  const latest = s.sources.map((x) => x.checkedAt).sort().at(-1);
  return latest ? new Date(`${latest}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "never";
}

/** Plain-language verification status for a record, or null for person-checked records. */
export function verificationLabel(s: Scholarship): { text: string; tone: "ok" | "info" | "warn" } | null {
  const v = s.verification;
  if (!v) return null;
  switch (v.status) {
    case "open_verified":
      return { text: "Open · confirmed on official page", tone: "ok" };
    case "upcoming_verified":
      return { text: v.opensDate ? `Opens ${new Date(`${v.opensDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })} · confirmed` : "Upcoming · confirmed", tone: "ok" };
    case "needs_info":
      return { text: "Deadline confirmed · eligibility details to check", tone: "info" };
    case "deadline_unconfirmed":
      return { text: "Real program · current deadline not confirmed", tone: "warn" };
    case "closed":
      return { text: "Closed", tone: "warn" };
    default:
      return { text: "Could not be verified", tone: "warn" };
  }
}

/** Plain-language explanations for validation flags. */
export const FLAG_TEXT: Record<string, string> = {
  amount_unconfirmed: "The award amount couldn't be confirmed on the page.",
  amount_implausible: "The award amount looked implausible and was left out.",
  deadline_unconfirmed: "A deadline was mentioned, but the exact date couldn't be confirmed on the page.",
  inconsistent_dates: "The page's dates conflict, so they were left out.",
  deadline_far_future: "The stated deadline was unusually far away and was left out.",
  earlier_academic_year: "The page describes an earlier award year; this year's details may differ.",
  suspicious_application_link: "An application link pointed to an unrelated site and was left out.",
  page_says_closed: "The page says this cycle is closed or archived.",
};
export function flagText(flag: string): string {
  if (flag.startsWith("eligibility_unconfirmed:")) return `Some eligibility rules (${flag.split(":")[1].replace(/,/g, ", ")}) couldn't be confirmed on the page.`;
  return FLAG_TEXT[flag] ?? flag;
}
