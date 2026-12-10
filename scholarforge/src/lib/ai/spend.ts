/**
 * One spending guard for every AI call the server makes: live research, the
 * writing assistant, activity understanding and founder curation.
 *
 * How it stays inside the budget:
 *  - Before a call (or a research session) starts, its worst-case cost is
 *    reserved. A reservation is refused when today's or this month's spend,
 *    plus every reservation still in flight, plus this one would pass the limit.
 *    Concurrent requests therefore can't overshoot together.
 *  - When the call finishes, the reservation is released and the cost computed
 *    from the usage the API actually reported is recorded.
 *  - Recorded usage is persisted (Supabase or the local file store), so the
 *    monthly total survives restarts and is shared between instances. Each
 *    instance re-reads the persisted totals at most every 30 seconds; across
 *    several instances the in-flight reservations of other instances are not
 *    visible, so keep the Anthropic Console's spend limit as the final backstop.
 *
 * Nothing here ever invents results: when the budget is exhausted, callers fall
 * back to the verified catalog and the rule-based features.
 */
import { z } from "zod";
import { priceFor } from "@/lib/research/config";
import type { CatalogStore, UsageEntry } from "@/lib/research/store";

export type SpendKind = "research" | "reverify" | "assistant" | "profile_extract" | "curation";

const num = (def: number, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === "" ? def : Number(v)))
    .pipe(z.number().min(min).max(max));
const flag = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === "" ? def : v.trim().toLowerCase() === "true"));
const str = (def: string) =>
  z
    .string()
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : def));

const envSchema = z.object({
  AI_EMERGENCY_STOP: flag(false),
  AI_MONTHLY_BUDGET_USD: num(10, 0, 100_000),
  AI_DAILY_BUDGET_USD: num(2, 0, 10_000),
  AI_MAX_REQUESTS_PER_DAY: num(400, 0, 1_000_000),
  AI_MAX_OUTPUT_TOKENS: num(4_000, 256, 64_000),
  ANTHROPIC_MODEL: str("claude-sonnet-5-5"),
  AI_EXTRACTION_MODEL: str("claude-haiku-5-5"),
});

export interface AiLimits {
  emergencyStop: boolean;
  monthlyBudgetUSD: number;
  dailyBudgetUSD: number;
  maxRequestsPerDay: number;
  maxOutputTokens: number;
  /** Writing assistance. */
  writingModel: string;
  /** Short structured extraction (activities, curation drafts). */
  extractionModel: string;
}

export function readAiLimits(env: Record<string, string | undefined> = process.env): AiLimits {
  const parsed = envSchema.safeParse(env);
  // A malformed value must never widen spending.
  const e = parsed.success ? parsed.data : envSchema.parse({});
  if (!parsed.success) console.warn("AI spending settings are invalid; using conservative defaults.", parsed.error.issues.map((i) => i.path.join(".")));
  return {
    emergencyStop: e.AI_EMERGENCY_STOP,
    monthlyBudgetUSD: e.AI_MONTHLY_BUDGET_USD,
    dailyBudgetUSD: Math.min(e.AI_DAILY_BUDGET_USD, e.AI_MONTHLY_BUDGET_USD),
    maxRequestsPerDay: e.AI_MAX_REQUESTS_PER_DAY,
    maxOutputTokens: e.AI_MAX_OUTPUT_TOKENS,
    writingModel: e.ANTHROPIC_MODEL,
    extractionModel: e.AI_EXTRACTION_MODEL,
  };
}

export type DenyReason = "emergency_stop" | "monthly_budget" | "daily_budget" | "request_limit";

export const DENY_TEXT: Record<DenyReason, string> = {
  emergency_stop: "AI features are paused right now.",
  monthly_budget: "This month's AI budget has been used.",
  daily_budget: "Today's AI budget has been used.",
  request_limit: "Today's AI request limit has been reached.",
};

export type Reservation = { ok: true; id: string; usd: number; calls: number } | { ok: false; reason: DenyReason };

export interface SettleUsage {
  costUSD: number;
  calls: number;
  inputTokens?: number;
  outputTokens?: number;
  searches?: number;
  fetches?: number;
  mode?: string;
  founder?: boolean;
  stopped?: string | null;
  verified?: number;
}

export interface UsageLike {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
}

/** Cost of one response from the usage the API reported. */
export function costFromUsage(model: string, u: UsageLike | null | undefined): number {
  if (!u) return 0;
  const p = priceFor(model);
  return ((u.input_tokens ?? 0) * p.input + (u.output_tokens ?? 0) * p.output + (u.cache_creation_input_tokens ?? 0) * p.cacheWrite + (u.cache_read_input_tokens ?? 0) * p.cacheRead) / 1_000_000;
}

/** Worst-case cost of a single call: the prompt (estimated from its length) plus every allowed output token. */
export function worstCaseUSD(model: string, promptChars: number, maxOutputTokens: number): number {
  const p = priceFor(model);
  // About 3 characters per token is a deliberately high token estimate for English text.
  const inputTokens = Math.ceil(promptChars / 3) + 300;
  return (inputTokens * p.input + maxOutputTokens * p.output) / 1_000_000;
}

const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const monthOf = (d: Date) => d.toISOString().slice(0, 7);
const REFRESH_MS = 30_000;

export interface SpendTotals {
  day: string;
  month: string;
  todayUSD: number;
  monthUSD: number;
  todayCalls: number;
  monthCalls: number;
}

export class SpendGuard {
  private totals: SpendTotals;
  private refreshedAt = 0;
  private inflight = new Map<string, { usd: number; calls: number; kind: SpendKind }>();
  private seq = 0;

  constructor(
    private store: Pick<CatalogStore, "recordUsage" | "usageSince"> | null,
    private limits: () => AiLimits = readAiLimits,
    private now: () => Date = () => new Date(),
  ) {
    const d = this.now();
    this.totals = { day: dayOf(d), month: monthOf(d), todayUSD: 0, monthUSD: 0, todayCalls: 0, monthCalls: 0 };
  }

  /** Re-reads persisted totals; never lowers what this instance already counted. */
  private async refresh(force = false) {
    const d = this.now();
    if (this.totals.month !== monthOf(d)) this.totals = { day: dayOf(d), month: monthOf(d), todayUSD: 0, monthUSD: 0, todayCalls: 0, monthCalls: 0 };
    else if (this.totals.day !== dayOf(d)) this.totals = { ...this.totals, day: dayOf(d), todayUSD: 0, todayCalls: 0 };
    if (!this.store || (!force && Date.now() - this.refreshedAt < REFRESH_MS)) return;
    this.refreshedAt = Date.now();
    try {
      const rows = await this.store.usageSince(`${this.totals.month}-01T00:00:00.000Z`);
      let monthUSD = 0;
      let todayUSD = 0;
      let monthCalls = 0;
      let todayCalls = 0;
      for (const r of rows) {
        monthUSD += r.costUSD;
        monthCalls += r.calls ?? 0;
        if (r.at.startsWith(this.totals.day)) {
          todayUSD += r.costUSD;
          todayCalls += r.calls ?? 0;
        }
      }
      this.totals = {
        ...this.totals,
        monthUSD: Math.max(this.totals.monthUSD, monthUSD),
        todayUSD: Math.max(this.totals.todayUSD, todayUSD),
        monthCalls: Math.max(this.totals.monthCalls, monthCalls),
        todayCalls: Math.max(this.totals.todayCalls, todayCalls),
      };
    } catch (e) {
      console.warn("AI usage totals could not be read; using this instance's own count.", (e as Error).message);
    }
  }

  private reserved() {
    let usd = 0;
    let calls = 0;
    for (const r of this.inflight.values()) {
      usd += r.usd;
      calls += r.calls;
    }
    return { usd, calls };
  }

  /**
   * Reserves the worst-case cost of work about to start. With `minUSD`, a
   * smaller reservation (down to `minUSD`) is granted when less remains, and
   * the caller must cap its own spending at the granted `usd`.
   */
  async reserve(kind: SpendKind, usd: number, opts: { calls?: number; minUSD?: number } = {}): Promise<Reservation> {
    const lim = this.limits();
    if (lim.emergencyStop) return { ok: false, reason: "emergency_stop" };
    await this.refresh();
    const calls = Math.max(1, Math.ceil(opts.calls ?? 1));
    const held = this.reserved();
    if (this.totals.todayCalls + held.calls + calls > lim.maxRequestsPerDay) return { ok: false, reason: "request_limit" };
    const monthLeft = lim.monthlyBudgetUSD - this.totals.monthUSD - held.usd;
    const dayLeft = lim.dailyBudgetUSD - this.totals.todayUSD - held.usd;
    const left = Math.min(monthLeft, dayLeft);
    const floor = opts.minUSD ?? usd;
    if (left < floor || left <= 0) return { ok: false, reason: monthLeft <= dayLeft ? "monthly_budget" : "daily_budget" };
    const granted = Math.min(usd, left);
    const id = `r${++this.seq}`;
    this.inflight.set(id, { usd: granted, calls, kind });
    return { ok: true, id, usd: granted, calls };
  }

  /** Releases a reservation and records what was actually used. */
  async settle(r: Reservation, kind: SpendKind, used: SettleUsage): Promise<void> {
    if (!r.ok) return;
    this.inflight.delete(r.id);
    await this.refresh();
    this.totals.todayUSD += used.costUSD;
    this.totals.monthUSD += used.costUSD;
    this.totals.todayCalls += used.calls;
    this.totals.monthCalls += used.calls;
    // One-off calls that never reached the API leave no row; research sessions are always recorded, so session counts stay true.
    if (used.calls <= 0 && used.costUSD <= 0 && kind !== "research") return;
    const entry: UsageEntry = {
      at: this.now().toISOString(),
      kind,
      mode: used.mode ?? kind,
      founder: used.founder ?? false,
      calls: used.calls,
      searches: used.searches ?? 0,
      fetches: used.fetches ?? 0,
      inputTokens: used.inputTokens ?? 0,
      outputTokens: used.outputTokens ?? 0,
      costUSD: Math.round(used.costUSD * 1_000_000) / 1_000_000,
      stopped: used.stopped ?? null,
      verified: used.verified ?? 0,
    };
    await this.store?.recordUsage(entry).catch((e) => console.warn("AI usage could not be saved", (e as Error).message));
  }

  async status() {
    await this.refresh(true);
    const lim = this.limits();
    const held = this.reserved();
    return {
      ...this.totals,
      todayUSD: round(this.totals.todayUSD),
      monthUSD: round(this.totals.monthUSD),
      inflightUSD: round(held.usd),
      limits: lim,
      remainingUSD: round(Math.max(0, Math.min(lim.monthlyBudgetUSD - this.totals.monthUSD, lim.dailyBudgetUSD - this.totals.todayUSD) - held.usd)),
    };
  }
}

const round = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * Runs one AI call inside the guard. Returns `{ denied }` without calling when
 * the budget doesn't allow it; otherwise records the reported usage.
 */
export async function guardedCall<T extends { usage?: UsageLike | null }>(
  guard: SpendGuard,
  kind: SpendKind,
  model: string,
  worstUSD: number,
  call: () => Promise<T>,
  meta: { founder?: boolean } = {},
): Promise<{ denied: DenyReason } | { response: T; costUSD: number }> {
  const r = await guard.reserve(kind, worstUSD);
  if (!r.ok) return { denied: r.reason };
  let response: T | undefined;
  try {
    response = await call();
    return { response, costUSD: costFromUsage(model, response.usage) };
  } finally {
    const u = response?.usage;
    // A failed request may still have been billed if it reached the model; without reported usage it is counted as one call at no cost.
    await guard.settle(r, kind, {
      costUSD: costFromUsage(model, u),
      calls: 1,
      inputTokens: (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0),
      outputTokens: u?.output_tokens ?? 0,
      founder: meta.founder,
    });
  }
}

let shared: SpendGuard | null = null;
/** The process-wide guard, persisted through the research catalog store. */
export async function getSpendGuard(): Promise<SpendGuard> {
  if (shared) return shared;
  const { readResearchConfig } = await import("@/lib/research/config");
  const { getCatalogStore } = await import("@/lib/research/store");
  shared = new SpendGuard(getCatalogStore(readResearchConfig().catalogFile));
  return shared;
}
/** Test hook. */
export function setSpendGuard(g: SpendGuard | null) {
  shared = g;
}
