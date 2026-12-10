/**
 * Re-verification of the shared catalog: records whose deadline is near, whose
 * last check is old, or whose link may have broken are fetched again (bypassing
 * the fetch cache) and re-validated against the page as it reads today.
 */
import { daysUntil } from "@/lib/scholarships/freshness";
import type { Scholarship } from "@/lib/scholarships/schema";
import { extractPrograms, fetchOfficialPage, ResearchError, type ResearchClient } from "./anthropic";
import { ResearchBudget } from "./budget";
import type { ResearchConfig } from "./config";
import type { CatalogStore } from "./store";
import { validateExtraction } from "./validate";

export function dueForReverify(s: Scholarship, cfg: ResearchConfig, today = new Date()): boolean {
  const v = s.verification;
  if (!v || v.method !== "official_page_fetch") return false;
  const age = -daysUntil(v.checkedAt.slice(0, 10), today);
  if (age >= cfg.reverifyDays) return true;
  if (s.deadline.date) {
    const left = daysUntil(s.deadline.date, today);
    // Deadlines inside three weeks are re-checked weekly; past deadlines once, to record closure.
    if (left >= 0 && left <= 21 && age >= 7) return true;
    if (left < 0 && v.status !== "closed") return true;
  }
  return v.flags.includes("broken_link") && age >= 7;
}

export interface ReverifyResult {
  checked: number;
  refreshed: number;
  closed: number;
  broken: number;
  missing: number;
  skipped: number;
  costUSD: number;
  calls: number;
}

export async function reverifyCatalog(
  client: ResearchClient,
  cfg: ResearchConfig,
  store: CatalogStore,
  signal: AbortSignal,
  today = new Date(),
): Promise<ReverifyResult> {
  const budget = new ResearchBudget(cfg.modes.standard);
  const all = await store.list();
  const due = all.filter((s) => dueForReverify(s, cfg, today));
  const out: ReverifyResult = { checked: 0, refreshed: 0, closed: 0, broken: 0, missing: 0, skipped: 0, costUSD: 0, calls: 0 };
  const nowIso = today.toISOString();
  const mark = (s: Scholarship, status: "closed" | "unverified", flag: string): Scholarship => ({
    ...s,
    verification: { ...s.verification!, status, checkedAt: nowIso, flags: [...new Set([...s.verification!.flags, flag])].slice(0, 20) },
  });

  // Group by page so a list page is fetched once for all its programs.
  const byUrl = new Map<string, Scholarship[]>();
  for (const s of due) byUrl.set(s.url, [...(byUrl.get(s.url) ?? []), s]);

  for (const [url, records] of byUrl) {
    if (signal.aborted || budget.stopped) {
      out.skipped += records.length;
      continue;
    }
    try {
      const page = await fetchOfficialPage(client, cfg, url, budget, signal, { fresh: true });
      out.checked += records.length;
      if ("error" in page) {
        if (page.error === "budget") {
          out.skipped += records.length;
          continue;
        }
        if (page.error === "url_not_accessible") {
          out.broken += records.length;
          await store.upsert(records.map((r) => mark(r, "unverified", "broken_link")));
        }
        continue;
      }
      const x = await extractPrograms(client, cfg, page, budget, signal);
      if (!x) continue;
      const v = validateExtraction(x, { officialUrl: url, pageText: page.text, retrievedAt: page.retrievedAt, today });
      const updates: Scholarship[] = [];
      for (const r of records) {
        const fresh = v.records.find((n) => n.id === r.id);
        const closed = v.rejected.find((n) => n.reason === "closed" && n.name.toLowerCase() === r.name.toLowerCase());
        if (fresh) {
          updates.push({ ...fresh, verification: { ...fresh.verification!, foundBy: r.verification?.foundBy, reviewedAt: r.verification?.reviewedAt } });
          out.refreshed++;
        } else if (closed) {
          updates.push(mark(r, "closed", "closed_on_recheck"));
          out.closed++;
        } else {
          updates.push(mark(r, "unverified", "not_found_on_recheck"));
          out.missing++;
        }
      }
      await store.upsert(updates);
    } catch (e) {
      if (e instanceof ResearchError && e.code === "aborted") break;
      out.skipped += records.length;
    }
  }
  out.costUSD = budget.snapshot().costUSD;
  out.calls = budget.snapshot().calls;
  return out;
}
