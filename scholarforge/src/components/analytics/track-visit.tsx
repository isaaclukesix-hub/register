"use client";
import { useEffect } from "react";
import { track } from "@/lib/analytics/track";

/** Counts one visit per tab session, attributed to a coarse source. Renders nothing. */
export function TrackVisit() {
  useEffect(() => {
    // After the page is interactive, so it never competes with first paint.
    const id = window.setTimeout(() => track("visit"), 1500);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}
