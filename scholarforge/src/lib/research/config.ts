/**
 * Server-side settings for live scholarship research. Every limit is read from
 * the environment with a conservative default, so an unconfigured deployment
 * never spends money: live research is OFF unless SCHOLARSHIP_RESEARCH_ENABLED
 * is "true" and ANTHROPIC_API_KEY is set, and even then only the founder can
 * run it unless SCHOLARSHIP_RESEARCH_PUBLIC is "true".
 */
import { z } from "zod";

export type ResearchMode = "standard" | "deep";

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
  SCHOLARSHIP_RESEARCH_ENABLED: flag(false),
  SCHOLARSHIP_RESEARCH_PUBLIC: flag(false),
  RESEARCH_EMERGENCY_STOP: flag(false),
  RESEARCH_MODEL: str("claude-sonnet-5-5"),
  RESEARCH_EXTRACTION_MODEL: str("claude-haiku-5-5"),
  RESEARCH_DYNAMIC_FILTERING: flag(false),

  RESEARCH_STANDARD_MAX_SEARCHES: num(6, 0, 50),
  RESEARCH_STANDARD_MAX_FETCHES: num(10, 0, 60),
  RESEARCH_STANDARD_MAX_TOKENS: num(400_000, 10_000, 5_000_000),
  RESEARCH_STANDARD_MAX_COST_USD: num(0.6, 0, 20),
  RESEARCH_STANDARD_TIMEOUT_SECONDS: num(150, 10, 900),

  RESEARCH_DEEP_MAX_SEARCHES: num(24, 0, 200),
  RESEARCH_DEEP_MAX_FETCHES: num(40, 0, 300),
  RESEARCH_DEEP_MAX_TOKENS: num(2_000_000, 10_000, 20_000_000),
  RESEARCH_DEEP_MAX_COST_USD: num(3, 0, 100),
  RESEARCH_DEEP_TIMEOUT_SECONDS: num(600, 10, 1800),

  RESEARCH_DAILY_COST_LIMIT_USD: num(10, 0, 10_000),
  RESEARCH_SESSIONS_PER_HOUR: num(3, 0, 100),
  RESEARCH_CONCURRENCY: num(3, 1, 8),
  RESEARCH_REVERIFY_DAYS: num(45, 1, 365),
  RESEARCH_STORE_UNVERIFIED: flag(false),
  RESEARCH_CATALOG_FILE: str(".data/research-catalog.json"),
});

export type ResearchEnv = z.infer<typeof envSchema>;

export interface ModeLimits {
  maxSearches: number;
  maxFetches: number;
  maxTokens: number;
  maxCostUSD: number;
  timeoutMs: number;
}

export interface ResearchConfig {
  enabled: boolean;
  publicAccess: boolean;
  emergencyStop: boolean;
  apiKeyPresent: boolean;
  researchModel: string;
  extractionModel: string;
  dynamicFiltering: boolean;
  modes: Record<ResearchMode, ModeLimits>;
  dailyCostLimitUSD: number;
  sessionsPerHour: number;
  concurrency: number;
  reverifyDays: number;
  storeUnverified: boolean;
  catalogFile: string;
}

export function readResearchConfig(env: Record<string, string | undefined> = process.env): ResearchConfig {
  const parsed = envSchema.safeParse(env);
  // A malformed limit must never widen spending: fall back to the defaults.
  const e = parsed.success ? parsed.data : envSchema.parse({});
  if (!parsed.success) console.warn("Research settings are invalid; using conservative defaults.", parsed.error.issues.map((i) => i.path.join(".")));
  return {
    enabled: e.SCHOLARSHIP_RESEARCH_ENABLED,
    publicAccess: e.SCHOLARSHIP_RESEARCH_PUBLIC,
    emergencyStop: e.RESEARCH_EMERGENCY_STOP,
    apiKeyPresent: Boolean(env.ANTHROPIC_API_KEY),
    researchModel: e.RESEARCH_MODEL,
    extractionModel: e.RESEARCH_EXTRACTION_MODEL,
    dynamicFiltering: e.RESEARCH_DYNAMIC_FILTERING,
    modes: {
      standard: {
        maxSearches: e.RESEARCH_STANDARD_MAX_SEARCHES,
        maxFetches: e.RESEARCH_STANDARD_MAX_FETCHES,
        maxTokens: e.RESEARCH_STANDARD_MAX_TOKENS,
        maxCostUSD: e.RESEARCH_STANDARD_MAX_COST_USD,
        timeoutMs: e.RESEARCH_STANDARD_TIMEOUT_SECONDS * 1000,
      },
      deep: {
        maxSearches: e.RESEARCH_DEEP_MAX_SEARCHES,
        maxFetches: e.RESEARCH_DEEP_MAX_FETCHES,
        maxTokens: e.RESEARCH_DEEP_MAX_TOKENS,
        maxCostUSD: e.RESEARCH_DEEP_MAX_COST_USD,
        timeoutMs: e.RESEARCH_DEEP_TIMEOUT_SECONDS * 1000,
      },
    },
    dailyCostLimitUSD: e.RESEARCH_DAILY_COST_LIMIT_USD,
    sessionsPerHour: e.RESEARCH_SESSIONS_PER_HOUR,
    concurrency: e.RESEARCH_CONCURRENCY,
    reverifyDays: e.RESEARCH_REVERIFY_DAYS,
    storeUnverified: e.RESEARCH_STORE_UNVERIFIED,
    catalogFile: e.RESEARCH_CATALOG_FILE,
  };
}

/**
 * Published per-million-token prices (USD) and the per-search fee, used to
 * estimate spend while a session runs. Unknown models are priced like the most
 * expensive known model so an estimate never understates cost. Check current
 * prices at platform.claude.com/docs/en/about-claude/pricing before relying on them.
 */
export const PRICES: Record<string, { input: number; output: number; cacheWrite: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.4 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  // Haiku 5.5 is priced higher above 100K prompt tokens; requests here stay far below that.
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
};
const FALLBACK_PRICE = { input: 15, output: 75, cacheWrite: 18.75, cacheRead: 1.5 };
export const WEB_SEARCH_USD = 10 / 1000;

export function priceFor(model: string) {
  return PRICES[model] ?? FALLBACK_PRICE;
}

export type AccessDecision =
  | { allowed: true; mode: ResearchMode }
  | { allowed: false; reason: "disabled" | "no_api_key" | "emergency_stop" | "founder_only" | "deep_founder_only" };

/** Who may start live research. Anonymous and signed-in students are treated alike here. */
export function researchAccess(cfg: ResearchConfig, opts: { founder: boolean; requested: ResearchMode }): AccessDecision {
  if (cfg.emergencyStop) return { allowed: false, reason: "emergency_stop" };
  if (!cfg.enabled) return { allowed: false, reason: "disabled" };
  if (!cfg.apiKeyPresent) return { allowed: false, reason: "no_api_key" };
  if (!opts.founder && !cfg.publicAccess) return { allowed: false, reason: "founder_only" };
  if (opts.requested === "deep" && !opts.founder) return { allowed: false, reason: "deep_founder_only" };
  return { allowed: true, mode: opts.requested };
}

export const UNAVAILABLE_TEXT: Record<Exclude<AccessDecision, { allowed: true }>["reason"], string> = {
  disabled: "Live web research is not turned on for this site yet. Results come from the verified catalog.",
  no_api_key: "Live web research isn't configured on this server. Results come from the verified catalog.",
  emergency_stop: "Live web research is paused right now. Results come from the verified catalog.",
  founder_only: "Live web research is in private testing. Results come from the verified catalog.",
  deep_founder_only: "Deep research is only available in founder testing.",
};
