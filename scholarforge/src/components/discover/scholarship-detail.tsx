"use client";
/** Full detail for one recommendation. Used in the results panel and on mobile full-screen. */
import { track } from "@/lib/analytics/track";
import { AlertCircle, Check, CircleHelp, ExternalLink, X } from "lucide-react";
import type { Recommendation } from "@/lib/scholarships/ranking";
import { awardLabel, checkedLabel, deadlineLabel, flagText, verificationLabel } from "@/lib/scholarships/format";
import { FEEDBACK_LABELS, type FeedbackLabel } from "@/lib/scholarships/schema";
import { cn } from "@/lib/utils";

export const FEEDBACK_TEXT: Record<FeedbackLabel, string> = {
  excellent: "Excellent match", useful: "Useful", irrelevant: "Irrelevant", incorrect_eligibility: "Incorrect eligibility", expired: "Expired", broken_link: "Broken link", new_to_me: "Didn't know about it",
  applied: "Applied", awarded: "Awarded",
};
const EVIDENCE_FIELD: Record<string, string> = {
  name: "Program", amount: "Award", deadline: "Deadline", opens: "Opens", academic_year: "Award year", grade: "Grade level",
  citizenship: "Citizenship", state: "Residency", university: "College", gpa: "GPA", need: "Financial need",
};
const BAND: Record<Recommendation["band"], string> = { strong: "Strong fit", good: "Good fit", possible: "Possible fit" };

export function ScholarshipDetail({
  rec, saved, onSave, onPlan, onClose, feedback, onFeedback,
}: {
  rec: Recommendation;
  saved: boolean;
  onSave: () => void;
  onPlan: () => void;
  onClose: () => void;
  feedback?: FeedbackLabel[];
  onFeedback?: (l: FeedbackLabel) => void;
}) {
  const s = rec.scholarship;
  return (
    <article className="flex h-full flex-col" aria-labelledby="detail-title">
      <header className="flex items-start gap-3 border-b border-line px-6 py-5">
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] text-slate">{s.provider}</p>
          <h2 id="detail-title" className="mt-0.5 text-[20px] font-semibold leading-snug tracking-[-0.01em] text-navy">{s.name}</h2>
        </div>
        <button type="button" aria-label="Close details" onClick={onClose} className="rounded-lg p-2 text-slate transition-colors hover:bg-mist hover:text-ink"><X className="size-4" /></button>
      </header>

      <div className="scroll-thin flex-1 space-y-7 overflow-y-auto px-6 py-6">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line text-[13px]">
          {[
            ["Award", awardLabel(s) + (s.award.renewable ? " · renewable" : "")],
            ["Deadline", deadlineLabel(s, rec.deadline)],
            ["Fit", BAND[rec.band]],
            ["Effort", rec.effort[0].toUpperCase() + rec.effort.slice(1)],
          ].map(([k, v]) => (
            <div key={k} className="bg-white px-4 py-3">
              <dt className="text-slate">{k}</dt>
              <dd className="mt-0.5 font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>

        {s.summary ? <p className="text-[14.5px] leading-relaxed text-ink/80">{s.summary}</p> : null}

        {rec.worth?.length ? (
          <section>
            <h3 className="text-[13px] font-medium text-ink">Why it&apos;s worth considering</h3>
            <ul className="mt-2 space-y-1.5 text-[14px] text-ink/80">
              {rec.worth.map((w) => (
                <li key={w} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-brand" /> {w}</li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <h3 className="text-[13px] font-medium text-ink">Why it matches you</h3>
          <ul className="mt-2 space-y-1.5 text-[14px] text-ink/80">
            {rec.reasons.map((r) => (
              <li key={r} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-brand" /> {r}</li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-slate">Fit describes how closely the program&apos;s stated focus matches your profile. It isn&apos;t a chance of winning.</p>
        </section>

        <section>
          <h3 className="text-[13px] font-medium text-ink">Eligibility</h3>
          <ul className="mt-2 space-y-1.5 text-[14px]">
            {rec.eligibility.results.map((r) => (
              <li key={r.rule} className="flex gap-2 text-ink/80">
                {r.outcome === "met" ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <CircleHelp className="mt-0.5 size-4 shrink-0 text-amber-600" />}
                {r.explanation}
              </li>
            ))}
            {rec.eligibility.toConfirm.map((t) => (
              <li key={t} className="flex gap-2 text-ink/80"><CircleHelp className="mt-0.5 size-4 shrink-0 text-amber-600" /> To confirm: {t}</li>
            ))}
            {!rec.eligibility.results.length && !rec.eligibility.toConfirm.length ? <li className="text-slate">No specific eligibility rules are recorded. Check the official page.</li> : null}
          </ul>
        </section>

        {s.requirements.length ? (
          <section>
            <h3 className="text-[13px] font-medium text-ink">What the application asks for</h3>
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line text-[14px]">
              {s.requirements.map((r, i) => (
                <li key={i} className="px-4 py-2.5 text-ink/85">{r.label}{r.detail ? <span className="block text-[13px] text-slate">{r.detail}</span> : null}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {s.verification ? (
          <section aria-labelledby="verify-title">
            <h3 id="verify-title" className="text-[13px] font-medium text-ink">How this was verified</h3>
            <p className="mt-1 text-[13.5px] text-ink/80">
              {verificationLabel(s)?.text}. ScholarForge opened the official page on{" "}
              {new Date(s.verification.checkedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} and kept only facts the page states. Quotes from the page:
            </p>
            <ul className="mt-2 space-y-2 text-[13px]">
              {s.verification.evidence.filter((e) => e.field !== "name").map((e, i) => (
                <li key={i} className="border-l-2 border-line pl-3">
                  <span className="text-slate">{EVIDENCE_FIELD[e.field] ?? e.field}: </span>
                  <q className="text-ink/85">{e.quote}</q>{" "}
                  <a href={e.url} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-slate underline decoration-line underline-offset-2 hover:text-ink">source</a>
                </li>
              ))}
            </ul>
            {s.verification.flags.length ? (
              <ul className="mt-3 space-y-1 text-[13px] text-amber-800">
                {s.verification.flags.map((f) => (
                  <li key={f} className="flex gap-2"><AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {flagText(f)}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        <section className="rounded-xl bg-mist/70 px-4 py-3 text-[12.5px] leading-relaxed text-slate">
          <p className="flex items-center gap-1.5 font-medium text-ink/80">
            {rec.stale ? <AlertCircle className="size-3.5 text-amber-600" /> : <Check className="size-3.5 text-emerald-600" />} Source checked {checkedLabel(s)}
            {rec.stale ? " · needs re-checking" : ""}
          </p>
          <ul className="mt-1 space-y-0.5">
            {s.sources.map((src) => (
              <li key={src.url} className="truncate"><a href={src.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line underline-offset-2 hover:text-ink">{src.label ?? new URL(src.url).hostname}</a> · {src.checkedAt}</li>
            ))}
          </ul>
          <p className="mt-1">Details change every year. Always confirm on the official page before applying.</p>
        </section>

        {onFeedback ? (
          <section>
            <h3 className="text-[13px] font-medium text-ink">Founder feedback</h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {FEEDBACK_LABELS.map((l) => (
                <button key={l} type="button" aria-pressed={feedback?.includes(l)} onClick={() => onFeedback(l)} className={cn("h-8 rounded-lg border px-2.5 text-[12.5px] transition-colors", feedback?.includes(l) ? "border-navy bg-navy text-white" : "border-line bg-white text-ink/80 hover:border-slate-300")}>
                  {FEEDBACK_TEXT[l]}
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-line px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <a href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => track("official_link_opened")} className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-4 text-[14px] font-medium text-white">
          Official page <ExternalLink className="size-3.5" />
        </a>
        {s.verification?.applicationUrl && s.verification.applicationUrl !== s.url ? (
          <a href={s.verification.applicationUrl} target="_blank" rel="noopener noreferrer" onClick={() => track("official_link_opened")} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line px-3 text-[14px] text-ink hover:border-slate-300">
            Application <ExternalLink className="size-3.5" />
          </a>
        ) : null}
        <button type="button" onClick={onSave} aria-pressed={saved} className={cn("h-11 rounded-xl border px-4 text-[14px] transition-colors", saved ? "border-brand/40 bg-brand/[0.06] text-brand" : "border-line text-ink hover:border-slate-300")}>
          {saved ? "Saved" : "Save"}
        </button>
        <button type="button" onClick={onPlan} className="h-11 rounded-xl px-3 text-[14px] text-ink underline decoration-line underline-offset-4 hover:decoration-ink">Plan this application</button>
      </footer>
    </article>
  );
}
