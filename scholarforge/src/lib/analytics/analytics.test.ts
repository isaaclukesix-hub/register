import { describe, expect, it } from "vitest";
import { MemoryCatalogStore } from "@/lib/research/store";
import { CLIENT_EVENTS, classifySource, isClientEvent, isSource, summarizeFunnel } from "./events";

describe("traffic source buckets", () => {
  it("reads campaign tags for the social platforms ScholarForge markets on", () => {
    expect(classifySource({ utmSource: "Instagram" })).toBe("instagram");
    expect(classifySource({ utmSource: "ig_story" })).toBe("instagram");
    expect(classifySource({ utmSource: "tiktok" })).toBe("tiktok");
    expect(classifySource({ utmSource: "yt" })).toBe("youtube");
    expect(classifySource({ ref: "share" })).toBe("share");
    expect(classifySource({ utmSource: "newsletter-dec" })).toBe("other");
  });
  it("falls back to the referring site's host, and keeps nothing more specific than a bucket", () => {
    expect(classifySource({ referrer: "https://l.instagram.com/?u=abc" })).toBe("instagram");
    expect(classifySource({ referrer: "https://www.tiktok.com/@someone/video/1" })).toBe("tiktok");
    expect(classifySource({ referrer: "https://m.youtube.com/watch?v=1" })).toBe("youtube");
    expect(classifySource({ referrer: "https://www.google.com/" })).toBe("search");
    expect(classifySource({ referrer: "https://scholarforge.example/x", ownHost: "scholarforge.example" })).toBe("direct");
    expect(classifySource({ referrer: null })).toBe("direct");
    expect(classifySource({ referrer: "not a url" })).toBe("other");
  });
  it("accepts only known events and sources", () => {
    expect(isClientEvent("visit")).toBe(true);
    expect(isClientEvent("feedback_awarded")).toBe(true);
    expect(isClientEvent("served_with_research")).toBe(false);
    expect(isClientEvent("user_email")).toBe(false);
    expect(isSource("instagram")).toBe(true);
    expect(isSource("instagram.com/someone")).toBe(false);
    expect(CLIENT_EVENTS.every((e) => /^[a-z_]{2,40}$/.test(e))).toBe(true);
  });
});

describe("funnel summary", () => {
  it("computes step-to-step rates from counts and the share of searches served from the catalog alone", () => {
    const rows = [
      { event: "visit", source: "instagram", count: 80 },
      { event: "visit", source: "direct", count: 20 },
      { event: "questionnaire_start", source: "instagram", count: 50 },
      { event: "questionnaire_complete", source: "instagram", count: 40 },
      { event: "results_shown", source: "instagram", count: 38 },
      { event: "scholarship_saved", source: "instagram", count: 19 },
      { event: "share", source: "instagram", count: 3 },
      { event: "feedback_useful", source: "direct", count: 2 },
      { event: "served_catalog_only", source: "server", count: 30 },
      { event: "served_with_research", source: "server", count: 10 },
    ];
    const f = summarizeFunnel(rows, 30);
    expect(f.steps[0]).toEqual({ event: "visit", count: 100, rateFromPrevious: null });
    expect(f.steps[1].rateFromPrevious).toBe(0.5);
    expect(f.steps[2].rateFromPrevious).toBe(0.8);
    expect(f.steps[5]).toEqual({ event: "application_started", count: 0, rateFromPrevious: 0 });
    expect(f.bySource.instagram.visit).toBe(80);
    expect(f.other.share).toBe(3);
    expect(f.feedback.useful).toBe(2);
    expect(f.served).toEqual({ catalogOnly: 30, withResearch: 10, catalogOnlyShare: 0.75 });
  });
  it("reports no rate rather than a made-up one when there is no data", () => {
    const f = summarizeFunnel([], 30);
    expect(f.steps.every((s) => s.rateFromPrevious === null)).toBe(true);
    expect(f.served.catalogOnlyShare).toBeNull();
  });
});

describe("funnel storage", () => {
  it("stores daily aggregate counts only", async () => {
    const s = new MemoryCatalogStore();
    await s.addFunnel("2026-12-10", "visit", "tiktok");
    await s.addFunnel("2026-12-10", "visit", "tiktok");
    await s.addFunnel("2026-12-09", "visit", "tiktok");
    expect(await s.funnelSince("2026-12-10")).toEqual([{ day: "2026-12-10", event: "visit", source: "tiktok", count: 2 }]);
  });
});
