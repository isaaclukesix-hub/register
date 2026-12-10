import { NextResponse } from "next/server";
import { features } from "@/lib/scholarships/entitlements";
import { currentPlan } from "@/lib/server/founder";

export const dynamic = "force-dynamic";

export async function GET() {
  const plan = await currentPlan();
  return NextResponse.json({ plan, features: features(plan), paymentsActive: false }, { headers: { "Cache-Control": "no-store" } });
}
