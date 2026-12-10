/**
 * Plans and feature access. Discovery is always free. Payments are not active:
 * while PREMIUM_ENFORCED is off, everyone gets premium tools (early access).
 */
export type Plan = "free" | "premium" | "founder";
export type Feature = "discovery" | "save" | "application_workspace" | "document_prefill" | "curation" | "feedback_diagnostics";

const FEATURES: Record<Plan, Feature[]> = {
  free: ["discovery", "save"],
  premium: ["discovery", "save", "application_workspace", "document_prefill"],
  founder: ["discovery", "save", "application_workspace", "document_prefill", "curation", "feedback_diagnostics"],
};

export interface EntitlementContext {
  founder: boolean;
  paidPremium: boolean;
  premiumEnforced: boolean;
}

export function resolvePlan(ctx: EntitlementContext): Plan {
  if (ctx.founder) return "founder";
  if (ctx.paidPremium || !ctx.premiumEnforced) return "premium";
  return "free";
}
export function features(plan: Plan): Feature[] {
  return FEATURES[plan];
}
export function can(plan: Plan, f: Feature): boolean {
  return FEATURES[plan].includes(f);
}
