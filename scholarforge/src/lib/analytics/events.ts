/**
 * Privacy-preserving conversion analytics: the shared vocabulary.
 *
 * What is counted: one of a fixed list of funnel events, per day, per traffic
 * source bucket. That is all. No user, session or device identifier, no IP
 * address, no URL or referrer string, no profile answers and no scholarship
 * ids are sent or stored. Browsers that send Do Not Track or Global Privacy
 * Control send nothing.
 */
import { FEEDBACK_LABELS } from "@/lib/scholarships/schema";

export const FUNNEL_STEPS = [
  "visit",
  "questionnaire_start",
  "questionnaire_complete",
  "results_shown",
  "scholarship_saved",
  "application_started",
] as const;

export const OTHER_EVENTS = ["results_zero", "share", "official_link_opened"] as const;
export const FEEDBACK_EVENTS = FEEDBACK_LABELS.map((l) => `feedback_${l}` as const);
/** Recorded by the server, not the browser. */
export const SERVER_EVENTS = ["served_catalog_only", "served_with_research"] as const;

export const CLIENT_EVENTS = [...FUNNEL_STEPS, ...OTHER_EVENTS, ...FEEDBACK_EVENTS] as const;
export type ClientEvent = (typeof CLIENT_EVENTS)[number];

export function isClientEvent(e: unknown): e is ClientEvent {
  return typeof e === "string" && (CLIENT_EVENTS as readonly string[]).includes(e);
}

/** Coarse traffic sources. Anything else is "other"; nothing more specific is kept. */
export const SOURCES = ["instagram", "tiktok", "youtube", "share", "search", "social", "direct", "other"] as const;
export type Source = (typeof SOURCES)[number];

export function isSource(s: unknown): s is Source {
  return typeof s === "string" && (SOURCES as readonly string[]).includes(s);
}

const BY_NAME: [RegExp, Source][] = [
  [/^(ig|insta|instagram)/, "instagram"],
  [/^(tt|tiktok)/, "tiktok"],
  [/^(yt|youtube|youtu)/, "youtube"],
  [/^(share|referral|friend)$/, "share"],
];
const BY_HOST: [RegExp, Source][] = [
  [/(^|\.)instagram\.com$|(^|\.)l\.instagram\.com$/, "instagram"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "youtube"],
  [/(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\.[a-z.]+$/, "search"],
  [/(^|\.)(facebook|fb|t|x|twitter|snapchat|reddit|pinterest|linkedin|threads)\.(com|co|net)$/, "social"],
];

/**
 * Buckets where a visit came from, using a campaign tag (?utm_source= or
 * ?ref=) first and the referring site's host second. Returns a bucket name only.
 */
export function classifySource(input: { utmSource?: string | null; ref?: string | null; referrer?: string | null; ownHost?: string }): Source {
  const tag = (input.utmSource || input.ref || "").trim().toLowerCase();
  if (tag) {
    for (const [re, s] of BY_NAME) if (re.test(tag)) return s;
    if (/^(google|bing|search)/.test(tag)) return "search";
    if (/^(fb|facebook|snap|snapchat|x|twitter|reddit|pinterest|threads)/.test(tag)) return "social";
    return "other";
  }
  if (!input.referrer) return "direct";
  let host = "";
  try {
    host = new URL(input.referrer).hostname.toLowerCase();
  } catch {
    return "other";
  }
  if (input.ownHost && host === input.ownHost.toLowerCase()) return "direct";
  for (const [re, s] of BY_HOST) if (re.test(host)) return s;
  return "other";
}

export interface FunnelSummary {
  days: number;
  steps: { event: string; count: number; rateFromPrevious: number | null }[];
  bySource: Record<string, Record<string, number>>;
  other: Record<string, number>;
  feedback: Record<string, number>;
  served: { catalogOnly: number; withResearch: number; catalogOnlyShare: number | null };
}

/** Turns daily rows into the founder's funnel view. Rates are honest ratios of counts, null when undefined. */
export function summarizeFunnel(rows: { event: string; source: string; count: number }[], days: number): FunnelSummary {
  const total = (e: string) => rows.filter((r) => r.event === e).reduce((n, r) => n + r.count, 0);
  const steps = FUNNEL_STEPS.map((event, i) => {
    const count = total(event);
    const prev = i > 0 ? total(FUNNEL_STEPS[i - 1]) : 0;
    return { event, count, rateFromPrevious: i > 0 && prev > 0 ? Math.round((count / prev) * 1000) / 1000 : null };
  });
  const bySource: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    if (!(FUNNEL_STEPS as readonly string[]).includes(r.event)) continue;
    bySource[r.source] ??= {};
    bySource[r.source][r.event] = (bySource[r.source][r.event] ?? 0) + r.count;
  }
  const other = Object.fromEntries(OTHER_EVENTS.map((e) => [e, total(e)]));
  const feedback = Object.fromEntries(FEEDBACK_LABELS.map((l) => [l, total(`feedback_${l}`)]));
  const catalogOnly = total("served_catalog_only");
  const withResearch = total("served_with_research");
  const served = catalogOnly + withResearch;
  return { days, steps, bySource, other, feedback, served: { catalogOnly, withResearch, catalogOnlyShare: served ? Math.round((catalogOnly / served) * 1000) / 1000 : null } };
}
