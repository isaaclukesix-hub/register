"use client";
/**
 * Founder-only research diagnostics: configuration and spend, the last
 * research session's report, and curation of the shared research catalog.
 * The founder's profile is never shown or stored here; the report holds
 * counts, the searches the research model ran, and the pages it checked.
 */
import { useCallback, useEffect, useState } from "react";
import { Check, ExternalLink, RefreshCw, Trash2 } from "lucide-react";
import { Panel, SectionTitle } from "@/components/app/page";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/overlay";
import { awardLabel, deadlineLabel, verificationLabel } from "@/lib/scholarships/format";
import { deadlineState } from "@/lib/scholarships/freshness";
import type { Scholarship } from "@/lib/scholarships/schema";
import type { ResearchReport } from "@/lib/research/engine";
import { REPORT_KEY } from "@/components/discover/use-discovery";

type Status = {
  enabled: boolean;
  apiKeyPresent: boolean;
  publicAccess: boolean;
  emergencyStop: boolean;
  researchModel: string;
  extractionModel: string;
  modes: Record<"standard" | "deep", { maxSearches: number; maxFetches: number; maxCostUSD: number; maxTokens: number; timeoutMs: number }>;
  spend: { todayUSD: number; monthUSD: number; dailyBudgetUSD: number; monthlyBudgetUSD: number; emergencyStop: boolean };
  coverageDays: number;
  skipWhenMatches: number;
  store: string;
  catalogSize: number;
};

const usd = (n: number) => `$${n.toFixed(n < 1 ? 3 : 2)}`;

export function FounderResearch() {
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [report, setReport] = useState<ResearchReport | null>(null);
  const [records, setRecords] = useState<Scholarship[] | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [s, c] = await Promise.all([
      fetch("/api/research/status").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/research/catalog").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    setStatus(s);
    setRecords(c?.records ?? []);
  }, []);

  useEffect(() => {
    void load();
    try {
      setReport(JSON.parse(window.localStorage.getItem(REPORT_KEY) || "null"));
    } catch {}
  }, [load]);

  async function approve(id: string) {
    const r = await fetch("/api/research/catalog", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve", id }) });
    if (r.ok) void load();
    else toast({ kind: "error", title: "Couldn't approve that record" });
  }
  async function remove(id: string) {
    const r = await fetch(`/api/research/catalog?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) void load();
    else toast({ kind: "error", title: "Couldn't remove that record" });
  }
  async function reverify() {
    setBusy(true);
    const r = await fetch("/api/research/reverify", { method: "POST" });
    const body = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return toast({ kind: "error", title: body.error ?? "Re-verification failed" });
    toast({ kind: "success", title: `Re-checked ${body.checked}: ${body.refreshed} refreshed, ${body.closed} closed, ${body.broken} broken, ${body.missing} missing (${usd(body.costUSD)})` });
    void load();
  }

  const ready = status?.enabled && status.apiKeyPresent && !status.emergencyStop && !status.spend.emergencyStop;
  return (
    <>
      <section className="mb-10">
        <SectionTitle action={<ButtonLink href="/discover" size="xs" variant="ghost">Run research in discovery</ButtonLink>}>Live research</SectionTitle>
        {status ? (
          <Panel className="px-4 py-4 text-[13px]">
            <p className={ready ? "font-medium text-emerald-700" : "font-medium text-amber-700"}>
              {status.emergencyStop || status.spend.emergencyStop
                ? `Paused by ${status.emergencyStop ? "RESEARCH_EMERGENCY_STOP" : "AI_EMERGENCY_STOP"}.`
                : !status.enabled
                  ? "Off. Set SCHOLARSHIP_RESEARCH_ENABLED=true on the server to turn it on."
                  : !status.apiKeyPresent
                    ? "On, but ANTHROPIC_API_KEY is not set on the server."
                    : status.publicAccess
                      ? "On for everyone."
                      : "On for founder testing only."}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-4">
              <Item k="Research model" v={status.researchModel} />
              <Item k="Extraction model" v={status.extractionModel} />
              <Item k="AI spend (month)" v={`${usd(status.spend.monthUSD)} of ${usd(status.spend.monthlyBudgetUSD)}`} />
              <Item k="Catalog" v={`${status.catalogSize} records (${status.store})`} />
              <Item k="Standard limits" v={`${status.modes.standard.maxSearches} searches, ${status.modes.standard.maxFetches} pages, ${usd(status.modes.standard.maxCostUSD)}`} />
              <Item k="Deep limits" v={`${status.modes.deep.maxSearches} searches, ${status.modes.deep.maxFetches} pages, ${usd(status.modes.deep.maxCostUSD)}`} />
              <Item k="Topic reuse" v={status.coverageDays ? `${status.coverageDays} days` : "off"} />
              <Item k="Skip research at" v={status.skipWhenMatches ? `${status.skipWhenMatches}+ catalog matches` : "never"} />
            </dl>
          </Panel>
        ) : (
          <p className="text-[13px] text-slate">Loading research settings…</p>
        )}
      </section>

      <section className="mb-10">
        <SectionTitle>Last research report</SectionTitle>
        {report ? <Report r={report} /> : <p className="text-[13px] text-slate">Run discovery with live research on. The report from your latest session appears here (stored in this browser only).</p>}
      </section>

      <section className="mb-10">
        <SectionTitle
          action={
            <Button size="xs" variant="ghost" onClick={reverify} disabled={busy || !ready}>
              <RefreshCw className={busy ? "animate-spin" : undefined} /> Re-verify due records
            </Button>
          }
        >
          Research catalog ({records?.length ?? 0})
        </SectionTitle>
        {records?.length ? (
          <Panel className="divide-y divide-line">
            {records.map((s) => {
              const v = verificationLabel(s);
              return (
                <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 truncate text-[13.5px] font-medium text-ink hover:underline">
                      {s.name} <ExternalLink className="size-3 shrink-0 text-slate" />
                    </a>
                    <span className="block truncate text-[12px] text-slate">
                      {s.provider} · {awardLabel(s)} · {deadlineLabel(s, deadlineState(s))} · {v?.text}
                      {s.verification?.flags.length ? ` · ${s.verification.flags.length} flag${s.verification.flags.length === 1 ? "" : "s"}` : ""}
                      {s.verification?.reviewedAt ? " · approved" : ""}
                    </span>
                  </span>
                  {!s.verification?.reviewedAt ? (
                    <IconButton label={`Approve ${s.name}`} size="xs" onClick={() => approve(s.id)}>
                      <Check />
                    </IconButton>
                  ) : null}
                  <IconButton label={`Remove ${s.name}`} size="xs" onClick={() => remove(s.id)}>
                    <Trash2 />
                  </IconButton>
                </div>
              );
            })}
          </Panel>
        ) : (
          <p className="text-[13px] text-slate">Programs verified by live research are stored here (facts and short source quotes only) and reused by later searches.</p>
        )}
      </section>
    </>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-slate">{k}</dt>
      <dd className="truncate text-ink">{v}</dd>
    </div>
  );
}

function Report({ r }: { r: ResearchReport }) {
  const c = r.counts;
  const rows: [string, number | string][] = [
    ["Searches run", r.usage.searches],
    ["Pages fetched", c.pagesFetched],
    ["Candidates found", c.candidates],
    ["Topics reused", c.topicsReused ?? 0],
    ["Reused from catalog", c.reusedFromCatalog],
    ["Verified (recommendable)", c.verified],
    ["Real, deadline unconfirmed", c.browseOnly],
    ["Duplicates removed", c.duplicatesRemoved],
    ["Expired removed", c.expiredRemoved],
    ["Ineligible removed", c.ineligibleRemoved],
    ["Could not verify", c.unverifiable],
    ["Not checked (limits)", c.notCheckedForBudget],
    ["Final recommendations", c.finalRecommendations],
    ["Estimated cost", usd(r.usage.costUSD)],
  ];
  return (
    <Panel className="px-4 py-4 text-[13px]">
      <p className="text-slate">
        {r.mode === "deep" ? "Deep" : "Standard"} research · {new Date(r.startedAt).toLocaleString()} · {(r.durationMs / 1000).toFixed(0)}s ·{" "}
        {r.usage.calls} API calls · {(r.usage.inputTokens / 1000).toFixed(0)}K in / {(r.usage.outputTokens / 1000).toFixed(1)}K out · est. {usd(r.usage.costUSD)}
        {r.stopped ? ` · stopped: ${r.stopped}` : ""}
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4 lg:grid-cols-7">
        {rows.map(([k, v]) => (
          <div key={k} className="bg-white px-3 py-2.5">
            <dt className="text-[11.5px] leading-tight text-slate">{k}</dt>
            <dd className="mt-0.5 text-[18px] font-semibold tabular-nums text-navy">{v}</dd>
          </div>
        ))}
      </dl>
      <details className="mt-3">
        <summary className="cursor-pointer text-ink/80">Searches the research model ran ({r.searchQueries.length})</summary>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-slate">{r.searchQueries.map((q, i) => <li key={i}>{q}</li>)}</ul>
      </details>
      <details className="mt-2">
        <summary className="cursor-pointer text-ink/80">Sources consulted ({r.sourcesConsulted.length})</summary>
        <ul className="mt-2 space-y-0.5 text-slate">
          {r.sourcesConsulted.map((s, i) => (
            <li key={i} className="truncate">
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line underline-offset-2">{s.url}</a>: {s.outcome}
            </li>
          ))}
        </ul>
      </details>
      <details className="mt-2">
        <summary className="cursor-pointer text-ink/80">Research tasks ({r.tasks.length})</summary>
        <ul className="mt-2 space-y-0.5 text-slate">{r.tasks.map((t) => <li key={t.id}>{t.label}: {t.status}{t.leads ? `, ${t.leads} leads` : ""}{t.error ? ` (${t.error})` : ""}</li>)}</ul>
      </details>
      {r.errors.length ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-amber-700">Errors ({r.errors.length})</summary>
          <ul className="mt-2 space-y-0.5 text-slate">{r.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </details>
      ) : null}
    </Panel>
  );
}
