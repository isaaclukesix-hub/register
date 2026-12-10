/**
 * Evidence checks. A fact extracted by a model is only accepted when the quote
 * offered for it appears on the fetched official page. This is what keeps a
 * model's paraphrase or invention from becoming a "verified" field.
 */

/** Normalizes text so formatting differences (quotes, dashes, spacing, case, markdown) don't defeat matching. */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/ /g, " ")
    .replace(/[*_`#>|]+/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when every part of the quote (split at ellipses) appears in the page,
 * in order. Very short quotes are rejected: they would match almost anything.
 */
export function quoteOnPage(quote: string | null | undefined, normalizedPage: string): boolean {
  if (!quote) return false;
  const parts = normalizeForMatch(quote)
    .split(/\s*(?:\.\.\.|…)\s*/)
    .map((p) => p.replace(/^["'\s]+|["'\s]+$/g, ""))
    .filter(Boolean);
  if (!parts.length || parts.join(" ").length < 6) return false;
  let from = 0;
  for (const p of parts) {
    const i = normalizedPage.indexOf(p, from);
    if (i < 0) return false;
    from = i + p.length;
  }
  return true;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Whether a quote states the given ISO date (by month name or numeric form, and day). The year must match when the quote has one. */
export function quoteSupportsDate(quote: string, iso: string): boolean {
  const q = normalizeForMatch(quote);
  const [y, m, d] = iso.split("-").map(Number);
  const month = MONTHS[m - 1];
  const day = String(d);
  const named = new RegExp(`\\b(${month}|${month.slice(0, 3)}\\.?)\\s+${day}(st|nd|rd|th)?\\b`).test(q) || new RegExp(`\\b${day}(st|nd|rd|th)?\\s+(of\\s+)?(${month}|${month.slice(0, 3)})\\b`).test(q);
  const numeric = new RegExp(`\\b0?${m}[/.-]0?${d}([/.-](${y}|${String(y).slice(2)}))?\\b`).test(q) || q.includes(iso);
  if (!named && !numeric) return false;
  const years = q.match(/\b20\d{2}\b/g);
  return !years || years.includes(String(y));
}

/** Whether a quote states the given dollar amount (e.g. 2500 matches "$2,500" or "$2.5K"). */
export function quoteSupportsAmount(quote: string, usd: number): boolean {
  const q = normalizeForMatch(quote).replace(/,/g, "");
  const nums = [...q.matchAll(/\$\s?(\d+(?:\.\d+)?)\s?(k|thousand|million|m)?\b/g)].map((x) => {
    const n = Number(x[1]);
    const unit = x[2];
    return unit === "k" || unit === "thousand" ? n * 1000 : unit === "m" || unit === "million" ? n * 1_000_000 : n;
  });
  const words = [...q.matchAll(/\b(\d+(?:\.\d+)?)\s?(dollars|usd)\b/g)].map((x) => Number(x[1]));
  return [...nums, ...words].some((n) => Math.abs(n - usd) < 0.5);
}
