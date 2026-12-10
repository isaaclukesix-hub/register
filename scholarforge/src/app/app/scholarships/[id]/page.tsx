"use client";
import { track } from "@/lib/analytics/track";
import Link from "next/link";
import { use, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ExternalLink, FileText, Plus, ScrollText, ShieldCheck, Trash2 } from "lucide-react";
import { useWorkspace } from "@/lib/data/workspace-context";
import { PageContainer, Panel, SectionTitle, EmptyState } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { ConfirmDialog } from "@/components/app/confirm";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form";
import { canTransition, progress, readiness, transition, type ReadinessState } from "@/lib/scholarships/checklist";
import { deadlineState, isStale } from "@/lib/scholarships/freshness";
import { awardLabel, deadlineLabel } from "@/lib/scholarships/format";
import { APPLICATION_STATUS, type Application, type ApplicationStatus } from "@/lib/scholarships/schema";
import { cn, uid } from "@/lib/utils";

const STATUS_TEXT: Record<ApplicationStatus, string> = { saved: "Saved", planning: "Planning", in_progress: "In progress", submitted: "Submitted", awarded: "Awarded", not_awarded: "Not awarded", withdrawn: "Withdrawn" };
const READY_TEXT: Record<ReadinessState, string> = { ready: "Ready", available: "You have this", in_progress: "In progress", missing: "Missing", outside: "From elsewhere" };
const READY_TONE: Record<ReadinessState, string> = { ready: "text-emerald-700", available: "text-brand", in_progress: "text-slate", missing: "text-amber-700", outside: "text-slate" };
const REC_TEXT = { to_ask: "To ask", asked: "Asked", confirmed: "Confirmed", submitted: "Submitted" } as const;

function words(s: string) {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

export default function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { ws, ready, updateDiscovery, createResume } = useWorkspace();
  const router = useRouter();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const app = ws.discovery?.applications.find((a) => a.id === id);

  const update = (fn: (a: Application) => Application) =>
    updateDiscovery((d) => ({ ...d, applications: d.applications.map((a) => (a.id === id ? { ...fn(a), updatedAt: new Date().toISOString() } : a)) }));

  const relevant = useMemo(() => {
    const fromProfile = (ws.discovery?.profile.activities ?? []).map((a) => ({ id: a.id, title: a.name, detail: a.role }));
    const fromAchievements = ws.achievements.map((a) => ({ id: a.id, title: a.title, detail: a.position ?? a.organization }));
    return [...fromProfile, ...fromAchievements].slice(0, 12);
  }, [ws.discovery?.profile.activities, ws.achievements]);

  if (!ready) return null;
  if (!app) {
    return (
      <PageContainer>
        <EmptyState icon={ScrollText} title="Application not found" description="It may have been removed, or it lives in another workspace.">
          <ButtonLink href="/app/scholarships" variant="secondary" size="sm">Back to scholarships</ButtonLink>
        </EmptyState>
      </PageContainer>
    );
  }

  const s = app.scholarship;
  const p = progress(app);
  const state = deadlineState(s);
  const official = app.checklist.filter((c) => c.source === "official");
  const suggested = app.checklist.filter((c) => c.source === "suggested");
  const nextStatuses = APPLICATION_STATUS.filter((st) => canTransition(app.status, st));
  const latestCheck = s.sources.map((x) => x.checkedAt).sort().at(-1);

  return (
    <>
      <TopbarSlot>
        <Link href="/app/scholarships" className="text-[13px] text-slate hover:text-ink">Scholarships</Link>
        <span className="mx-1.5 text-slate/60">/</span>
        <span className="truncate text-[13px] font-medium text-ink">{s.name}</span>
      </TopbarSlot>
      <PageContainer>
        <Link href="/app/scholarships" className="mb-5 inline-flex items-center gap-1.5 text-[13px] text-slate hover:text-ink"><ArrowLeft className="size-3.5" /> All scholarships</Link>
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold tracking-[-0.015em] text-navy">{s.name}</h1>
            <p className="mt-1 text-[13.5px] text-slate">{s.provider} · {awardLabel(s)} · <span className={state === "closing_soon" ? "text-amber-700" : undefined}>{deadlineLabel(s, state)}</span></p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[12.5px] text-slate">
              Status
              <Select
                aria-label="Application status"
                value={app.status}
                onChange={(e) => update((a) => transition(a, e.target.value as ApplicationStatus))}
                className="h-8 w-auto text-[13px]"
              >
                <option value={app.status}>{STATUS_TEXT[app.status]}</option>
                {nextStatuses.map((st) => <option key={st} value={st}>{STATUS_TEXT[st]}</option>)}
              </Select>
            </label>
            <ButtonLink href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => track("official_link_opened")} variant="secondary" size="sm"><ExternalLink /> Official page</ButtonLink>
            {s.verification?.applicationUrl && s.verification.applicationUrl !== s.url ? (
              <ButtonLink href={s.verification.applicationUrl} target="_blank" rel="noopener noreferrer" onClick={() => track("official_link_opened")} variant="secondary" size="sm"><ExternalLink /> Where to apply</ButtonLink>
            ) : null}
            <IconButton label="Remove application" size="sm" onClick={() => setConfirmRemove(true)}><Trash2 /></IconButton>
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-10">
            <section>
              <SectionTitle action={<span className="text-[12px] tabular-nums text-slate">{p.done} of {p.total} official items done</span>}>Checklist</SectionTitle>
              <div className="mb-3 h-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} /></div>
              <Checklist title="Required by the scholarship" note="From the official requirements as recorded when you saved it. Confirm on the official page." items={official} onToggle={(cid) => update((a) => ({ ...a, checklist: a.checklist.map((c) => (c.id === cid ? { ...c, done: !c.done } : c)) }))} />
              <div className="mt-4" />
              <Checklist title="Suggested preparation" note="Optional steps ScholarForge suggests. Not requirements." items={suggested} muted onToggle={(cid) => update((a) => ({ ...a, checklist: a.checklist.map((c) => (c.id === cid ? { ...c, done: !c.done } : c)) }))} />
            </section>

            <section>
              <SectionTitle action={<Button size="xs" variant="ghost" onClick={() => update((a) => ({ ...a, essays: [...a.essays, { id: uid(), prompt: "Essay prompt (copy it from the official page)", draft: "" }] }))}><Plus /> Add essay</Button>}>Essays</SectionTitle>
              {app.essays.length ? (
                <div className="space-y-4">
                  {app.essays.map((e) => (
                    <Panel key={e.id} className="p-4">
                      <Input aria-label="Essay prompt" value={e.prompt} onChange={(ev) => update((a) => ({ ...a, essays: a.essays.map((x) => (x.id === e.id ? { ...x, prompt: ev.target.value } : x)) }))} className="mb-3 font-medium" />
                      <Textarea aria-label="Essay draft" rows={8} value={e.draft} placeholder="Write in your own words. ScholarForge never writes essays for you." onChange={(ev) => update((a) => ({ ...a, essays: a.essays.map((x) => (x.id === e.id ? { ...x, draft: ev.target.value } : x)) }))} />
                      <div className="mt-2 flex items-center justify-between text-[12px] text-slate">
                        <span className="tabular-nums">{words(e.draft)} words</span>
                        <button className="hover:text-red-600" onClick={() => update((a) => ({ ...a, essays: a.essays.filter((x) => x.id !== e.id) }))}>Remove</button>
                      </div>
                    </Panel>
                  ))}
                  {relevant.length ? (
                    <div className="rounded-lg bg-mist/70 p-4">
                      <p className="text-[12.5px] font-medium text-ink">Experiences you could draw on</p>
                      <p className="mt-0.5 text-[12px] text-slate">From your profile and achievements. Pick what genuinely answers the prompt.</p>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {relevant.map((r) => <li key={r.id} className="rounded-full border border-line bg-white px-2.5 py-1 text-[12px] text-ink">{r.title}{r.detail ? <span className="text-slate"> · {r.detail}</span> : null}</li>)}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : <p className="text-[13px] text-slate">No essay is listed for this scholarship. Add one if the official page asks for it.</p>}
            </section>

            <section>
              <SectionTitle action={<Button size="xs" variant="ghost" onClick={() => update((a) => ({ ...a, recommenders: [...a.recommenders, { id: uid(), name: "", status: "to_ask" }] }))}><Plus /> Add recommender</Button>}>Recommenders</SectionTitle>
              {app.recommenders.length ? (
                <Panel className="divide-y divide-line">
                  {app.recommenders.map((r) => (
                    <div key={r.id} className="flex items-center gap-2 px-3 py-2">
                      <Input aria-label="Recommender name" placeholder="Name and role, e.g. Ms. Rivera, chemistry teacher" value={r.name} onChange={(ev) => update((a) => ({ ...a, recommenders: a.recommenders.map((x) => (x.id === r.id ? { ...x, name: ev.target.value } : x)) }))} className="h-8 flex-1" />
                      <Select aria-label="Recommender status" value={r.status} onChange={(ev) => update((a) => ({ ...a, recommenders: a.recommenders.map((x) => (x.id === r.id ? { ...x, status: ev.target.value as keyof typeof REC_TEXT } : x)) }))} className="h-8 w-32">
                        {Object.entries(REC_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </Select>
                      <IconButton label="Remove recommender" size="xs" onClick={() => update((a) => ({ ...a, recommenders: a.recommenders.filter((x) => x.id !== r.id) }))}><Trash2 /></IconButton>
                    </div>
                  ))}
                </Panel>
              ) : <p className="text-[13px] text-slate">Track who you&apos;ve asked and whether they&apos;ve submitted.</p>}
            </section>

            <section>
              <SectionTitle>Notes</SectionTitle>
              <Textarea aria-label="Notes" rows={5} value={app.notes} placeholder="Contacts, questions for the provider, ideas…" onChange={(ev) => update((a) => ({ ...a, notes: ev.target.value }))} />
            </section>
          </div>

          <aside className="space-y-6">
            {s.requirements.length ? (
              <Panel className="p-4">
                <p className="text-[12.5px] font-medium text-ink">What you already have</p>
                <p className="mt-0.5 text-[12px] text-slate">Matched against the official requirements. You submit everything yourself on the official site.</p>
                <ul className="mt-3 space-y-2.5 text-[12.5px]">
                  {readiness(app, { resumes: ws.resumes.length, transcripts: ws.transcripts.length }).map((r, i) => (
                    <li key={i}>
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 truncate text-ink">{r.label}</span>
                        <span className={cn("shrink-0 text-[11.5px] font-medium", READY_TONE[r.state])}>{READY_TEXT[r.state]}</span>
                      </span>
                      <span className="block text-[11.5px] text-slate">{r.note}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
            <Panel className="p-4">
              <p className="text-[12.5px] font-medium text-ink">Documents</p>
              <p className="mt-0.5 text-[12px] text-slate">Link the documents you&apos;ll submit.</p>
              <label className="mt-3 block text-[12px] text-slate">Résumé
                <Select aria-label="Résumé" value={app.resumeId ?? ""} onChange={(e) => update((a) => ({ ...a, resumeId: e.target.value || undefined }))} className="mt-1 h-8 text-[13px]">
                  <option value="">None linked</option>
                  {ws.resumes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
                </Select>
              </label>
              <div className="mt-1.5 flex gap-3 text-[12px]">
                {app.resumeId ? <Link className="text-brand hover:underline" href={`/app/resumes/${app.resumeId}`}><FileText className="mr-1 inline size-3" />Open</Link> : null}
                <button className="text-brand hover:underline" onClick={() => {
                  const r = createResume({ title: `Résumé – ${s.name}`.slice(0, 80) });
                  update((a) => ({ ...a, resumeId: r.id }));
                  router.push(`/app/resumes/${r.id}`);
                }}>Create from my information</button>
              </div>
              <label className="mt-4 block text-[12px] text-slate">Transcript
                <Select aria-label="Transcript" value={app.transcriptId ?? ""} onChange={(e) => update((a) => ({ ...a, transcriptId: e.target.value || undefined }))} className="mt-1 h-8 text-[13px]">
                  <option value="">None linked</option>
                  {ws.transcripts.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </Select>
              </label>
              <p className="mt-2 rounded-md bg-amber-50 px-2.5 py-2 text-[11.5px] leading-relaxed text-amber-900">
                A transcript you build here is prepared by the student or parent. If the scholarship asks for an official transcript, request it from your school or homeschool program.
              </p>
            </Panel>

            <Panel className="p-4">
              <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink"><ShieldCheck className="size-3.5 text-brand" /> Source</p>
              <ul className="mt-2 space-y-1.5 text-[12px]">
                {s.sources.map((src) => (
                  <li key={src.url}><a href={src.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">{src.label ?? new URL(src.url).host}</a> <span className="text-slate">· checked {new Date(`${src.checkedAt}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span></li>
                ))}
              </ul>
              {latestCheck && isStale(s) ? <p className="mt-2 text-[11.5px] text-amber-700">Checked a while ago. Details may have changed.</p> : null}
              {s.eligibility.other.length ? (
                <>
                  <p className="mt-4 text-[12.5px] font-medium text-ink">To confirm</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] text-slate">{s.eligibility.other.map((o) => <li key={o}>{o}</li>)}</ul>
                </>
              ) : null}
            </Panel>
          </aside>
        </div>
      </PageContainer>
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title="Remove this application?"
        description="Your checklist, essay drafts and notes for it will be deleted. The scholarship stays in your saved list."
        confirmLabel="Remove"
        onConfirm={() => {
          updateDiscovery((d) => ({ ...d, applications: d.applications.filter((a) => a.id !== id) }));
          router.replace("/app/scholarships");
        }}
      />
    </>
  );
}

function Checklist({ title, note, items, onToggle, muted }: { title: string; note: string; items: Application["checklist"]; onToggle: (id: string) => void; muted?: boolean }) {
  if (!items.length) return null;
  return (
    <Panel>
      <div className="border-b border-line px-4 py-2.5">
        <p className="text-[12.5px] font-medium text-ink">{title}</p>
        <p className="text-[11.5px] text-slate">{note}</p>
      </div>
      <ul className="divide-y divide-line">
        {items.map((c) => (
          <li key={c.id}>
            <button type="button" role="checkbox" aria-checked={c.done} onClick={() => onToggle(c.id)} className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-mist/50">
              <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition-colors duration-150", c.done ? "border-brand bg-brand text-white" : "border-slate-300 bg-white")}>
                {c.done ? <Check className="size-3" strokeWidth={3} /> : null}
              </span>
              <span className={cn("flex-1 text-[13px]", c.done ? "text-slate line-through" : muted ? "text-slate" : "text-ink")}>{c.label}</span>
              {c.dueDate ? <span className="shrink-0 text-[11.5px] tabular-nums text-slate">by {new Date(`${c.dueDate}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
