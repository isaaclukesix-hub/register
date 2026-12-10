import { getSpendGuard } from "@/lib/ai/spend";
import { summarizeFunnel } from "@/lib/analytics/events";
import { readResearchConfig } from "@/lib/research/config";
import { getCatalogStore } from "@/lib/research/store";
import { isFounder } from "@/lib/server/founder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY = 86_400_000;

/**
 * The founder's private operating dashboard: AI requests and spend, catalog
 * growth, how often matches were served without paid research, and the
 * aggregate conversion funnel. Contains counts only; no student records.
 */
export async function GET(req: Request) {
  if (!(await isFounder())) return Response.json({ error: "Not found" }, { status: 404 });
  const days = Math.min(90, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 30));
  const cfg = readResearchConfig();
  const store = getCatalogStore(cfg.catalogFile);
  const now = Date.now();
  const monthStart = `${new Date(now).toISOString().slice(0, 7)}-01T00:00:00.000Z`;
  const since = new Date(now - days * DAY).toISOString();
  const [guard, usageMonth, usageRange, records, funnelRows] = await Promise.all([
    getSpendGuard().then((g) => g.status()),
    store.usageSince(monthStart).catch(() => []),
    store.usageSince(since).catch(() => []),
    store.list().catch(() => []),
    store.funnelSince(since.slice(0, 10)).catch(() => []),
  ]);

  const byKind: Record<string, { calls: number; costUSD: number; rows: number }> = {};
  for (const u of usageMonth) {
    const k = u.kind ?? "research";
    byKind[k] ??= { calls: 0, costUSD: 0, rows: 0 };
    byKind[k].calls += u.calls ?? 0;
    byKind[k].costUSD += u.costUSD;
    byKind[k].rows++;
  }
  const sessions = usageRange.filter((u) => (u.kind ?? "research") === "research");
  const sessionCost = sessions.reduce((n, u) => n + u.costUSD, 0);
  const verifiedLive = sessions.reduce((n, u) => n + u.verified, 0);

  const firstSeen = (iso?: string) => (iso ? Date.parse(iso) : NaN);
  const active = records.filter((r) => r.verification && r.verification.status !== "closed" && r.verification.status !== "unverified");
  const newSince = (ms: number) => records.filter((r) => firstSeen(r.verification?.firstVerifiedAt ?? r.verification?.checkedAt) >= now - ms).length;
  const round = (n: number) => Math.round(n * 10_000) / 10_000;

  return Response.json(
    {
      days,
      ai: {
        month: guard.month,
        monthUSD: guard.monthUSD,
        todayUSD: guard.todayUSD,
        monthCalls: guard.monthCalls,
        todayCalls: guard.todayCalls,
        inflightUSD: guard.inflightUSD,
        remainingUSD: guard.remainingUSD,
        monthlyBudgetUSD: guard.limits.monthlyBudgetUSD,
        dailyBudgetUSD: guard.limits.dailyBudgetUSD,
        maxRequestsPerDay: guard.limits.maxRequestsPerDay,
        emergencyStop: guard.limits.emergencyStop,
        byKind: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, { ...v, costUSD: round(v.costUSD) }])),
      },
      research: {
        sessions: sessions.length,
        costUSD: round(sessionCost),
        avgCostPerSessionUSD: sessions.length ? round(sessionCost / sessions.length) : null,
        verifiedFound: verifiedLive,
        costPerVerifiedUSD: verifiedLive ? round(sessionCost / verifiedLive) : null,
      },
      catalog: {
        size: records.length,
        active: active.length,
        reviewed: records.filter((r) => r.verification?.reviewedAt).length,
        new7d: newSince(7 * DAY),
        new30d: newSince(30 * DAY),
      },
      funnel: summarizeFunnel(funnelRows, days),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
