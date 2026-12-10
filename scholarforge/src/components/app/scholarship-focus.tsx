"use client";
import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import { useWorkspace } from "@/lib/data/workspace-context";
import { Panel } from "@/components/app/page";
import { ButtonLink } from "@/components/ui/button";
import { nextTasks, progress } from "@/lib/scholarships/checklist";
import { deadlineState } from "@/lib/scholarships/freshness";
import { deadlineLabel } from "@/lib/scholarships/format";

/**
 * Answers the three questions the dashboard exists for: what should I apply for,
 * what am I working on, and what do I need to do next. Only shows real data.
 */
export function ScholarshipFocus() {
  const { ws } = useWorkspace();
  const d = ws.discovery;
  const apps = d?.applications ?? [];
  const active = apps.filter((a) => a.status === "planning" || a.status === "in_progress");
  const toApply = (d?.saved ?? []).filter((s) => !apps.some((a) => a.scholarshipId === s.id) && deadlineState(s) !== "closed").slice(0, 3);
  const tasks = nextTasks(apps, 4);

  if (!d || (!d.saved.length && !apps.length)) {
    return (
      <Panel className="mb-8 flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand"><Compass className="size-5" /></span>
        <div className="flex-1">
          <p className="text-[14px] font-medium text-ink">Find scholarships made for you</p>
          <p className="mt-0.5 text-[13px] text-slate">Answer a few questions about your grades, plans and activities. Discovery is free.</p>
        </div>
        <ButtonLink href="/discover" variant="dark" size="sm">Start</ButtonLink>
      </Panel>
    );
  }

  return (
    <div className="mb-8 grid gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-3">
      <Column title="What to apply for" empty="Nothing new saved." href="/discover" hrefLabel="Find more">
        {toApply.map((s) => (
          <Row key={s.id} href="/app/scholarships" title={s.name} meta={deadlineLabel(s, deadlineState(s))} />
        ))}
      </Column>
      <Column title="What you're working on" empty="No applications in progress." href="/app/scholarships" hrefLabel="All">
        {active.slice(0, 3).map((a) => {
          const p = progress(a);
          return <Row key={a.id} href={`/app/scholarships/${a.id}`} title={a.scholarship.name} meta={`${p.done}/${p.total} done · ${deadlineLabel(a.scholarship, deadlineState(a.scholarship))}`} />;
        })}
      </Column>
      <Column title="What to do next" empty="You're caught up.">
        {tasks.map(({ app, item }) => (
          <Row key={`${app.id}-${item.id}`} href={`/app/scholarships/${app.id}`} title={item.label} meta={`${app.scholarship.name}${item.dueDate ? ` · by ${new Date(`${item.dueDate}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : ""}`} />
        ))}
      </Column>
    </div>
  );
}

function Column({ title, empty, href, hrefLabel, children }: { title: string; empty: string; href?: string; hrefLabel?: string; children: React.ReactNode[] }) {
  return (
    <section className="flex flex-col bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[12.5px] font-medium text-ink">{title}</h2>
        {href ? <Link href={href} className="text-[12px] text-brand hover:underline">{hrefLabel}</Link> : null}
      </div>
      {children.length ? <ul className="-mx-2 space-y-0.5">{children}</ul> : <p className="text-[12.5px] text-slate">{empty}</p>}
    </section>
  );
}

function Row({ href, title, meta }: { href: string; title: string; meta: string }) {
  return (
    <li>
      <Link href={href} className="group flex items-start gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-mist/70">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] text-ink">{title}</span>
          <span className="block truncate text-[11.5px] text-slate">{meta}</span>
        </span>
        <ArrowRight className="mt-1 size-3 text-slate opacity-0 transition-opacity group-hover:opacity-100" />
      </Link>
    </li>
  );
}
