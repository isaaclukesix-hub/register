/**
 * Spending controls for one research session, plus a process-wide daily ledger
 * used as an emergency cutoff. Costs are estimates from published prices and
 * the usage the API reports on each response; the hard ceilings are enforced
 * before every call, so a session can never start a call it can't afford.
 *
 * The daily ledger lives in memory per server instance. With several instances
 * the effective ceiling is (instances × limit): set the provider-side monthly
 * spend limit in the Anthropic Console as the final backstop.
 */
import { WEB_SEARCH_USD, priceFor, type ModeLimits } from "./config";

export interface UsageLike {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null; web_fetch_requests?: number | null } | null;
}

export type StopReason = "budget_cost" | "budget_tokens" | "budget_searches" | "budget_fetches" | "daily_limit" | "timeout" | "cancelled";

const ledger = { day: "", costUSD: 0 };
function ledgerToday() {
  const day = new Date().toISOString().slice(0, 10);
  if (ledger.day !== day) {
    ledger.day = day;
    ledger.costUSD = 0;
  }
  return ledger;
}
export function dailySpendUSD(): number {
  return ledgerToday().costUSD;
}
/** Test hook. */
export function resetDailyLedger() {
  ledger.day = "";
  ledger.costUSD = 0;
}

export class ResearchBudget {
  searches = 0;
  fetches = 0;
  inputTokens = 0;
  outputTokens = 0;
  costUSD = 0;
  calls = 0;
  stopped: StopReason | null = null;

  constructor(
    readonly limits: ModeLimits,
    readonly dailyLimitUSD: number,
  ) {}

  get tokens() {
    return this.inputTokens + this.outputTokens;
  }
  remainingSearches() {
    return Math.max(0, this.limits.maxSearches - this.searches);
  }
  remainingFetches() {
    return Math.max(0, this.limits.maxFetches - this.fetches);
  }

  /**
   * Whether a call with this worst-case cost and token use may start. Sets
   * `stopped` with the reason when it may not.
   */
  allow(estimateUSD: number, estimateTokens: number, kind: "search" | "fetch" | "extract"): boolean {
    if (this.stopped) return false;
    if (kind === "search" && this.remainingSearches() <= 0) return this.stop("budget_searches");
    if (kind === "fetch" && this.remainingFetches() <= 0) return this.stop("budget_fetches");
    if (this.costUSD + estimateUSD > this.limits.maxCostUSD) return this.stop("budget_cost");
    if (this.tokens + estimateTokens > this.limits.maxTokens) return this.stop("budget_tokens");
    if (ledgerToday().costUSD + estimateUSD > this.dailyLimitUSD) return this.stop("daily_limit");
    return true;
  }

  stop(reason: StopReason): false {
    this.stopped ??= reason;
    return false;
  }

  /** Records what a response actually used. Returns that call's estimated cost. */
  record(model: string, u: UsageLike | null | undefined, kind?: "fetch"): number {
    if (!u) return 0;
    const p = priceFor(model);
    const input = u.input_tokens ?? 0;
    const output = u.output_tokens ?? 0;
    const cw = u.cache_creation_input_tokens ?? 0;
    const cr = u.cache_read_input_tokens ?? 0;
    const searches = u.server_tool_use?.web_search_requests ?? 0;
    const fetches = u.server_tool_use?.web_fetch_requests ?? 0;
    const cost = (input * p.input + output * p.output + cw * p.cacheWrite + cr * p.cacheRead) / 1_000_000 + searches * WEB_SEARCH_USD;
    this.calls++;
    this.inputTokens += input + cw + cr;
    this.outputTokens += output;
    this.searches += searches;
    this.fetches += kind === "fetch" ? Math.max(1, fetches) : fetches;
    this.costUSD += cost;
    ledgerToday().costUSD += cost;
    if (this.costUSD >= this.limits.maxCostUSD) this.stop("budget_cost");
    else if (this.tokens >= this.limits.maxTokens) this.stop("budget_tokens");
    return cost;
  }

  snapshot() {
    return {
      searches: this.searches,
      fetches: this.fetches,
      inputTokens: this.inputTokens,
      outputTokens: this.outputTokens,
      calls: this.calls,
      costUSD: Math.round(this.costUSD * 10_000) / 10_000,
      limits: this.limits,
      stopped: this.stopped,
    };
  }
}

/** Worst-case cost of one call, used before starting it. */
export function estimateCallUSD(model: string, inputTokens: number, outputTokens: number, searches = 0): number {
  const p = priceFor(model);
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000 + searches * WEB_SEARCH_USD;
}
