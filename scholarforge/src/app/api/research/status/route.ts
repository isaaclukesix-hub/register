import { dailySpendUSD } from "@/lib/research/budget";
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
  const [records, spent] = await Promise.all([store.list().catch(() => []), store.spentTodayUSD().catch(() => 0)]);
  return Response.json({
    enabled: cfg.enabled,
    apiKeyPresent: cfg.apiKeyPresent,
    publicAccess: cfg.publicAccess,
    emergencyStop: cfg.emergencyStop,
    access: researchAccess(cfg, { founder: true, requested: "deep" }),
    researchModel: cfg.researchModel,
    extractionModel: cfg.extractionModel,
    modes: cfg.modes,
    dailyCostLimitUSD: cfg.dailyCostLimitUSD,
    spentTodayUSD: Math.round(Math.max(spent, dailySpendUSD()) * 10_000) / 10_000,
    reverifyDays: cfg.reverifyDays,
    store: store.kind,
    catalogSize: records.length,
  });
}
