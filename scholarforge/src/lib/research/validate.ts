/**
 * Stage B validation: turns a model's structured reading of an official page
 * into scholarship records, keeping only facts the page itself supports.
 *
 * Rules:
 *  - A program whose name does not appear on the fetched page is rejected.
 *  - Amounts, deadlines, dates and eligibility limits need a quote that appears
 *    on the page; without one the field becomes unknown (or the record is
 *    flagged), it is never kept on the model's word alone.
 *  - Directory pages are leads only and never verify anything.
 *  - Past deadlines are closed; a page about a past academic year never counts
 *    as proof that the program is open now.
 */
import { z } from "zod";
import { CONCEPTS, isConcept } from "@/lib/scholarships/concepts";
import { daysUntil } from "@/lib/scholarships/freshness";
import {
  CITIZENSHIP,
  GRADE_LEVELS,
  REQUIREMENT_KINDS,
  scholarshipSchema,
  type Scholarship,
  type SourceKind,
  type VerificationStatus,
} from "@/lib/scholarships/schema";
import { normalizeForMatch, quoteOnPage, quoteSupportsAmount, quoteSupportsDate } from "./evidence";
import { applicationDestinationOk, checkPublicUrl, classifySource, hostOf, urlKey } from "./sources";

// Lenient on purpose: anything malformed is caught by the checks below rather than failing the whole page.
const q = z.string().nullable().describe("Exact words copied from the page (one sentence or less), or null");
const isoDate = z.string().nullable().describe("YYYY-MM-DD, only if the page states the full date");

/** What the extraction model returns for one page. Kept flat and simple for structured outputs. */
export const extractionSchema = z.object({
  pageKind: z.enum(["single_program", "program_list", "not_a_scholarship", "expired_or_archived", "directory_listing"]),
  programs: z
    .array(
      z.object({
        name: z.string(),
        nameQuote: q,
        sponsor: z.string(),
        amountText: z.string().nullable(),
        amountMinUSD: z.number().nullable(),
        amountMaxUSD: z.number().nullable(),
        amountQuote: q,
        renewable: z.boolean().nullable(),
        deadlineText: z.string().nullable(),
        deadlineDate: isoDate,
        deadlineQuote: q,
        rolling: z.boolean(),
        opensDate: isoDate,
        opensQuote: q,
        academicYear: z.string().nullable().describe('Award year as "YYYY-YYYY" if the page states it'),
        academicYearQuote: q,
        gradeLevels: z.array(z.enum(GRADE_LEVELS)),
        gradeQuote: q,
        citizenship: z.array(z.enum(CITIZENSHIP)),
        citizenshipQuote: q,
        states: z.array(z.string()).describe("Two-letter U.S. state codes"),
        statesQuote: q,
        universities: z.array(z.string()),
        universitiesQuote: q,
        minGpa: z.number().nullable(),
        minGpaScale: z.number().nullable(),
        gpaQuote: q,
        financialNeed: z.enum(["required", "considered", "not_mentioned"]),
        needQuote: q,
        otherEligibility: z.array(z.string()),
        requirements: z.array(z.object({ kind: z.enum(REQUIREMENT_KINDS), label: z.string() })),
        applicationUrl: z.string().nullable(),
        applicationFeeRequired: z.boolean(),
        focus: z.array(z.string()),
        scope: z.enum(["national", "state", "university", "local"]),
      }),
    )
});
export type Extraction = z.infer<typeof extractionSchema>;
export type ExtractedProgram = Extraction["programs"][number];

export interface ValidationContext {
  officialUrl: string;
  /** Full text of the page as fetched by the server. */
  pageText: string;
  retrievedAt: string;
  /** The academic year the student needs, e.g. "2027-2028". */
  targetYear?: string;
  foundBy?: string;
  today: Date;
}

export type Rejection = { name: string; reason: RejectReason; detail?: string };
export type RejectReason =
  | "not_on_page"
  | "directory_only"
  | "not_a_scholarship"
  | "unsafe_url"
  | "application_fee"
  | "invalid_record"
  | "closed"
  | "wrong_academic_year";

export interface ValidationResult {
  records: Scholarship[];
  rejected: Rejection[];
}

const today0 = (d: Date) => d.toISOString().slice(0, 10);

/** Extracts the first year of an academic-year string like "2027-28", "2027–2028" or "Fall 2027". */
export function firstYear(s: string | null | undefined): number | null {
  const m = s?.match(/(20\d{2})/);
  return m ? Number(m[1]) : null;
}

export function stableId(officialUrl: string, name: string): string {
  const base = `${urlKey(officialUrl)}|${name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
  let h = 5381;
  for (let i = 0; i < base.length; i++) h = ((h << 5) + h + base.charCodeAt(i)) >>> 0;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `wr-${slug}-${h.toString(36)}`.slice(0, 80);
}

export function validateExtraction(x: Extraction, ctx: ValidationContext): ValidationResult {
  const out: ValidationResult = { records: [], rejected: [] };
  const page = normalizeForMatch(ctx.pageText);
  const official = checkPublicUrl(ctx.officialUrl);
  const host = hostOf(ctx.officialUrl) ?? "";

  if (!official.ok) {
    for (const p of x.programs) out.rejected.push({ name: p.name, reason: "unsafe_url", detail: official.reason });
    return out;
  }
  const kind: SourceKind = classifySource(ctx.officialUrl, x.programs[0]?.sponsor);
  if (kind === "directory" || x.pageKind === "directory_listing") {
    for (const p of x.programs) out.rejected.push({ name: p.name, reason: "directory_only", detail: host });
    return out;
  }
  if (x.pageKind === "not_a_scholarship") return out;

  for (const p of x.programs.slice(0, 8)) {
    const evidence: { field: string; quote: string; url: string }[] = [];
    const flags: string[] = [];
    const ok = (field: string, quote: string | null) => {
      if (quote && quoteOnPage(quote, page)) {
        evidence.push({ field, quote: quote.slice(0, 300), url: official.url });
        return true;
      }
      return false;
    };

    // Identity: the program must be named on the page.
    const named = ok("name", p.nameQuote) && normalizeForMatch(p.nameQuote ?? "").includes(normalizeForMatch(p.name).slice(0, 12));
    if (!named && !quoteOnPage(p.name, page)) {
      out.rejected.push({ name: p.name, reason: "not_on_page" });
      continue;
    }
    if (!named) evidence.push({ field: "name", quote: p.name.slice(0, 300), url: official.url });

    if (p.applicationFeeRequired) {
      out.rejected.push({ name: p.name, reason: "application_fee", detail: "Asks applicants to pay a fee" });
      continue;
    }

    // Amount.
    let minUSD = p.amountMinUSD;
    let maxUSD = p.amountMaxUSD;
    let amountText = p.amountText;
    if (amountText || minUSD != null || maxUSD != null) {
      const quoted = ok("amount", p.amountQuote);
      const numsOk =
        quoted &&
        [minUSD, maxUSD].every((n) => n == null || quoteSupportsAmount(p.amountQuote!, n)) &&
        (minUSD == null || maxUSD == null || minUSD <= maxUSD);
      if (!numsOk) {
        if (!quoted) amountText = null;
        minUSD = null;
        maxUSD = null;
        flags.push("amount_unconfirmed");
      }
      if ((maxUSD ?? 0) > 500_000) {
        minUSD = maxUSD = null;
        flags.push("amount_implausible");
      }
    }

    // Deadline and opening date.
    let deadlineDate = p.deadlineDate;
    let deadlineText = p.deadlineText;
    let rolling = p.rolling;
    let opensDate = p.opensDate;
    if (deadlineDate && !isRealDate(deadlineDate)) deadlineDate = null;
    if (opensDate && !isRealDate(opensDate)) opensDate = null;
    if (deadlineDate) {
      const quoted = ok("deadline", p.deadlineQuote);
      if (!quoted || !quoteSupportsDate(p.deadlineQuote!, deadlineDate) || !isRealDate(deadlineDate)) {
        deadlineDate = null;
        flags.push("deadline_unconfirmed");
        if (!quoted) deadlineText = null;
      }
    } else if (rolling) {
      if (!(ok("deadline", p.deadlineQuote) && /rolling|until (all )?funds|ongoing|year-round|any time/i.test(p.deadlineQuote ?? ""))) {
        rolling = false;
        flags.push("deadline_unconfirmed");
      }
    } else if (deadlineText) {
      if (!ok("deadline", p.deadlineQuote)) deadlineText = null;
    }
    if (opensDate && (!ok("opens", p.opensQuote) || !quoteSupportsDate(p.opensQuote!, opensDate) || !isRealDate(opensDate))) opensDate = null;
    if (opensDate && deadlineDate && opensDate > deadlineDate) {
      flags.push("inconsistent_dates");
      opensDate = null;
      deadlineDate = null;
    }
    if (deadlineDate && daysUntil(deadlineDate, ctx.today) > 550) {
      flags.push("deadline_far_future");
      deadlineDate = null;
    }

    // Academic year.
    let academicYear: string | null = null;
    if (p.academicYear && ok("academic_year", p.academicYearQuote)) academicYear = p.academicYear;
    const targetFirst = firstYear(ctx.targetYear);
    const pageFirst = firstYear(academicYear);
    if (targetFirst && pageFirst && pageFirst < targetFirst) {
      // A page for an earlier award year is not evidence that the current cycle is open.
      if (deadlineDate && daysUntil(deadlineDate, ctx.today) < 0) {
        out.rejected.push({ name: p.name, reason: "closed" });
        continue;
      }
      flags.push("earlier_academic_year");
      deadlineDate = null;
    }

    // Eligibility limits each need page evidence; otherwise they are kept but flagged.
    const unverifiedLimits: string[] = [];
    const limit = (present: boolean, field: string, quote: string | null) => {
      if (present && !ok(field, quote)) unverifiedLimits.push(field);
    };
    limit(p.gradeLevels.length > 0, "grade", p.gradeQuote);
    limit(p.citizenship.length > 0, "citizenship", p.citizenshipQuote);
    limit(p.states.length > 0, "state", p.statesQuote);
    limit(p.universities.length > 0, "university", p.universitiesQuote);
    limit(p.minGpa != null, "gpa", p.gpaQuote);
    limit(p.financialNeed === "required", "need", p.needQuote);
    if (unverifiedLimits.length) flags.push(`eligibility_unconfirmed:${unverifiedLimits.join(",")}`);

    // Application destination.
    let applicationUrl: string | null = null;
    if (p.applicationUrl) {
      const d = applicationDestinationOk(p.applicationUrl, official.url, ctx.pageText);
      if (d.ok) applicationUrl = checkPublicUrl(p.applicationUrl).ok ? (checkPublicUrl(p.applicationUrl) as { url: string }).url : null;
      else flags.push("suspicious_application_link");
    }

    // Status.
    let status: VerificationStatus;
    const dl = deadlineDate ? daysUntil(deadlineDate, ctx.today) : null;
    if (dl != null && dl < 0) status = "closed";
    else if (deadlineDate || rolling) {
      if (unverifiedLimits.length) status = "needs_info";
      else if (opensDate && daysUntil(opensDate, ctx.today) > 0) status = "upcoming_verified";
      else status = "open_verified";
    } else status = "deadline_unconfirmed";
    if (x.pageKind === "expired_or_archived" && status !== "closed") {
      flags.push("page_says_closed");
      status = deadlineDate ? "closed" : "deadline_unconfirmed";
    }

    const gpaScale = p.minGpaScale && p.minGpaScale >= 4 && p.minGpaScale <= 6 ? p.minGpaScale : 4;
    const candidate = {
      id: stableId(official.url, p.name),
      name: p.name.trim().slice(0, 160),
      provider: (p.sponsor || host).trim().slice(0, 160),
      url: official.url,
      sources: [{ url: official.url, label: host, checkedAt: today0(new Date(ctx.retrievedAt)) }],
      verifiedBy: "provider" as const,
      providerId: "web-research",
      scope: p.universities.length ? ("university" as const) : p.scope,
      award: { text: amountText?.slice(0, 200) ?? null, minUSD, maxUSD, renewable: p.renewable },
      deadline: { text: deadlineText?.slice(0, 200) ?? null, date: deadlineDate, rolling },
      eligibility: {
        gradeLevels: p.gradeLevels,
        citizenship: p.citizenship,
        states: p.states.map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z]{2}$/.test(x)),
        universities: p.universities.map((u) => u.trim().slice(0, 120)).filter(Boolean).slice(0, 10),
        minGpa: p.minGpa != null && p.minGpa > 0 && p.minGpa <= gpaScale ? { value: p.minGpa, scale: gpaScale } : null,
        financialNeed: p.financialNeed,
        other: p.otherEligibility.map((o) => o.trim().slice(0, 240)).filter(Boolean).slice(0, 8),
      },
      requirements: p.requirements.slice(0, 12).map((r) => ({ kind: r.kind, label: r.label.trim().slice(0, 200) })).filter((r) => r.label),
      focus: p.focus.filter(isConcept).filter((c) => c in CONCEPTS).slice(0, 6),
      verification: {
        status,
        method: "official_page_fetch" as const,
        checkedAt: ctx.retrievedAt,
        sourceKind: kind,
        evidence: evidence.slice(0, 30),
        flags,
        academicYear: academicYear?.slice(0, 20) ?? null,
        opensDate,
        applicationUrl,
        foundBy: ctx.foundBy,
      },
    };
    const parsed = scholarshipSchema.safeParse(candidate);
    if (!parsed.success) {
      out.rejected.push({ name: p.name, reason: "invalid_record", detail: parsed.error.issues[0]?.message });
      continue;
    }
    if (status === "closed") {
      out.rejected.push({ name: p.name, reason: "closed" });
      continue;
    }
    out.records.push(parsed.data);
  }
  return out;
}

function isRealDate(iso: string): boolean {
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}
