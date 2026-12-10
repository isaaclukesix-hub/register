/**
 * The hybrid research engine. Runs after the catalog search has already
 * returned results, and adds programs verified live:
 *
 *   plan (planner.ts) → discover leads (Stage A) → fetch the official page and
 *   extract facts with quotes (Stage B) → validate against the page
 *   (validate.ts) → dedupe → rank → stream partial results → store verified
 *   facts in the shared catalog.
 *
 * Every activity event corresponds to a real call in progress. Budgets are
 * checked before each call; cancellation and the session timeout stop work
 * between and during calls, and whatever was verified so far is kept.
 */
import { createHash } from "node:crypto";
import { dedupe, identity } from "@/lib/scholarships/dedupe";
import { toResultEvent, type DiscoveryEvent } from "@/lib/scholarships/providers";
import { rankScholarships, type RankOptions } from "@/lib/scholarships/ranking";
import type { Scholarship, StudentProfile } from "@/lib/scholarships/schema";
import { daysUntil } from "@/lib/scholarships/freshness";
import { discoverLeads, extractPrograms, fetchOfficialPage, ResearchError, type Lead, type ResearchClient } from "./anthropic";
import { ResearchBudget } from "./budget";
import type { ResearchConfig, ResearchMode } from "./config";
import { planResearch, type ResearchBrief, type ResearchTask } from "./planner";
import { classifySource, hostOf, urlKey } from "./sources";
import type { CatalogStore, CoverageEntry } from "./store";
import { validateExtraction, type RejectReason } from "./validate";

export interface ResearchReport {
  mode: ResearchMode;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  tasks: { id: string; label: string; category: string; status: "done" | "failed" | "skipped" | "reused"; leads: number; error?: string }[];
  searchQueries: string[];
  sourcesConsulted: { url: string; outcome: string }[];
  counts: {
    candidates: number;
    /** Topics skipped because they were researched recently; their results are already in the catalog. */
    topicsReused: number;
    reusedFromCatalog: number;
    pagesFetched: number;
    pageFetchFailures: number;
    verified: number;
    browseOnly: number;
    duplicatesRemoved: number;
    expiredRemoved: number;
    ineligibleRemoved: number;
    unverifiable: number;
    flagged: number;
    notCheckedForBudget: number;
    finalRecommendations: number;
    finalBrowse: number;
  };
  rejections: Partial<Record<RejectReason, number>>;
  usage: ReturnType<ResearchBudget["snapshot"]>;
  stopped: string | null;
  errors: string[];
  /** Ids of records this session verified, so feedback can be tied back to research. */
  verifiedIds: string[];
}

export interface RunResearchOptions {
  profile: StudentProfile;
  mode: ResearchMode;
  cfg: ResearchConfig;
  client: ResearchClient;
  store: CatalogStore | null;
  /** Records already shown from the catalog and curated sources. */
  baseRecords: Scholarship[];
  baseMeta: { sourcesSearched: number; sourcesFailed: number };
  emit: (e: DiscoveryEvent) => void;
  signal: AbortSignal;
  today?: Date;
  rank?: RankOptions;
  /** Minimum gap between partial result events. */
  partialIntervalMs?: number;
  /** Search topics again even if they were researched recently (founder testing). */
  fresh?: boolean;
}

/**
 * Identifies a research topic independent of who asked: the category, the
 * exact goal (university, state, field or theme, and student stage) and the
 * award year. Two students with the same topic share one search.
 */
export function coverageKey(t: ResearchTask, brief: ResearchBrief): string {
  const raw = `${t.category}|${t.goal.toLowerCase().replace(/\s+/g, " ").trim()}|${brief.academicYear ?? ""}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

/** Runs async jobs with a concurrency cap. */
async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>, signal: AbortSignal) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length && !signal.aborted) await fn(items[i++]);
  });
  await Promise.all(workers);
}

const FETCH_ERROR_TEXT: Record<string, string> = {
  url_not_accessible: "page could not be opened",
  url_not_allowed: "site does not allow automated access",
  unsupported_content_type: "unsupported file type",
  content_too_large: "page too large",
  too_many_requests: "rate limited",
  url_not_in_prior_context: "URL not permitted",
  budget: "research budget reached",
};

export async function runResearch(o: RunResearchOptions): Promise<ResearchReport> {
  const today = o.today ?? new Date();
  const started = Date.now();
  const limits = o.cfg.modes[o.mode];
  const budget = new ResearchBudget(limits);
  // Plan generously, then spend the search budget only on topics that haven't been researched recently.
  const fullPlan = planResearch(o.profile, o.mode, limits.maxSearches * 4, today);
  const reuseDays = o.fresh ? 0 : o.cfg.coverageDays;
  let covered = new Map<string, CoverageEntry>();
  const keys = new Map(fullPlan.tasks.map((t) => [t.id, coverageKey(t, fullPlan.brief)]));
  if (reuseDays > 0 && o.store) {
    try {
      covered = await o.store.getCoverage([...keys.values()]);
    } catch {
      /* without coverage data, research everything planned */
    }
  }
  const isCovered = (t: ResearchTask) => {
    const c = covered.get(keys.get(t.id)!);
    return Boolean(c && reuseDays > 0 && Date.now() - Date.parse(c.lastRunAt) <= reuseDays * 86_400_000);
  };
  const reusedTasks: ResearchTask[] = [];
  const planned: ResearchTask[] = [];
  let left = limits.maxSearches;
  for (const t of fullPlan.tasks) {
    if (left <= 0) break;
    if (isCovered(t)) {
      reusedTasks.push(t);
      continue;
    }
    planned.push(t);
    left -= t.searches;
  }
  const plan = { brief: fullPlan.brief, tasks: planned };

  // One controller for the whole session: client cancellation or the timeout stops it.
  const ctrl = new AbortController();
  const onAbort = () => {
    budget.stop("cancelled");
    ctrl.abort();
  };
  if (o.signal.aborted) onAbort();
  o.signal.addEventListener("abort", onAbort);
  const timer = setTimeout(() => {
    budget.stop("timeout");
    ctrl.abort();
  }, limits.timeoutMs);
  const signal = ctrl.signal;

  const report: ResearchReport = {
    mode: o.mode,
    startedAt: new Date(started).toISOString(),
    finishedAt: "",
    durationMs: 0,
    tasks: [],
    searchQueries: [],
    sourcesConsulted: [],
    counts: {
      candidates: 0, topicsReused: reusedTasks.length, reusedFromCatalog: 0, pagesFetched: 0, pageFetchFailures: 0, verified: 0, browseOnly: 0, duplicatesRemoved: 0,
      expiredRemoved: 0, ineligibleRemoved: 0, unverifiable: 0, flagged: 0, notCheckedForBudget: 0, finalRecommendations: 0, finalBrowse: 0,
    },
    rejections: {},
    usage: budget.snapshot(),
    stopped: null,
    errors: [],
    verifiedIds: [],
  };

  o.emit({ type: "research_start", mode: o.mode, tasks: plan.tasks.map((t) => ({ id: t.id, label: t.label, category: t.category })) });
  for (const t of reusedTasks) {
    report.tasks.push({ id: t.id, label: t.label, category: t.category, status: "reused", leads: 0 });
    o.emit({ type: "activity", id: t.id, label: t.label, status: "skipped", detail: "Researched recently; its verified results are already included" });
  }
  const coverageOut: CoverageEntry[] = [];

  // Reuse what earlier sessions verified: skip pages checked recently.
  const known = new Map<string, Scholarship>();
  try {
    for (const r of (await o.store?.list()) ?? []) known.set(urlKey(r.url), r);
  } catch (e) {
    report.errors.push(`catalog unavailable: ${(e as Error).message.slice(0, 120)}`);
  }
  const freshKnown = (url: string) => {
    const r = known.get(urlKey(url));
    const checked = r?.verification?.checkedAt ?? r?.sources[0]?.checkedAt;
    return Boolean(r && checked && -daysUntil(checked.slice(0, 10), today) <= o.cfg.reverifyDays);
  };

  let records = [...o.baseRecords];
  const sessionKeys = new Set<string>();
  const queuedUrls = new Set<string>();
  const newVerified: Scholarship[] = [];
  let lastEmit = 0;
  let pendingEmit = false;

  const emitResults = (partial: boolean) => {
    const ranked = rankScholarships(records, o.profile, today, o.rank);
    o.emit(toResultEvent(ranked, { ...o.baseMeta, totalRecords: records.length, partial }));
    lastEmit = Date.now();
    pendingEmit = false;
    return ranked;
  };
  const maybeEmit = () => {
    pendingEmit = true;
    if (Date.now() - lastEmit >= (o.partialIntervalMs ?? 1200)) emitResults(true);
  };

  // Fetch budget per task, so one broad task can't use every page check.
  const perTask = Math.max(1, Math.ceil(limits.maxFetches / Math.max(1, plan.tasks.length)) + 1);

  const verifyLead = async (lead: Lead): Promise<number> => {
    if (signal.aborted || budget.stopped) return 0;
    const key = urlKey(lead.url);
    if (queuedUrls.has(key)) return 0;
    queuedUrls.add(key);
    if (freshKnown(lead.url)) {
      report.counts.reusedFromCatalog++;
      return 0;
    }
    const host = hostOf(lead.url) ?? lead.url;
    const actId = `verify:${key}`;
    o.emit({ type: "activity", id: actId, label: `Checking the official page on ${host}`, status: "start", detail: lead.name });
    try {
      const page = await fetchOfficialPage(o.client, o.cfg, lead.url, budget, signal);
      if ("error" in page) {
        if (page.error === "budget") {
          report.counts.notCheckedForBudget++;
          o.emit({ type: "activity", id: actId, label: `Checking the official page on ${host}`, status: "skipped", detail: "Research budget reached" });
          return 0;
        }
        report.counts.pageFetchFailures++;
        report.counts.unverifiable++;
        report.sourcesConsulted.push({ url: lead.url, outcome: `fetch failed: ${page.error}` });
        o.emit({ type: "activity", id: actId, label: `Checking the official page on ${host}`, status: "failed", detail: FETCH_ERROR_TEXT[page.error] ?? "page could not be checked" });
        return 0;
      }
      report.counts.pagesFetched++;
      const extraction = await extractPrograms(o.client, o.cfg, page, budget, signal);
      if (!extraction) {
        report.counts.unverifiable++;
        report.sourcesConsulted.push({ url: page.url, outcome: "could not read page" });
        o.emit({ type: "activity", id: actId, label: `Checking the official page on ${host}`, status: "failed", detail: "page could not be read" });
        return 0;
      }
      const v = validateExtraction(extraction, { officialUrl: page.url, pageText: page.text, retrievedAt: page.retrievedAt, targetYear: plan.brief.academicYear, foundBy: lead.category, today });
      for (const r of v.rejected) {
        report.rejections[r.reason] = (report.rejections[r.reason] ?? 0) + 1;
        if (r.reason === "closed" || r.reason === "wrong_academic_year") report.counts.expiredRemoved++;
        else report.counts.unverifiable++;
      }
      let added = 0;
      for (const r of v.records) {
        // Already found in this session: a duplicate. Already in the catalog: the fresh check replaces it (dedupe keeps the newest).
        if (sessionKeys.has(identity(r))) {
          report.counts.duplicatesRemoved++;
          continue;
        }
        sessionKeys.add(identity(r));
        if (r.verification?.flags.length) report.counts.flagged++;
        if (r.verification?.status === "deadline_unconfirmed") report.counts.browseOnly++;
        else report.counts.verified++;
        report.verifiedIds.push(r.id);
        newVerified.push(r);
        records.push(r);
        added++;
      }
      records = dedupe(records);
      report.sourcesConsulted.push({ url: page.url, outcome: `${added} verified, ${v.rejected.length} rejected (${classifySource(page.url)})` });
      o.emit({
        type: "activity",
        id: actId,
        label: `Checking the official page on ${host}`,
        status: "done",
        detail: added ? `${added} program${added === 1 ? "" : "s"} confirmed` : "nothing current could be confirmed",
      });
      if (added) {
        maybeEmit();
        // Persist as we go, so cancelled sessions still grow the catalog.
        o.store?.upsert(v.records).catch((e) => report.errors.push(`catalog write: ${(e as Error).message.slice(0, 120)}`));
      }
      return added;
    } catch (e) {
      if (e instanceof ResearchError && e.code === "aborted") return 0;
      report.counts.unverifiable++;
      report.errors.push(`verify ${host}: ${(e as Error).message.slice(0, 120)}`);
      o.emit({ type: "activity", id: actId, label: `Checking the official page on ${host}`, status: "failed", detail: "the check failed" });
      return 0;
    }
  };

  const runTask = async (t: ResearchTask) => {
    if (signal.aborted || budget.stopped) {
      report.tasks.push({ id: t.id, label: t.label, category: t.category, status: "skipped", leads: 0 });
      o.emit({ type: "activity", id: t.id, label: t.label, status: "skipped", detail: budget.stopped === "cancelled" ? "Cancelled" : "Research limit reached" });
      return;
    }
    o.emit({ type: "activity", id: t.id, label: t.label, status: "start" });
    try {
      const out = await discoverLeads(o.client, o.cfg, t, plan.brief, budget, signal);
      report.searchQueries.push(...out.queries);
      if (out.errors.length) report.errors.push(...out.errors.map((x) => `${t.id}: ${x}`));
      // Leads seen in real results first; official-looking domains next.
      const leads = out.leads
        .sort((a, b) => Number(b.seenInResults) - Number(a.seenInResults) || rankKind(b.url) - rankKind(a.url))
        .slice(0, perTask);
      report.counts.candidates += out.leads.length;
      report.counts.notCheckedForBudget += out.leads.length - leads.length;
      report.tasks.push({ id: t.id, label: t.label, category: t.category, status: "done", leads: out.leads.length });
      o.emit({
        type: "activity",
        id: t.id,
        label: t.label,
        status: "done",
        detail: out.leads.length ? `${out.leads.length} possible program${out.leads.length === 1 ? "" : "s"} to check` : out.errors.length ? "search returned an error" : "no new programs found",
      });
      let verifiedHere = 0;
      for (const lead of leads) verifiedHere += await verifyLead(lead);
      // Remember the topic only when its search and checks ran to the end, so an interrupted topic is tried again next time.
      if (!signal.aborted && (!budget.stopped || leads.length === 0)) {
        coverageOut.push({ key: keys.get(t.id)!, category: t.category, label: t.label, lastRunAt: new Date().toISOString(), leads: out.leads.length, verified: verifiedHere });
      }
    } catch (e) {
      if (e instanceof ResearchError && e.code === "aborted") {
        report.tasks.push({ id: t.id, label: t.label, category: t.category, status: "skipped", leads: 0 });
        return;
      }
      const msg = e instanceof ResearchError ? e.message : "Search failed";
      report.tasks.push({ id: t.id, label: t.label, category: t.category, status: "failed", leads: 0, error: msg });
      report.errors.push(`${t.id}: ${msg}`);
      o.emit({ type: "activity", id: t.id, label: t.label, status: "failed", detail: msg });
      // Provider-wide failures stop the session rather than repeating the same error per task.
      if (e instanceof ResearchError && (e.code === "web_search_disabled" || e.code === "provider_unavailable" || e.code === "rate_limited")) budget.stop("cancelled");
    }
  };

  try {
    await pool(plan.tasks, o.cfg.concurrency, runTask, signal);
  } finally {
    clearTimeout(timer);
    o.signal.removeEventListener("abort", onAbort);
  }

  if (coverageOut.length) await o.store?.putCoverage(coverageOut).catch((e) => report.errors.push(`coverage write: ${(e as Error).message.slice(0, 120)}`));

  // Tasks never started (cancelled, timed out or over budget) are reported as skipped.
  for (const t of plan.tasks) if (!report.tasks.some((x) => x.id === t.id)) report.tasks.push({ id: t.id, label: t.label, category: t.category, status: "skipped", leads: 0 });

  const final = rankScholarships(records, o.profile, today, o.rank);
  const newIds = new Set(newVerified.map((r) => r.id));
  report.counts.ineligibleRemoved = final.excluded.filter((x) => newIds.has(x.scholarship.id) && x.reason !== "The stated deadline has passed.").length;
  report.counts.finalRecommendations = final.recommendations.length;
  report.counts.finalBrowse = final.browse.length;
  if (!o.signal.aborted && (pendingEmit || newVerified.length)) o.emit(toResultEvent(final, { ...o.baseMeta, totalRecords: records.length, partial: false }));
  report.usage = budget.snapshot();
  report.stopped = budget.stopped === "cancelled" && !o.signal.aborted && report.errors.length ? "provider_error" : budget.stopped;
  report.finishedAt = new Date().toISOString();
  report.durationMs = Date.now() - started;
  return report;
}

function rankKind(url: string): number {
  const k = classifySource(url);
  return k === "university" || k === "government" ? 3 : k === "community_foundation" || k === "foundation" || k === "professional" ? 2 : 1;
}
