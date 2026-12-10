/**
 * Source classification and URL safety. Pure functions, no network access.
 *
 * Search results and fetched pages are untrusted. These checks decide which
 * domains can be authoritative for a scholarship, which are only leads, and
 * which application destinations look unsafe.
 */
import type { SourceKind } from "@/lib/scholarships/schema";

/**
 * Scholarship directories and aggregators. They are useful for finding leads
 * but are never accepted as the authority for a program's facts.
 */
export const DIRECTORY_DOMAINS = [
  "fastweb.com", "scholarships.com", "niche.com", "bold.org", "scholarshipowl.com", "unigo.com", "cappex.com",
  "goingmerry.com", "petersons.com", "chegg.com", "collegescholarships.org", "scholarshipsaround.com", "scholarshipportal.com",
  "collegexpress.com", "careeronestop.org", "studentscholarships.org", "accessscholarships.com",
  "scholarships360.org", "collegeraptor.com", "reddit.com", "quora.com", "facebook.com", "instagram.com",
  "linkedin.com", "x.com", "twitter.com", "tiktok.com", "youtube.com", "medium.com", "wikipedia.org", "ivyscholars.com",
  "scholarshipinstitute.org", "raise.me", "scholly.com", "myscholly.com", "appily.com", "collegevine.com", "usnews.com",
];

const SHORTENERS = ["bit.ly", "tinyurl.com", "goo.gl", "t.co", "ow.ly", "is.gd", "buff.ly", "rebrand.ly", "cutt.ly", "shorturl.at", "rb.gy", "tiny.cc"];

/** Hosted form and application platforms that real programs use as their application destination. */
export const APPLICATION_PLATFORMS = [
  "academicworks.com", "smapply.io", "smapply.org", "awardspring.com", "scholarshipuniverse.com", "communityforce.com",
  "kaleidoscope.com", "mykaleidoscope.com", "submittable.com", "jotform.com", "forms.gle", "docs.google.com", "formstack.com",
  "wufoo.com", "scholarshipamerica.org", "applyists.net", "fluidreview.com", "surveymonkey.com", "qualtrics.com", "slideroom.com",
];

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

const onDomain = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));

/** Registrable-ish domain (last two labels, or three for known second-level suffixes like k12.tx.us). */
export function baseDomain(host: string): string {
  const parts = host.split(".");
  if (parts.length <= 2) return host;
  if (host.endsWith(".us") && parts.length >= 4) return parts.slice(-4).join(".");
  const sld = parts.at(-2)!;
  if (["co", "com", "org", "edu", "gov", "ac", "net"].includes(sld) && parts.at(-1)!.length === 2) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

export function isDirectory(url: string): boolean {
  const h = hostOf(url);
  return Boolean(h && onDomain(h, DIRECTORY_DOMAINS));
}

/** What kind of organization a domain most likely belongs to. A hint only: the page content decides the sponsor. */
export function classifySource(url: string, sponsorHint = ""): SourceKind {
  const h = hostOf(url);
  if (!h) return "other";
  if (onDomain(h, DIRECTORY_DOMAINS)) return "directory";
  if (h.endsWith(".edu")) return "university";
  if (h.endsWith(".gov") || /\.(state|k12)\.[a-z]{2}\.us$/.test(h) || h.endsWith(".mil")) return "government";
  const s = `${h} ${sponsorHint}`.toLowerCase();
  if (/community foundation|communityfoundation|cfo?\b|giving|philanthrop/.test(s) && /foundation|giving/.test(s)) return "community_foundation";
  if (/foundation/.test(s)) return "foundation";
  if (/association|society|institute of|council|federation|league|academy|chapter/.test(s)) return "professional";
  if (h.endsWith(".org")) return "nonprofit";
  if (h.endsWith(".com")) return "company";
  return "other";
}

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: string };

/**
 * Basic safety for any URL we show as an official page or application
 * destination. Rejects non-https, raw IP hosts, embedded credentials, unusual
 * ports, link shorteners, and lookalike (punycode) domains.
 */
export function checkPublicUrl(raw: string): UrlCheck {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return { ok: false, reason: "not a valid URL" };
  }
  if (u.protocol !== "https:") return { ok: false, reason: "not https" };
  if (u.username || u.password) return { ok: false, reason: "contains credentials" };
  if (u.port && u.port !== "443") return { ok: false, reason: "unusual port" };
  const h = u.hostname.toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(":") || h === "localhost" || !h.includes(".")) return { ok: false, reason: "not a public domain name" };
  if (/(^|\.)xn--/.test(h)) return { ok: false, reason: "lookalike domain" };
  if (onDomain(h.replace(/^www\./, ""), SHORTENERS)) return { ok: false, reason: "link shortener" };
  if (u.href.length > 2000) return { ok: false, reason: "URL too long" };
  u.hash = "";
  return { ok: true, url: u.href };
}

/** Same page, ignoring scheme, www, trailing slash, fragment and common tracking parameters. */
export function urlKey(raw: string): string {
  try {
    const u = new URL(raw);
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$)/i.test(p)) u.searchParams.delete(p);
    const q = u.searchParams.toString();
    return `${u.hostname.replace(/^www\./, "").toLowerCase()}${u.pathname.replace(/\/+$/, "").toLowerCase()}${q ? `?${q}` : ""}`;
  } catch {
    return raw.toLowerCase();
  }
}

/**
 * Whether an application destination plausibly belongs to the program: the
 * same organization's domain, a known application platform, or a link that
 * appears on the official page itself.
 */
export function applicationDestinationOk(appUrl: string, officialUrl: string, pageText: string): { ok: boolean; reason?: string } {
  const c = checkPublicUrl(appUrl);
  if (!c.ok) return { ok: false, reason: c.reason };
  const a = hostOf(c.url)!;
  const o = hostOf(officialUrl) ?? "";
  if (baseDomain(a) === baseDomain(o)) return { ok: true };
  if (onDomain(a, APPLICATION_PLATFORMS)) return { ok: true };
  if (pageText.toLowerCase().includes(a)) return { ok: true };
  return { ok: false, reason: "application link is on an unrelated site that the official page does not mention" };
}
