import { z } from "zod";
import {
  catalogProvider,
  curatedProvider,
  researchCatalogProvider,
  runDiscovery,
  type DiscoveryEvent,
} from "@/lib/scholarships/providers";
import { studentProfileSchema } from "@/lib/scholarships/schema";
import { createResearchClient } from "@/lib/research/anthropic";
import { DENY_TEXT, getSpendGuard, type Reservation } from "@/lib/ai/spend";
import { readResearchConfig, researchAccess, UNAVAILABLE_TEXT } from "@/lib/research/config";
import { runResearch } from "@/lib/research/engine";
import { getCatalogStore } from "@/lib/research/store";
import { isFounder } from "@/lib/server/founder";
import { clientIp, limit, tooMany } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Live research streams for up to a few minutes; the session's own timeout is shorter.
export const maxDuration = 300;

const bodySchema = z.object({
  profile: studentProfileSchema,
  // Records the student curated themselves; validated again inside the pipeline.
  curated: z.array(z.unknown()).max(300).default([]),
  /** Ask for live research after the catalog results. The server decides whether it runs. */
  research: z
    .object({
      mode: z.enum(["standard", "deep"]).default("standard"),
      /** Founder testing: search topics again even if researched recently. Ignored for everyone else. */
      fresh: z.boolean().optional(),
    })
    .optional(),
  /** Which documents the student already has, for ranking only. */
  materials: z.object({ resume: z.boolean().optional(), transcript: z.boolean().optional() }).default({}),
});

/**
 * Streams discovery progress as newline-delimited JSON. Catalog results come
 * first; live research (when permitted) then streams real activity and partial
 * results. Each event corresponds to work the server is actually doing.
 *
 * Catalog first: paid live research only runs when the verified catalog
 * leaves a meaningful gap, the visitor and the site are inside their session
 * limits, and the spend guard can reserve the session's worst-case cost.
 * Otherwise the student gets the catalog results and an honest note.
 */
/** Smallest reservation worth starting a session for: a couple of searches and page checks. */
const MIN_SESSION_USD = 0.08;

function budgetText(reason: keyof typeof DENY_TEXT) {
  return { reason, message: `${DENY_TEXT[reason]} Live research is paused, and your matches come from the verified catalog.` };
}

/** Aggregate count only: whether this discovery made paid AI calls. No profile data. */
function recordServed(store: ReturnType<typeof getCatalogStore>, event: "served_with_research" | "served_catalog_only") {
  store.addFunnel(new Date().toISOString().slice(0, 10), event, "server").catch(() => {});
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const rl = limit(`search:${ip}`, 20, 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter);
  if (Number(req.headers.get("content-length") || 0) > 1_500_000) return Response.json({ error: "Request too large." }, { status: 413 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "The profile couldn't be read.", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });

  const { profile, curated, research, materials } = parsed.data;
  const cfg = readResearchConfig();
  const store = getCatalogStore(cfg.catalogFile);
  const founder = await isFounder();
  const providers = [
    catalogProvider,
    researchCatalogProvider(() => store.list()),
    ...(curated.length ? [curatedProvider(curated)] : []),
  ];

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const emit = (e: DiscoveryEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          open = false;
        }
      };
      const guard = await getSpendGuard();
      // A reservation not yet settled when the stream ends (an unexpected error) is released here.
      let held: Reservation | null = null;
      try {
        // Decide up front (without counting anything) whether live research may run, so results are only marked partial when it might.
        let unavailable: { reason: string; message: string } | null = null;
        let mode: "standard" | "deep" = "standard";
        if (research) {
          const access = researchAccess(cfg, { founder, requested: research.mode });
          if (!access.allowed) unavailable = { reason: access.reason, message: UNAVAILABLE_TEXT[access.reason] };
          else {
            mode = access.mode;
            const st = await guard.status();
            if (st.limits.emergencyStop) unavailable = { reason: "emergency_stop", message: UNAVAILABLE_TEXT.emergency_stop };
            else if (st.remainingUSD < MIN_SESSION_USD) unavailable = budgetText(st.monthUSD >= st.limits.monthlyBudgetUSD ? "monthly_budget" : "daily_budget");
          }
        }
        const base = await runDiscovery(profile, providers, emit, req.signal, new Date(), { materials, partial: Boolean(research) && !unavailable });
        const fresh = founder && Boolean(research?.fresh);
        if (research && !unavailable && mode === "standard" && !fresh && cfg.skipWhenMatches > 0 && base.recommendations.length >= cfg.skipWhenMatches) {
          unavailable = {
            reason: "catalog_sufficient",
            message: `${base.recommendations.length === 1 ? "Your match comes" : `Your ${base.recommendations.length} matches come`} from programs already verified on official pages, so no new web search was needed.`,
          };
        }
        if (research && !unavailable) {
          // Spending protections: per-visitor and site-wide session limits, counted only when research would actually start.
          const who = founder ? "founder" : ip;
          const perHour = founder ? Math.max(cfg.sessionsPerHour, 20) : cfg.sessionsPerHour;
          const perDay = founder ? Math.max(cfg.sessionsPerUserPerDay, 50) : cfg.sessionsPerUserPerDay;
          if (!limit(`research:h:${who}`, perHour, 60 * 60_000).ok || !limit(`research:d:${who}`, perDay, 86_400_000).ok)
            unavailable = { reason: "rate_limited", message: "You've run the live searches available for now. Your verified matches are below; try again tomorrow." };
          else if (!founder && !limit("research:global", cfg.globalSessionsPerDay, 86_400_000).ok)
            unavailable = { reason: "global_limit", message: "Live research has reached today's limit. Your matches come from the verified catalog." };
        }
        let reservation: Reservation | null = null;
        if (research && !unavailable) {
          const lim = cfg.modes[mode];
          reservation = held = await guard.reserve("research", lim.maxCostUSD, { minUSD: MIN_SESSION_USD, calls: lim.maxSearches + lim.maxFetches * 2 + 2 });
          if (!reservation.ok) unavailable = budgetText(reservation.reason);
        }
        if (!research || unavailable) recordServed(store, "served_catalog_only");
        if (!research) return;
        if (unavailable || !reservation?.ok) {
          emit({ type: "research_unavailable", ...(unavailable ?? budgetText("daily_budget")) });
          return;
        }

        // The session may spend at most what the guard reserved for it.
        const sessionCfg = { ...cfg, modes: { ...cfg.modes, [mode]: { ...cfg.modes[mode], maxCostUSD: Math.min(cfg.modes[mode].maxCostUSD, reservation.usd) } } };
        const report = await runResearch({
          profile,
          mode,
          cfg: sessionCfg,
          fresh,
          client: createResearchClient(),
          store,
          baseRecords: base.records,
          baseMeta: { sourcesSearched: providers.length + 1, sourcesFailed: base.sourcesFailed },
          emit,
          signal: req.signal,
          rank: { materials },
        });
        held = null;
        // Served without paid research when every topic was already covered and no API call was made.
        recordServed(store, report.usage.calls > 0 ? "served_with_research" : "served_catalog_only");
        await guard.settle(reservation, "research", {
          costUSD: report.usage.costUSD,
          calls: report.usage.calls,
          mode: report.mode,
          founder,
          searches: report.usage.searches,
          fetches: report.usage.fetches,
          inputTokens: report.usage.inputTokens,
          outputTokens: report.usage.outputTokens,
          stopped: report.stopped,
          verified: report.counts.verified + report.counts.browseOnly,
        });
        console.info("research session", { mode: report.mode, founder, ...report.counts, costUSD: report.usage.costUSD, stopped: report.stopped });
        const attempted = report.tasks.filter((t) => t.status !== "reused");
        emit({
          type: "research_done",
          summary: {
            verified: report.counts.verified + report.counts.browseOnly,
            candidates: report.counts.candidates,
            stopped: report.stopped,
            failed: attempted.length > 0 && attempted.every((t) => t.status !== "done"),
            topicsReused: report.counts.topicsReused,
            topicsSearched: attempted.filter((t) => t.status === "done").length,
          },
          // The detailed report (queries, sources, costs) is for the founder only.
          report: founder ? report : undefined,
        });
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError") && !req.signal.aborted) {
          console.error("Discovery failed", e);
          emit({ type: "error", message: "The search failed. Try again." } as unknown as DiscoveryEvent);
        }
      } finally {
        if (held) await guard.settle(held, "research", { costUSD: 0, calls: 0 });
        open = false;
        try {
          controller.close();
        } catch {
          /* already closed by a disconnect */
        }
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
