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
