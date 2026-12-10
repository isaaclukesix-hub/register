"use client";
import { track } from "@/lib/analytics/track";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bookmark, BookmarkCheck, Columns3, Search, Share2, SlidersHorizontal, X } from "lucide-react";
import type { RecCategory, Recommendation, SortKey } from "@/lib/scholarships/ranking";
import { CATEGORY_LABELS, REC_CATEGORIES, sortRecommendations } from "@/lib/scholarships/ranking";
import { awardLabel, deadlineLabel, verificationLabel } from "@/lib/scholarships/format";
import { CONCEPTS, isConcept } from "@/lib/scholarships/concepts";
import type { FeedbackLabel } from "@/lib/scholarships/schema";
import { duration, ease } from "@/lib/motion/tokens";
import { cn } from "@/lib/utils";
import { ResearchStatus } from "./research-status";
import { ScholarshipDetail } from "./scholarship-detail";
import type { ResearchState } from "./use-discovery";

type Filter = "all" | "saved" | "eligible" | "closing";
const PAGE = 25;
const BAND_DOT: Record<Recommendation["band"], string> = { strong: "bg-brand", good: "bg-electric", possible: "bg-slate-300" };
const BAND_TEXT: Record<Recommendation["band"], string> = { strong: "Strong fit", good: "Good fit", possible: "Possible fit" };

const TONE: Record<"ok" | "info" | "warn", string> = { ok: "text-emerald-700", info: "text-slate", warn: "text-amber-700" };

export function Results({
  recs, browse = [], excluded, sourcesFailed, totalRecords, saved, toggleSave, onPlan, onEdit, founder, feedback, onFeedback,
  research, partial, onCancelResearch, onRetryResearch, onDeepResearch,
}: {
  recs: Recommendation[];
  browse?: Recommendation[];
  research?: ResearchState;
  /** True while live research may still add results. */
  partial?: boolean;
  onCancelResearch?: () => void;
  onRetryResearch?: () => void;
  onDeepResearch?: () => void;
  excluded: { id: string; name: string; reason: string }[];
  sourcesFailed: number;
  totalRecords: number;
  saved: string[];
  toggleSave: (id: string) => void;
  onPlan: (id: string) => void;
  onEdit: () => void;
  founder: boolean;
  feedback: Record<string, FeedbackLabel[]>;
  onFeedback: (id: string, l: FeedbackLabel) => void;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<SortKey>("relevance");
  const [openId, setOpenId] = useState<string | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [shared, setShared] = useState(false);
  const [cat, setCat] = useState<RecCategory | null>(null);

  const catCounts = useMemo(() => {
    const c = Object.fromEntries(REC_CATEGORIES.map((k) => [k, 0])) as Record<RecCategory, number>;
    for (const r of recs) for (const k of r.categories ?? []) c[k]++;
    return c;
  }, [recs]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = recs.filter((r) => {
      if (cat && !(r.categories ?? []).includes(cat)) return false;
      if (filter === "saved" && !saved.includes(r.scholarship.id)) return false;
      if (filter === "eligible" && r.eligibility.status !== "eligible") return false;
      if (filter === "closing" && r.deadline !== "closing_soon") return false;
      if (!s) return true;
      return `${r.scholarship.name} ${r.scholarship.provider} ${r.scholarship.summary ?? ""}`.toLowerCase().includes(s);
    });
    return sortRecommendations(filtered, sort);
  }, [recs, q, filter, sort, saved, cat]);

  const open = recs.find((r) => r.scholarship.id === openId) ?? browse.find((r) => r.scholarship.id === openId) ?? null;
  const researching = research?.status === "running";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const share = async () => {
    // Privacy-safe: counts and focus areas only, no personal details.
    const areas = [...new Set(recs.flatMap((r) => r.scholarship.focus).filter(isConcept))].slice(0, 3).map((c) => CONCEPTS[c].toLowerCase());
    const text = `ScholarForge found ${recs.length} scholarship${recs.length === 1 ? "" : "s"} that fit my profile${areas.length ? `, including ${areas.join(", ")}` : ""}.`;
    // ?ref=share lets the visit count as a referral (a source bucket only; no one is identified).
    const url = `${window.location.origin}/discover?ref=share`;
    try {
      if (navigator.share) await navigator.share({ text, url });
      else await navigator.clipboard.writeText(`${text} ${url}`);
      setShared(true);
      track("share");
    } catch {}
  };

  const researchBox = research ? (
    <ResearchStatus research={research} onCancel={onCancelResearch ?? (() => {})} onRetry={onRetryResearch ?? (() => {})} onDeep={founder ? onDeepResearch : undefined} />
  ) : null;

  if (!recs.length && !browse.length)
    return (
      <EmptyResults totalRecords={totalRecords} excluded={excluded} sourcesFailed={sourcesFailed} onEdit={onEdit} researching={researching || Boolean(partial)}>
        {researchBox}
      </EmptyResults>
    );

  return (
    <div className="mx-auto w-full max-w-[1120px] px-5 pb-24 pt-8 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[38px] leading-[1.02] tracking-[-0.02em] text-navy sm:text-[52px]">
            {recs.length} scholarship{recs.length === 1 ? "" : "s"} for you{researching ? " so far" : ""}
          </h1>
          <p className="mt-2 text-[14.5px] text-slate">
            Ranked by how well each program fits your answers.{browse.length ? ` ${browse.length} more to check below.` : ""} {excluded.length ? `${excluded.length} more didn't fit your eligibility or had closed.` : ""}
            {sourcesFailed ? ` ${sourcesFailed} source${sourcesFailed === 1 ? " was" : "s were"} unavailable; results may be incomplete.` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onEdit} className="h-10 rounded-xl px-3 text-[13.5px] text-slate hover:text-ink">Edit answers</button>
          <button type="button" onClick={share} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[13.5px] text-ink hover:border-slate-300">
            <Share2 className="size-3.5" /> {shared ? "Copied" : "Share"}
          </button>
        </div>
      </div>

      {researchBox}

      {/* Filters live in one row above the list. */}
      <div className="sticky top-14 z-10 -mx-5 mt-8 flex flex-wrap items-center gap-2 border-b border-line bg-[#f7f9fc]/90 px-5 py-3 backdrop-blur">
        <label className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Search results" aria-label="Search results" className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-[14px] outline-none focus:border-brand/60 focus:ring-4 focus:ring-brand/10" />
        </label>
        <div role="tablist" aria-label="Filter" className="flex rounded-xl border border-line bg-white p-1">
          {([["all", "All"], ["eligible", "Eligible"], ["closing", "Closing soon"], ["saved", `Saved${saved.length ? ` (${saved.length})` : ""}`]] as [Filter, string][]).map(([f, l]) => (
            <button key={f} role="tab" aria-selected={filter === f} onClick={() => { setFilter(f); setLimit(PAGE); }} className={cn("relative h-8 rounded-lg px-3 text-[13px] transition-colors", filter === f ? "text-white" : "text-slate hover:text-ink")}>
              {filter === f ? <motion.span layoutId="filter-pill" className="absolute inset-0 rounded-lg bg-navy" transition={{ duration: duration.standard, ease: ease.out }} /> : null}
              <span className="relative">{l}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[13px] text-slate">
          <SlidersHorizontal className="size-3.5" />
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-10 rounded-xl border border-line bg-white px-2 text-[13.5px] text-ink">
            <option value="relevance">Best fit</option>
            <option value="deadline">Deadline</option>
            <option value="amount">Award amount</option>
            <option value="effort">Least effort</option>
          </select>
        </label>
      </div>

      {REC_CATEGORIES.some((k) => catCounts[k] > 0) ? (
        <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pt-3 pb-1 [scrollbar-width:none]" role="group" aria-label="Categories">
          {REC_CATEGORIES.filter((k) => catCounts[k] > 0).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={cat === k}
              onClick={() => { setCat(cat === k ? null : k); setLimit(PAGE); }}
              className={cn("h-8 shrink-0 rounded-full border px-3 text-[12.5px] transition-colors", cat === k ? "border-navy bg-navy text-white" : "border-line bg-white text-ink/80 hover:border-slate-300")}
            >
              {CATEGORY_LABELS[k]} <span className={cat === k ? "text-white/70" : "text-slate"}>{catCounts[k]}</span>
            </button>
          ))}
        </div>
      ) : null}

      <ul className="mt-2 divide-y divide-line" aria-label="Scholarships">
        <AnimatePresence initial={false}>
          {list.slice(0, limit).map((r) => {
            const s = r.scholarship;
            const isSaved = saved.includes(s.id);
            return (
              <motion.li key={s.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.standard, ease: ease.out }}>
                <div className={cn("group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-4 sm:grid-cols-[minmax(0,1fr)_9rem_10rem_auto]", openId === s.id && "bg-white/70")}>
                  <button type="button" onClick={() => setOpenId(s.id)} className="min-w-0 text-left">
                    <span className="flex items-center gap-2 text-[12px] text-slate">
                      <span className={cn("size-1.5 rounded-full", BAND_DOT[r.band])} /> {BAND_TEXT[r.band]}
                      {r.eligibility.status === "needs_confirmation" ? <span>· Some eligibility to confirm</span> : null}
                      {verificationLabel(s) ? <span className={cn("max-sm:hidden", TONE[verificationLabel(s)!.tone])}>· {verificationLabel(s)!.text}</span> : null}
                    </span>
                    <span className="mt-0.5 block truncate text-[16px] font-medium text-navy group-hover:underline group-hover:decoration-line group-hover:underline-offset-4">{s.name}</span>
                    <span className="block truncate text-[13px] text-slate">{r.reasons[0] ?? s.provider}</span>
                  </button>
                  <span className="hidden text-[14px] tabular-nums text-ink sm:block">{awardLabel(s)}</span>
                  <span className={cn("hidden text-[13px] sm:block", r.deadline === "closing_soon" ? "text-amber-700" : "text-slate")}>{deadlineLabel(s, r.deadline)}</span>
                  <div className="row-span-2 flex items-center gap-1 sm:row-span-1">
                    <label className="hidden items-center gap-1 rounded-lg px-2 py-1 text-[12px] text-slate hover:text-ink md:flex">
                      <input type="checkbox" className="size-3.5 accent-[var(--color-brand)]" checked={compare.includes(s.id)} disabled={!compare.includes(s.id) && compare.length >= 3} onChange={() => setCompare((c) => (c.includes(s.id) ? c.filter((x) => x !== s.id) : [...c, s.id]))} /> Compare
                    </label>
                    <button type="button" aria-label={isSaved ? `Unsave ${s.name}` : `Save ${s.name}`} aria-pressed={isSaved} onClick={() => toggleSave(s.id)} className={cn("rounded-lg p-2.5 transition-colors", isSaved ? "text-brand" : "text-slate hover:bg-white hover:text-ink")}>
                      {isSaved ? <BookmarkCheck className="size-[18px]" /> : <Bookmark className="size-[18px]" />}
                    </button>
                  </div>
                  <span className="text-[13px] text-slate sm:hidden">{awardLabel(s)} · {deadlineLabel(s, r.deadline)}</span>
                </div>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {list.length > limit ? (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="h-10 rounded-xl border border-line bg-white px-4 text-[13.5px] text-ink hover:border-slate-300">Show {Math.min(PAGE, list.length - limit)} more</button>
        </div>
      ) : null}
      {!list.length ? <p className="py-16 text-center text-[14px] text-slate">{recs.length ? "Nothing matches these filters." : "No confirmed matches yet."}</p> : null}

      {browse.length ? (
        <section className="mt-12" aria-labelledby="browse-title">
          <h2 id="browse-title" className="text-[17px] font-semibold text-navy">Programs to check: deadline not confirmed</h2>
          <p className="mt-1 max-w-2xl text-[13.5px] text-slate">
            These programs are real and appear on their sponsors&apos; official pages, but we couldn&apos;t confirm this year&apos;s deadline. They aren&apos;t recommendations yet. Check the official page before you spend time on them.
          </p>
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
            {browse.map((r) => (
              <li key={r.scholarship.id}>
                <button type="button" onClick={() => setOpenId(r.scholarship.id)} className="flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-mist/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-medium text-navy">{r.scholarship.name}</span>
                    <span className="block truncate text-[12.5px] text-slate">{r.scholarship.provider}</span>
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink/80">{awardLabel(r.scholarship)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {excluded.length ? (
        <details className="mt-10 text-[13.5px] text-slate">
          <summary className="cursor-pointer text-ink/80">Why {excluded.length} other program{excluded.length === 1 ? " was" : "s were"} set aside</summary>
          <ul className="mt-3 space-y-1.5">{excluded.map((x) => <li key={x.id}><span className="text-ink/80">{x.name}</span>: {x.reason}</li>)}</ul>
        </details>
      ) : null}

      {/* Compare tray */}
      <AnimatePresence>
        {compare.length >= 2 ? (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ duration: duration.standard, ease: ease.out }} className="fixed inset-x-0 bottom-5 z-30 mx-auto flex w-fit items-center gap-3 rounded-2xl bg-navy px-4 py-2.5 text-[13.5px] text-white shadow-pop">
            {compare.length} selected
            <button type="button" onClick={() => setShowCompare(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-medium text-navy"><Columns3 className="size-3.5" /> Compare</button>
            <button type="button" aria-label="Clear comparison" onClick={() => setCompare([])} className="text-white/60 hover:text-white"><X className="size-4" /></button>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {showCompare ? <CompareDialog recs={recs.filter((r) => compare.includes(r.scholarship.id))} onClose={() => setShowCompare(false)} /> : null}

      {/* Detail: side panel on wide screens, full screen on phones. */}
      <AnimatePresence>
        {open ? (
          <div className="fixed inset-0 z-40">
            <motion.div className="absolute inset-0 bg-navy/20 max-md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpenId(null)} />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={open.scholarship.name}
              initial={{ x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 40, opacity: 0 }}
              transition={{ duration: duration.standard, ease: ease.out }}
              className="absolute inset-0 bg-white md:inset-y-2 md:left-auto md:right-2 md:w-[480px] md:rounded-2xl md:shadow-pop"
            >
              <ScholarshipDetail
                rec={open}
                saved={saved.includes(open.scholarship.id)}
                onSave={() => toggleSave(open.scholarship.id)}
                onPlan={() => onPlan(open.scholarship.id)}
                onClose={() => setOpenId(null)}
                feedback={feedback[open.scholarship.id]}
                onFeedback={founder ? (l) => onFeedback(open.scholarship.id, l) : undefined}
              />
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function CompareDialog({ recs, onClose }: { recs: Recommendation[]; onClose: () => void }) {
  const rows: [string, (r: Recommendation) => string][] = [
    ["Award", (r) => awardLabel(r.scholarship)],
    ["Deadline", (r) => deadlineLabel(r.scholarship, r.deadline)],
    ["Fit", (r) => BAND_TEXT[r.band]],
    ["Eligibility", (r) => (r.eligibility.status === "eligible" ? "Meets recorded rules" : "Some to confirm")],
    ["Effort", (r) => r.effort],
    ["Asks for", (r) => r.scholarship.requirements.map((x) => x.label).join(", ") || "Not recorded"],
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/30 p-4" role="dialog" aria-modal="true" aria-label="Compare scholarships" onClick={onClose}>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: duration.standard, ease: ease.out }} className="max-h-[85dvh] w-full max-w-3xl overflow-auto rounded-2xl bg-white shadow-pop" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-semibold text-navy">Compare</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-2 text-slate hover:bg-mist"><X className="size-4" /></button>
        </div>
        <table className="w-full text-left text-[13.5px]">
          <thead>
            <tr><th className="w-28 px-5 py-3" />{recs.map((r) => <th key={r.scholarship.id} className="px-4 py-3 align-bottom font-medium text-navy">{r.scholarship.name}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(([k, f]) => (
              <tr key={k} className="border-t border-line align-top"><th className="px-5 py-3 font-normal text-slate">{k}</th>{recs.map((r) => <td key={r.scholarship.id} className="px-4 py-3 text-ink/85">{f(r)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </motion.div>
    </div>
  );
}

function EmptyResults({
  totalRecords, excluded, sourcesFailed, onEdit, researching, children,
}: {
  totalRecords: number;
  excluded: { id: string; name: string; reason: string }[];
  sourcesFailed: number;
  onEdit: () => void;
  researching?: boolean;
  children?: React.ReactNode;
}) {
  if (researching)
    return (
      <div className="mx-auto max-w-[640px] px-5 py-16 sm:py-24">
        <h1 className="text-center font-display text-[38px] leading-[1.05] tracking-[-0.02em] text-navy sm:text-[46px]">Checking official sources</h1>
        <p className="mx-auto mt-3 max-w-md text-center text-[15px] text-slate">
          Nothing in the verified catalog fits yet, so ScholarForge is searching official sites now. Programs appear here as each one is confirmed.
        </p>
        {children}
      </div>
    );
  return (
    <div className="mx-auto max-w-[600px] px-5 py-20 text-center sm:py-28">
      <h1 className="font-display text-[38px] leading-[1.05] tracking-[-0.02em] text-navy sm:text-[46px]">
        {totalRecords === 0 ? "No verified scholarships are connected yet." : "Nothing fits these answers yet."}
      </h1>
      <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-slate text-pretty">
        {totalRecords === 0
          ? "ScholarForge only recommends scholarships it has checked against an official source, and none are loaded on this site right now. We'd rather show nothing than show you something made up."
          : `We checked ${totalRecords} verified program${totalRecords === 1 ? "" : "s"}. ${excluded.length ? `${excluded.length} didn't match your eligibility or had closed.` : ""} Adding activities or colleges can surface more.`}
        {sourcesFailed ? ` ${sourcesFailed} source${sourcesFailed === 1 ? " was" : "s were"} unavailable.` : ""}
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <button type="button" onClick={onEdit} className="h-11 rounded-xl bg-navy px-5 text-[14.5px] font-medium text-white">Edit my answers</button>
        <a href="/app" className="inline-flex h-11 items-center rounded-xl px-4 text-[14px] text-ink underline decoration-line underline-offset-4">Build my transcript and résumé meanwhile</a>
      </div>
      {children ? <div className="text-left">{children}</div> : null}
      {excluded.length ? (
        <ul className="mx-auto mt-10 max-w-md space-y-1.5 text-left text-[13.5px] text-slate">{excluded.map((x) => <li key={x.id}><span className="text-ink/80">{x.name}</span>: {x.reason}</li>)}</ul>
      ) : null}
    </div>
  );
}
