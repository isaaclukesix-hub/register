"use client";
import { track } from "@/lib/analytics/track";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Bookmark, Compass, Trash2 } from "lucide-react";
import { useWorkspace } from "@/lib/data/workspace-context";
import { PageContainer, PageHeader, Panel, SectionTitle, EmptyState } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/overlay";
import { usePlan } from "@/components/app/use-plan";
import { applyHandoff, handoffSchema } from "@/lib/scholarships/handoff";
import { newApplication, progress } from "@/lib/scholarships/checklist";
import { deadlineState } from "@/lib/scholarships/freshness";
import { awardLabel, deadlineLabel } from "@/lib/scholarships/format";
import type { Scholarship } from "@/lib/scholarships/schema";
import { HANDOFF_KEY } from "@/components/discover/use-discovery";
import { FEEDBACK_KEY } from "@/components/discover/discover-experience";
import { uid } from "@/lib/utils";

const STATUS_TEXT: Record<string, string> = { saved: "Saved", planning: "Planning", in_progress: "In progress", submitted: "Submitted", awarded: "Awarded", not_awarded: "Not awarded", withdrawn: "Withdrawn" };

export default function ScholarshipsPage() {
  const { ws, updateDiscovery, log } = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { plan: tier, can } = usePlan();
  const imported = useRef(false);
  const d = ws.discovery;

  // Pick up what the student saved during discovery (and, for the founder, their feedback).
  useEffect(() => {
    if (imported.current) return;
    imported.current = true;
    const raw = window.sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return;
    window.sessionStorage.removeItem(HANDOFF_KEY);
    const h = handoffSchema.safeParse(JSON.parse(raw));
    if (!h.success) return;
    let fb = {};
    try { fb = JSON.parse(window.localStorage.getItem(FEEDBACK_KEY) || "{}"); } catch {}
    updateDiscovery((cur) => applyHandoff(cur, h.data, fb));
    toast({ kind: "success", title: "Your scholarship profile was added to this workspace" });
  }, [updateDiscovery, toast]);

  const plan = params.get("plan");
  useEffect(() => {
    if (!plan || !d || !tier) return;
    const rec = d.saved.find((s) => s.id === plan);
    if (rec) startApplication(rec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, d?.saved.length, tier]);

  function startApplication(s: Scholarship) {
    const existing = d?.applications.find((a) => a.scholarshipId === s.id);
    if (existing) return router.replace(`/app/scholarships/${existing.id}`);
    if (!can("application_workspace")) return toast({ kind: "error", title: "Application workspaces are a premium tool", description: "Discovery and saving stay free." });
    const app = newApplication(s, uid());
    track("application_started");
    updateDiscovery((cur) => ({ ...cur, applications: [...cur.applications, app] }));
    log(`Started an application for ${s.name}`, `/app/scholarships/${app.id}`);
    router.replace(`/app/scholarships/${app.id}`);
  }

  const apps = [...(d?.applications ?? [])].sort((a, b) => (a.scholarship.deadline.date ?? "9999").localeCompare(b.scholarship.deadline.date ?? "9999"));
  const savedOnly = (d?.saved ?? []).filter((s) => !apps.some((a) => a.scholarshipId === s.id));

  return (
    <>
      <TopbarSlot><span className="text-[13px] font-medium text-ink">Scholarships</span></TopbarSlot>
      <PageContainer>
        <PageHeader
          title="Scholarships"
          description="Applications you're working on and scholarships you've saved."
          actions={<ButtonLink href="/discover" variant="dark" size="sm"><Compass /> Find scholarships</ButtonLink>}
        />
        {!apps.length && !savedOnly.length ? (
          <EmptyState icon={Compass} title="Nothing saved yet" description="Answer a few questions and save the scholarships that fit. They'll appear here with a checklist for each application.">
            <ButtonLink href="/discover" variant="dark" size="sm">Find scholarships made for you</ButtonLink>
          </EmptyState>
        ) : null}

        {apps.length ? (
          <section className="mb-10">
            <SectionTitle>Applications</SectionTitle>
            <Panel className="divide-y divide-line">
              {apps.map((a) => {
                const p = progress(a);
                const state = deadlineState(a.scholarship);
                return (
                  <Link key={a.id} href={`/app/scholarships/${a.id}`} className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 transition-colors hover:bg-mist/60 sm:grid-cols-[minmax(0,1fr)_8rem_10rem_8rem_auto]">
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium text-ink">{a.scholarship.name}</span>
                      <span className="block truncate text-[12.5px] text-slate">{a.scholarship.provider}</span>
                    </span>
                    <span className="hidden text-[12.5px] text-slate sm:block">{STATUS_TEXT[a.status]}</span>
                    <span className={state === "closing_soon" ? "hidden text-[12.5px] text-amber-700 sm:block" : "hidden text-[12.5px] text-slate sm:block"}>{deadlineLabel(a.scholarship, state)}</span>
                    <span className="hidden items-center gap-2 sm:flex">
                      <span className="h-1 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} /></span>
                      <span className="text-[11.5px] tabular-nums text-slate">{p.done}/{p.total}</span>
                    </span>
                    <ArrowRight className="size-4 text-slate opacity-0 transition-opacity group-hover:opacity-100" />
                  </Link>
                );
              })}
            </Panel>
          </section>
        ) : null}

        {savedOnly.length ? (
          <section>
            <SectionTitle>Saved</SectionTitle>
            <Panel className="divide-y divide-line">
              {savedOnly.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                  <Bookmark className="size-4 text-brand" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium text-ink">{s.name}</span>
                    <span className="block truncate text-[12.5px] text-slate">{awardLabel(s)} · {deadlineLabel(s, deadlineState(s))}</span>
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => startApplication(s)}>Plan application</Button>
                  <IconButton label={`Remove ${s.name}`} size="xs" onClick={() => updateDiscovery((cur) => ({ ...cur, saved: cur.saved.filter((x) => x.id !== s.id) }))}><Trash2 /></IconButton>
                </div>
              ))}
            </Panel>
          </section>
        ) : null}
      </PageContainer>
    </>
  );
}
