"use client";
/**
 * The founder's private operating dashboard: what AI costs, how much of the
 * work the verified catalog already does, and how visitors move through the
 * free product. Aggregate counts only; no student records are loaded.
 */
import { useEffect, useState } from "react";
import { Panel, SectionTitle } from "@/components/app/page";
import { cn } from "@/lib/utils";
import type { FunnelSummary } from "@/lib/analytics/events";

type Metrics = {
  days: number;
  ai: {
    month: string;
    monthUSD: number;
    todayUSD: number;
    monthCalls: number;
    todayCalls: number;
    inflightUSD: number;
    remainingUSD: number;
    monthlyBudgetUSD: number;
    dailyBudgetUSD: number;
    maxRequestsPerDay: number;
    emergencyStop: boolean;
    byKind: Record<string, { calls: number; costUSD: number; rows: number }>;
  };
  research: { sessions: number; costUSD: number; avgCostPerSessionUSD: number | null; verifiedFound: number; costPerVerifiedUSD: number | null };
  catalog: { size: number; active: number; reviewed: number; new7d: number; new30d: number };
  funnel: FunnelSummary;
};

const usd = (n: number | null) => (n === null ? "–" : `$${n.toFixed(n !== 0 && n < 1 ? 3 : 2)}`);
const pct = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);
const STEP_TEXT: Record<string, string> = {
  visit: "Visited",
  questionnaire_start: "Started questions",
  questionnaire_complete: "Finished questions",
  results_shown: "Saw matches",
  scholarship_saved: "Saved a scholarship",
  application_started: "Started an application",
};
const KIND_TEXT: Record<string, string> = {
  research: "Live research",
  reverify: "Re-verification",
  assistant: "Writing assistant",
  profile_extract: "Activity understanding",
  curation: "Curation drafts",
};
const SOURCE_TEXT: Record<string, string> = {
  instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", share: "Shared links", search: "Search", social: "Other social", direct: "Direct", other: "Other",
};
const FEEDBACK_TEXT: Record<string, string> = {
  excellent: "Excellent match", useful: "Useful", irrelevant: "Irrelevant", incorrect_eligibility: "Incorrect eligibility", expired: "Expired",
  broken_link: "Broken link", new_to_me: "New to them", applied: "Applied", awarded: "Awarded",
};

export function FounderMetrics() {
  const [m, setM] = useState<Metrics | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/api/founder/metrics?days=30")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setM)
      .catch(() => setFailed(true));
  }, []);

  if (!m) return <section className="mb-10"><SectionTitle>Operating costs</SectionTitle><p className="text-[13px] text-slate">{failed ? "Metrics couldn't be loaded." : "Loading metrics…"}</p></section>;

  const used = m.ai.monthlyBudgetUSD > 0 ? Math.min(1, m.ai.monthUSD / m.ai.monthlyBudgetUSD) : 1;
  const steps = m.funnel.steps;
  const top = Math.max(1, ...steps.map((s) => s.count));
  const completion = steps[1].count ? steps[2].count / steps[1].count : null;
  const sources = Object.entries(m.funnel.bySource).sort((a, b) => (b[1].visit ?? 0) - (a[1].visit ?? 0));
  const feedback = Object.entries(m.funnel.feedback).filter(([, n]) => n > 0);

  return (
    <>
      <section className="mb-10">
        <SectionTitle>Operating costs · {m.ai.month}</SectionTitle>
        <Panel className="px-4 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[13px] text-slate">
              <span className="text-[26px] font-semibold tabular-nums text-navy">{usd(m.ai.monthUSD)}</span> of {usd(m.ai.monthlyBudgetUSD)} this month
              {m.ai.emergencyStop ? <span className="ml-2 font-medium text-amber-700">AI paused by AI_EMERGENCY_STOP</span> : null}
            </p>
            <p className="text-[12.5px] text-slate">Today {usd(m.ai.todayUSD)} of {usd(m.ai.dailyBudgetUSD)} · {usd(m.ai.remainingUSD)} available now</p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="meter" aria-label="Monthly AI budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)}>
            <div className={cn("h-full rounded-full", used >= 0.9 ? "bg-amber-500" : "bg-brand")} style={{ width: `${used * 100}%` }} />
          </div>
          <p className="mt-2 text-[12px] text-slate">
            Computed from the token and search usage the API reported on each response, at list prices. The Anthropic Console shows the billed amount.
          </p>
          <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
            <Tile k="AI requests this month" v={m.ai.monthCalls.toLocaleString()} sub={`${m.ai.todayCalls} today, limit ${m.ai.maxRequestsPerDay}/day`} />
            <Tile k={`Research sessions (${m.days}d)`} v={String(m.research.sessions)} sub={usd(m.research.costUSD)} />
            <Tile k="Average cost per session" v={usd(m.research.avgCostPerSessionUSD)} />
            <Tile k="Cost per verified program" v={usd(m.research.costPerVerifiedUSD)} sub={`${m.research.verifiedFound} found live`} />
            <Tile k="Served without live research" v={pct(m.funnel.served.catalogOnlyShare)} sub={`${m.funnel.served.catalogOnly} of ${m.funnel.served.catalogOnly + m.funnel.served.withResearch} searches`} />
            <Tile k="Reserved in flight" v={usd(m.ai.inflightUSD)} />
          </dl>
          {Object.keys(m.ai.byKind).length ? (
            <table className="mt-4 w-full text-left text-[12.5px]">
              <thead className="text-slate"><tr><th className="py-1 font-normal">Feature</th><th className="py-1 text-right font-normal">Requests</th><th className="py-1 text-right font-normal">Cost this month</th></tr></thead>
              <tbody className="tabular-nums text-ink">
                {Object.entries(m.ai.byKind).map(([k, v]) => (
                  <tr key={k} className="border-t border-line"><td className="py-1.5">{KIND_TEXT[k] ?? k}</td><td className="py-1.5 text-right">{v.calls}</td><td className="py-1.5 text-right">{usd(v.costUSD)}</td></tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </Panel>
      </section>

      <section className="mb-10">
        <SectionTitle>Verified catalog</SectionTitle>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-5">
          <Tile k="Programs stored" v={String(m.catalog.size)} />
          <Tile k="Currently usable" v={String(m.catalog.active)} />
          <Tile k="New in 7 days" v={String(m.catalog.new7d)} />
          <Tile k="New in 30 days" v={String(m.catalog.new30d)} />
          <Tile k="Approved by you" v={String(m.catalog.reviewed)} />
        </dl>
        <p className="mt-2 text-[12.5px] text-slate">Each verified program is reused for every later student, so the cost per student falls as this grows.</p>
      </section>

      <section className="mb-10">
        <SectionTitle>Conversion funnel · last {m.days} days</SectionTitle>
        <Panel className="px-4 py-4">
          <ol className="space-y-2.5">
            {steps.map((s) => (
              <li key={s.event} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-[13px]" title={`${STEP_TEXT[s.event]}: ${s.count}`}>
                <span className="truncate text-slate">{STEP_TEXT[s.event]}</span>
                <span className="h-5 rounded bg-line/60">
                  <span className="block h-full rounded bg-brand/80" style={{ width: `${(s.count / top) * 100}%`, minWidth: s.count ? 4 : 0 }} />
                </span>
                <span className="w-24 text-right tabular-nums text-ink">
                  {s.count.toLocaleString()}
                  {s.rateFromPrevious !== null ? <span className="ml-1.5 text-slate">{pct(s.rateFromPrevious)}</span> : null}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[12.5px] text-slate">
            Questionnaire completion {pct(completion)} · {m.funnel.other.share} shares · {m.funnel.other.official_link_opened} official links opened · {m.funnel.other.results_zero} searches with no matches
          </p>
          {sources.length ? (
            <table className="mt-4 w-full text-left text-[12.5px]">
              <thead className="text-slate"><tr><th className="py-1 font-normal">Source</th><th className="py-1 text-right font-normal">Visits</th><th className="py-1 text-right font-normal">Finished questions</th><th className="py-1 text-right font-normal">Saved</th></tr></thead>
              <tbody className="tabular-nums text-ink">
                {sources.map(([src, c]) => (
                  <tr key={src} className="border-t border-line"><td className="py-1.5">{SOURCE_TEXT[src] ?? src}</td><td className="py-1.5 text-right">{c.visit ?? 0}</td><td className="py-1.5 text-right">{c.questionnaire_complete ?? 0}</td><td className="py-1.5 text-right">{c.scholarship_saved ?? 0}</td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3 text-[12.5px] text-slate">No visits counted yet. Tag campaign links with ?utm_source=instagram, tiktok or youtube.</p>
          )}
          <p className="mt-3 text-[11.5px] text-slate">Counts only: no identifiers, cookies or IP addresses are stored, browsers with Do Not Track or Global Privacy Control send nothing, and your own founder sessions aren&apos;t counted.</p>
        </Panel>
      </section>

      <section className="mb-10">
        <SectionTitle>Student feedback · last {m.days} days</SectionTitle>
        {feedback.length ? (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 lg:grid-cols-5">
            {feedback.map(([k, n]) => <Tile key={k} k={FEEDBACK_TEXT[k] ?? k} v={String(n)} />)}
          </dl>
        ) : (
          <p className="text-[13px] text-slate">No feedback from students yet. Labels chosen in a scholarship&apos;s detail panel are counted here.</p>
        )}
      </section>
    </>
  );
}

function Tile({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="bg-white px-3 py-3">
      <dt className="text-[11.5px] leading-tight text-slate">{k}</dt>
      <dd className="mt-1 text-[20px] font-semibold tabular-nums text-navy">{v}</dd>
      {sub ? <dd className="text-[11.5px] text-slate">{sub}</dd> : null}
    </div>
  );
}
