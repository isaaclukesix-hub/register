import { describe, expect, it } from "vitest";
import { MemoryCatalogStore } from "@/lib/research/store";
import { SpendGuard, costFromUsage, guardedCall, readAiLimits, worstCaseUSD, type AiLimits } from "./spend";

const limits = (over: Partial<AiLimits> = {}): (() => AiLimits) => () => ({ ...readAiLimits({}), ...over });

describe("AI spend limits", () => {
  it("defaults to a $10 monthly founder-testing budget with a smaller daily share", () => {
    const l = readAiLimits({});
    expect(l.monthlyBudgetUSD).toBe(10);
    expect(l.dailyBudgetUSD).toBeLessThanOrEqual(l.monthlyBudgetUSD);
    expect(l.emergencyStop).toBe(false);
    expect(l.writingModel).toBe("claude-sonnet-5-5");
    expect(l.extractionModel).toBe("claude-haiku-5-5");
  });
  it("never widens limits on malformed values, and caps the daily budget at the monthly one", () => {
    expect(readAiLimits({ AI_MONTHLY_BUDGET_USD: "lots" }).monthlyBudgetUSD).toBe(10);
    expect(readAiLimits({ AI_MONTHLY_BUDGET_USD: "1", AI_DAILY_BUDGET_USD: "5" }).dailyBudgetUSD).toBe(1);
  });
  it("prices reported usage and estimates the worst case above it", () => {
    expect(costFromUsage("claude-haiku-5-5", { input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBeCloseTo(0.6, 6);
    expect(worstCaseUSD("claude-haiku-5-5", 3_000, 1_000)).toBeGreaterThan(costFromUsage("claude-haiku-5-5", { input_tokens: 1_000, output_tokens: 1_000 }));
  });
});

describe("spend guard", () => {
  it("refuses everything during an emergency stop", async () => {
    const g = new SpendGuard(new MemoryCatalogStore(), limits({ emergencyStop: true }));
    expect(await g.reserve("assistant", 0.001)).toEqual({ ok: false, reason: "emergency_stop" });
  });

  it("counts in-flight reservations so concurrent requests can't overshoot together", async () => {
    const g = new SpendGuard(new MemoryCatalogStore(), limits({ dailyBudgetUSD: 1, monthlyBudgetUSD: 10 }));
    const a = await g.reserve("research", 0.6);
    const b = await g.reserve("research", 0.6);
    expect(a.ok).toBe(true);
    expect(b).toEqual({ ok: false, reason: "daily_budget" });
    // A research session may start smaller with what's left.
    const c = await g.reserve("research", 0.6, { minUSD: 0.1 });
    expect(c.ok && c.usd).toBeCloseTo(0.4, 6);
    await g.settle(a, "research", { costUSD: 0.05, calls: 3 });
    // Settling releases the unused part of the reservation.
    const d = await g.reserve("research", 0.5);
    expect(d.ok).toBe(true);
  });

  it("enforces the monthly budget across days from persisted usage", async () => {
    const store = new MemoryCatalogStore();
    await store.recordUsage({ at: "2026-12-01T10:00:00.000Z", kind: "research", calls: 10, mode: "standard", founder: true, searches: 5, fetches: 5, inputTokens: 0, outputTokens: 0, costUSD: 9.95, stopped: null, verified: 0 });
    await store.recordUsage({ at: "2026-11-30T10:00:00.000Z", kind: "research", calls: 10, mode: "standard", founder: true, searches: 5, fetches: 5, inputTokens: 0, outputTokens: 0, costUSD: 50, stopped: null, verified: 0 });
    const g = new SpendGuard(store, limits({ dailyBudgetUSD: 2, monthlyBudgetUSD: 10 }), () => new Date("2026-12-10T12:00:00Z"));
    expect(await g.reserve("assistant", 0.1)).toEqual({ ok: false, reason: "monthly_budget" });
    const s = await g.status();
    // Last month's spend doesn't count against this month.
    expect(s.monthUSD).toBeCloseTo(9.95, 6);
    expect(s.remainingUSD).toBeCloseTo(0.05, 6);
  });

  it("enforces the global daily request limit", async () => {
    const g = new SpendGuard(new MemoryCatalogStore(), limits({ maxRequestsPerDay: 3 }));
    const a = await g.reserve("assistant", 0.001, { calls: 2 });
    expect(a.ok).toBe(true);
    expect(await g.reserve("assistant", 0.001, { calls: 2 })).toEqual({ ok: false, reason: "request_limit" });
  });

  it("records reported usage with the feature that spent it, and skips the call when denied", async () => {
    const store = new MemoryCatalogStore();
    const g = new SpendGuard(store, limits());
    const ok = await guardedCall(g, "profile_extract", "claude-haiku-5-5", 0.01, async () => ({ usage: { input_tokens: 2_000, output_tokens: 500 } }));
    expect("response" in ok && ok.costUSD).toBeCloseTo(0.00045, 8);
    const rows = await store.usageSince("2000-01-01");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "profile_extract", calls: 1, inputTokens: 2_000, outputTokens: 500 });

    const stopped = new SpendGuard(store, limits({ emergencyStop: true }));
    let called = false;
    const denied = await guardedCall(stopped, "assistant", "claude-sonnet-5-5", 0.01, async () => {
      called = true;
      return { usage: null };
    });
    expect(denied).toEqual({ denied: "emergency_stop" });
    expect(called).toBe(false);
  });

  it("releases the reservation when the call fails", async () => {
    const g = new SpendGuard(new MemoryCatalogStore(), limits({ dailyBudgetUSD: 0.02 }));
    await expect(guardedCall(g, "assistant", "claude-sonnet-5-5", 0.015, async () => Promise.reject(new Error("network")))).rejects.toThrow("network");
    expect((await g.reserve("assistant", 0.015)).ok).toBe(true);
  });
});
