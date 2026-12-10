"use client";
/**
 * Browser side of the privacy-preserving funnel (see events.ts). Sends only an
 * event name and a coarse source bucket. Funnel steps count once per browser
 * tab session; saves, applications, shares and feedback count each time.
 * Nothing is sent when Do Not Track or Global Privacy Control is on.
 */
import { classifySource, isSource, type ClientEvent, type Source } from "./events";

const SOURCE_KEY = "sf.src";
const SENT_KEY = "sf.sent";
const ONCE: ClientEvent[] = ["visit", "questionnaire_start", "questionnaire_complete", "results_shown", "results_zero"];

function optedOut(): boolean {
  if (typeof navigator === "undefined") return true;
  const n = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  return n.doNotTrack === "1" || n.msDoNotTrack === "1" || n.globalPrivacyControl === true || (window as Window & { doNotTrack?: string }).doNotTrack === "1";
}

function session(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** The source bucket for this tab session, decided on the first page view. */
export function currentSource(): Source {
  const s = session();
  const stored = s?.getItem(SOURCE_KEY);
  if (isSource(stored)) return stored;
  const params = new URLSearchParams(window.location.search);
  const src = classifySource({ utmSource: params.get("utm_source"), ref: params.get("ref"), referrer: document.referrer || null, ownHost: window.location.hostname });
  s?.setItem(SOURCE_KEY, src);
  return src;
}

export function track(event: ClientEvent): void {
  if (typeof window === "undefined" || optedOut()) return;
  const s = session();
  if (ONCE.includes(event)) {
    const sent = new Set((s?.getItem(SENT_KEY) ?? "").split(",").filter(Boolean));
    if (sent.has(event)) return;
    sent.add(event);
    s?.setItem(SENT_KEY, [...sent].join(","));
  }
  const body = JSON.stringify({ event, source: currentSource() });
  try {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon?.("/api/events", blob)) return;
  } catch {}
  fetch("/api/events", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true, credentials: "omit" }).catch(() => {});
}
