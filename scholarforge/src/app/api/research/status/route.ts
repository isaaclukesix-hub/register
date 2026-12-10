import { getSpendGuard } from "@/lib/ai/spend";
import { readResearchConfig, researchAccess } from "@/lib/research/config";
import { getCatalogStore } from "@/lib/research/store";
import { isFounder } from "@/lib/server/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Research configuration and spend, for the founder's testing page. Never includes keys. */
export async function GET() {
  if (!(await isFounder())) return Response.json({ error: "Not found" }, { status: 404 });
  const cfg = readResearchConfig();
  const store = getCatalogStore(cfg.catalogFile);
  const [records, spend] = await Promise.all([store.list().catch(() => []), getSpendGuard().then((g) => g.status())]);
  return Response.json({
    enabled: cfg.enabled,
    apiKeyPresent: cfg.apiKeyPresent,
    publicAccess: cfg.publicAccess,
    emergencyStop: cfg.emergencyStop,
    access: researchAccess(cfg, { founder: true, requested: "deep" }),
    researchModel: cfg.researchModel,
    extractionModel: cfg.extractionModel,
    modes: cfg.modes,
    spend: {
      todayUSD: spend.todayUSD,
      monthUSD: spend.monthUSD,
      inflightUSD: spend.inflightUSD,
      remainingUSD: spend.remainingUSD,
      todayCalls: spend.todayCalls,
      monthCalls: spend.monthCalls,
      dailyBudgetUSD: spend.limits.dailyBudgetUSD,
      monthlyBudgetUSD: spend.limits.monthlyBudgetUSD,
      maxRequestsPerDay: spend.limits.maxRequestsPerDay,
      emergencyStop: spend.limits.emergencyStop,
    },
    coverageDays: cfg.coverageDays,
    skipWhenMatches: cfg.skipWhenMatches,
    sessionsPerUserPerDay: cfg.sessionsPerUserPerDay,
    globalSessionsPerDay: cfg.globalSessionsPerDay,
    reverifyDays: cfg.reverifyDays,
    store: store.kind,
    catalogSize: records.length,
  });
}
