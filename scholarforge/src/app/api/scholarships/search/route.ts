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
import { dailySpendUSD } from "@/lib/research/budget";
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
  research: z.object({ mode: z.enum(["standard", "deep"]).default("standard") }).optional(),
  /** Which documents the student already has, for ranking only. */
  materials: z.object({ resume: z.boolean().optional(), transcript: z.boolean().optional() }).default({}),
});

/**
 * Streams discovery progress as newline-delimited JSON. Catalog results come
 * first; live research (when permitted) then streams real activity and partial
 * results. Each event corresponds to work the server is actually doing.
 */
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
      try {
        // Decide up front whether live research will run, so results are only marked partial when it will.
        let unavailable: { reason: string; message: string } | null = null;
        let mode: "standard" | "deep" = "standard";
        if (research) {
          const access = researchAccess(cfg, { founder, requested: research.mode });
          if (!access.allowed) unavailable = { reason: access.reason, message: UNAVAILABLE_TEXT[access.reason] };
          else {
            mode = access.mode;
            // Spending protections: per-client session limit and the daily emergency cutoff.
            const perHour = founder ? Math.max(cfg.sessionsPerHour, 20) : cfg.sessionsPerHour;
            const sessions = limit(`research:${founder ? "founder" : ip}`, perHour, 60 * 60_000);
            const spent = Math.max(dailySpendUSD(), await store.spentTodayUSD().catch(() => 0));
            if (!sessions.ok) unavailable = { reason: "rate_limited", message: "You've run several live searches recently. Try again later; verified results are below." };
            else if (spent >= cfg.dailyCostLimitUSD) unavailable = { reason: "daily_limit", message: "Live research has reached today's limit. Results come from the verified catalog." };
          }
        }
        const live = Boolean(research) && !unavailable;
        const base = await runDiscovery(profile, providers, emit, req.signal, new Date(), { materials, partial: live });
        if (!research) return;
        if (unavailable) {
          emit({ type: "research_unavailable", ...unavailable });
          return;
        }

        const report = await runResearch({
          profile,
          mode,
          cfg,
          client: createResearchClient(),
          store,
          baseRecords: base.records,
          baseMeta: { sourcesSearched: providers.length + 1, sourcesFailed: base.sourcesFailed },
          emit,
          signal: req.signal,
          rank: { materials },
        });
        await store
          .recordUsage({
            at: new Date().toISOString(),
            mode: report.mode,
            founder,
            searches: report.usage.searches,
            fetches: report.usage.fetches,
            inputTokens: report.usage.inputTokens,
            outputTokens: report.usage.outputTokens,
            costUSD: report.usage.costUSD,
            stopped: report.stopped,
            verified: report.counts.verified,
          })
          .catch(() => {});
        console.info("research session", { mode: report.mode, founder, ...report.counts, costUSD: report.usage.costUSD, stopped: report.stopped });
        emit({
          type: "research_done",
          summary: {
            verified: report.counts.verified + report.counts.browseOnly,
            candidates: report.counts.candidates,
            stopped: report.stopped,
            failed: report.tasks.length > 0 && report.tasks.every((t) => t.status !== "done"),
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
