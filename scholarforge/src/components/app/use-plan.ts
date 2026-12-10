"use client";
import { useEffect, useState } from "react";
import { can, type Feature, type Plan } from "@/lib/scholarships/entitlements";

/** The server decides the plan (founder cookie, PREMIUM_ENFORCED). Defaults to free until known. */
export function usePlan() {
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    fetch("/api/entitlements").then((r) => r.json()).then((e) => setPlan(e.plan)).catch(() => setPlan("free"));
  }, []);
  return { plan, can: (f: Feature) => (plan ? can(plan, f) : false) };
}
