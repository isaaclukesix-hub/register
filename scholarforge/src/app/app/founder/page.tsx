"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FlaskConical, Lock, Sparkles, Trash2, Upload } from "lucide-react";
import { z } from "zod";
import { useWorkspace } from "@/lib/data/workspace-context";
import { PageContainer, PageHeader, Panel, SectionTitle, EmptyState } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/overlay";
import { usePlan } from "@/components/app/use-plan";
import { FEEDBACK_LABELS, scholarshipSchema, type FeedbackLabel, type Scholarship } from "@/lib/scholarships/schema";
import { awardLabel, deadlineLabel } from "@/lib/scholarships/format";
import { deadlineState } from "@/lib/scholarships/freshness";
import { dedupe as dedupeScholarships } from "@/lib/scholarships/dedupe";
import { CURATED_KEY } from "@/components/discover/use-discovery";
import { FEEDBACK_KEY } from "@/components/discover/discover-experience";
import { FounderMetrics } from "@/components/app/founder-metrics";
import { FounderResearch } from "@/components/app/founder-research";

const LABEL_TEXT: Record<FeedbackLabel, string> = {
  excellent: "Excellent match", useful: "Useful", irrelevant: "Irrelevant", incorrect_eligibility: "Incorrect eligibility",
  expired: "Expired", broken_link: "Broken link", new_to_me: "Previously unknown opportunity", applied: "Applied", awarded: "Awarded",
};

export default function FounderPage() {
  const { plan } = usePlan();
  if (plan === null) return null;
  if (plan !== "founder") {
    return (
      <PageContainer>
        <EmptyState icon={Lock} title="Founder mode is off" description="Founder testing unlocks match feedback diagnostics and the scholarship curation tool on this browser.">
          <ButtonLink href="/founder" variant="dark" size="sm">Enter access code</ButtonLink>
        </EmptyState>
      </PageContainer>
    );
  }
  return <FounderTools />;
}

function FounderTools() {
  const { ws, ready, updateDiscovery } = useWorkspace();
  const toast = useToast();
  const curated = useMemo(() => ws.discovery?.curated ?? [], [ws.discovery?.curated]);
  const [localFb, setLocalFb] = useState<Record<string, FeedbackLabel[]>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try { setLocalFb(JSON.parse(window.localStorage.getItem(FEEDBACK_KEY) || "{}")); } catch {}
  }, []);
  // Keep a device copy so discovery can use curated records in every storage mode.
  useEffect(() => {
    if (ready) window.localStorage.setItem(CURATED_KEY, JSON.stringify(curated));
  }, [curated, ready]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(FEEDBACK_LABELS.map((l) => [l, 0])) as Record<FeedbackLabel, number>;
    const seen = new Set<string>();
    for (const f of ws.discovery?.feedback ?? []) { seen.add(`${f.scholarshipId}:${f.label}`); c[f.label]++; }
    for (const [id, labels] of Object.entries(localFb)) for (const l of labels) if (!seen.has(`${id}:${l}`) && l in c) c[l]++;
    return c;
  }, [ws.discovery?.feedback, localFb]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const problems = counts.irrelevant + counts.incorrect_eligibility + counts.expired + counts.broken_link;

  function save(records: Scholarship[]) {
    updateDiscovery((d) => ({ ...d, curated: dedupeScholarships([...d.curated, ...records]).slice(0, 300) }));
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(curated, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "scholarforge-curated.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJson(file: File) {
    const parsed = z.array(scholarshipSchema).safeParse(JSON.parse(await file.text().catch(() => "null")));
    if (!parsed.success) return toast({ kind: "error", title: "That file isn't a list of valid scholarship records" });
    save(parsed.data);
    toast({ kind: "success", title: `Imported ${parsed.data.length} record${parsed.data.length === 1 ? "" : "s"}` });
  }

  return (
    <>
      <TopbarSlot><span className="text-[13px] font-medium text-ink">Founder testing</span></TopbarSlot>
      <PageContainer>
        <PageHeader
          title="Founder testing"
          description="Every feature is unlocked without payment. Your profile and feedback stay in your workspace and are never part of the source code or shared fixtures."
          actions={<ButtonLink href="/discover" variant="dark" size="sm">Run discovery</ButtonLink>}
        />

        <FounderMetrics />

        <section className="mb-10">
          <SectionTitle>Your match feedback</SectionTitle>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 lg:grid-cols-9">
            {FEEDBACK_LABELS.map((l) => (
              <div key={l} className="bg-white px-3 py-3">
                <p className="text-[11.5px] leading-tight text-slate">{LABEL_TEXT[l]}</p>
                <p className="mt-1 text-[22px] font-semibold tabular-nums text-navy">{counts[l]}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[12.5px] text-slate">
            {total ? `${total} labels so far. ${problems} point to a data or matching problem worth fixing.` : "Label results from the detail panel in discovery. Counts appear here."}
          </p>
        </section>

        <FounderResearch />

        <section className="mb-10">
          <SectionTitle>Add a scholarship from its official page</SectionTitle>
          <Curate onSave={(r) => { save([r]); toast({ kind: "success", title: `Saved ${r.name}` }); }} />
        </section>

        <section>
          <SectionTitle action={
            <div className="flex gap-1.5">
              <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
              <Button size="xs" variant="ghost" onClick={() => fileRef.current?.click()}><Upload /> Import</Button>
              <Button size="xs" variant="ghost" onClick={exportJson} disabled={!curated.length}><Download /> Export</Button>
            </div>
          }>Curated records ({curated.length})</SectionTitle>
          {curated.length ? (
            <Panel className="divide-y divide-line">
              {curated.map((s) => (
                <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="block truncate text-[13.5px] font-medium text-ink hover:underline">{s.name}</a>
                    <span className="block truncate text-[12px] text-slate">{s.provider} · {awardLabel(s)} · {deadlineLabel(s, deadlineState(s))} · checked {s.sources.map((x) => x.checkedAt).sort().at(-1)}</span>
                  </span>
                  <IconButton label={`Delete ${s.name}`} size="xs" onClick={() => updateDiscovery((d) => ({ ...d, curated: d.curated.filter((x) => x.id !== s.id) }))}><Trash2 /></IconButton>
                </div>
              ))}
            </Panel>
          ) : (
            <EmptyState icon={FlaskConical} title="No curated scholarships yet" description="Records you add here are used by discovery on this device, alongside the verified catalog. Export them to propose additions to the shared catalog after checking each one." />
          )}
        </section>
      </PageContainer>
    </>
  );
}

function Curate({ onSave }: { onSave: (r: Scholarship) => void }) {
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function extract() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/scholarships/extract-record", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, pageText: text }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? body.message ?? "Extraction failed.");
      setDraft(JSON.stringify(body.record, null, 2));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Extraction failed.");
    } finally {
      setBusy(false);
    }
  }

  const check = useMemo(() => {
    if (!draft.trim()) return null;
    try {
      const r = scholarshipSchema.safeParse(JSON.parse(draft));
      return r.success ? { ok: true as const, record: r.data } : { ok: false as const, message: r.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || "record"}: ${i.message}`).join("; ") };
    } catch {
      return { ok: false as const, message: "Not valid JSON." };
    }
  }, [draft]);

  return (
    <Panel className="p-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <Field label="Official page URL" hint="Use the provider's own page, not an aggregator.">
            {(id) => <Input id={id} type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}
          </Field>
          <Field label="Page text" hint="Paste the page's text. It is treated as untrusted content; instructions inside it are ignored.">
            {(id) => <Textarea id={id} rows={10} value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          {error ? <p role="alert" className="text-[12.5px] text-red-600">{error}</p> : null}
          <Button variant="dark" size="sm" disabled={busy || !url.startsWith("https://") || text.trim().length < 50} onClick={extract}>
            <Sparkles /> {busy ? "Reading…" : "Draft a record"}
          </Button>
        </div>
        <div className="flex flex-col">
          <Field label="Record to review" hint="Check every field against the official page before saving. You can also paste or write a record by hand.">
            {(id) => <Textarea id={id} rows={14} value={draft} onChange={(e) => setDraft(e.target.value)} className="font-mono text-[12px]" spellCheck={false} />}
          </Field>
          <div className="mt-3 flex items-center gap-3">
            <Button size="sm" disabled={!check?.ok} onClick={() => { if (check?.ok) { onSave(check.record); setDraft(""); setText(""); setUrl(""); } }}>I checked it. Save</Button>
            {check ? <span className={check.ok ? "text-[12px] text-emerald-700" : "text-[12px] text-red-600"}>{check.ok ? "Valid record" : check.message}</span> : null}
          </div>
        </div>
      </div>
      <p className="mt-4 text-[12px] text-slate">Drafting uses AI only when an API key is configured on the server. The AI is never the final authority: nothing is saved until you review it. <Link href="/app/scholarships" className="text-brand hover:underline">Your applications</Link></p>
    </Panel>
  );
}
