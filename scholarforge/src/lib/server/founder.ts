/**
 * Private founder-testing access. The founder enters FOUNDER_ACCESS_CODE once;
 * the server sets an httpOnly cookie holding an HMAC of a fixed label keyed by
 * that code, so the code itself never sits in the browser.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { resolvePlan, type Plan } from "@/lib/scholarships/entitlements";

export const FOUNDER_COOKIE = "sf_founder";
const code = () => process.env.FOUNDER_ACCESS_CODE ?? "";

export function founderToken(): string | null {
  const c = code();
  if (c.length < 12) return null; // Founder mode is off unless a strong code is configured.
  return createHmac("sha256", c).update("scholarforge-founder-v1").digest("base64url");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkFounderCode(input: string): boolean {
  const c = code();
  return c.length >= 12 && safeEqual(input, c);
}

export async function isFounder(): Promise<boolean> {
  const token = founderToken();
  const value = (await cookies()).get(FOUNDER_COOKIE)?.value;
  return Boolean(token && value && safeEqual(value, token));
}

export async function currentPlan(): Promise<Plan> {
  return resolvePlan({ founder: await isFounder(), paidPremium: false, premiumEnforced: process.env.PREMIUM_ENFORCED === "true" });
}
