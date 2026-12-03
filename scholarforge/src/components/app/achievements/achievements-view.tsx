"use client";
import { useMemo, useState } from "react";
import { Award, Clock, Pencil, Plus, Search, Sparkles, Trash2, Users } from "lucide-react";
import Link from "next/link";
import type { Achievement, AchievementCategory } from "@/types";
import { ACHIEVEMENT_CATEGORIES } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { EmptyState, PageContainer, PageHeader, StatTile } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { ConfirmDialog } from "@/components/app/confirm";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn, dateRange } from "@/lib/utils";
import { AchievementDialog } from "./achievement-dialog";

/** Estimated hours: explicit total, else hours/week × weeks/year × years active. */
export function achievementHours(a: Achievement): number {
  if (a.totalHours) return a.totalHours;
  if (!a.hoursPerWeek) return 0;
  const weeks = a.weeksPerYear ?? 0;
  if (!weeks) return 0;
  const start = a.startDate ? new Date(`${a.startDate}-01`) : null;
  const end = a.current || !a.endDate ? new Date() : new Date(`${a.endDate}-01`);
  const years = start ? Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (365.25 * 864e5))) : 1;
  return Math.round(a.hoursPerWeek * weeks * years);
}

export function AchievementsView({ group }: { group: "experience" | "recognition" }) {
  const { ws, upsertAchievement, deleteAchievement } = useWorkspace();
  const cats = ACHIEVEMENT_CATEGORIES.filter((c) => c.group === group);
  const catValues = cats.map((c) => c.value);
  const items = ws.achievements.filter((a) => catValues.includes(a.category));
  const [filter, setFilter] = useState<AchievementCategory | "all">("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Achievement | null | undefined>(undefined);
  const [confirm, setConfirm] = useState<Achievement | null>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items
      .filter((a) => filter === "all" || a.category === filter)
      .filter((a) => !s || [a.title, a.organization, a.position, a.description].some((x) => x?.toLowerCase().includes(s)))
      .sort((a, b) => (Number(Boolean(b.current)) - Number(Boolean(a.current))) || (b.endDate ?? b.startDate ?? "9999").localeCompare(a.endDate ?? a.startDate ?? "9999"));
  }, [items, filter, q]);

  const isExp = group === "experience";
  const title = isExp ? "Activities" : "Achievements";
  const volunteerHours = items.filter((a) => a.category === "volunteer").reduce((n, a) => n + achievementHours(a), 0);
  const totalHours = items.reduce((n, a) => n + achievementHours(a), 0);
  const leadership = items.filter((a) => a.category === "leadership" || /president|captain|lead|chair|founder|editor|director|treasurer|secretary/i.test(a.position ?? "")).length;

  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">{title}</span>
      </TopbarSlot>
      <PageContainer>
        <PageHeader
          title={title}
          description={
            isExp
              ? "Extracurriculars, leadership, service, jobs and athletics. Everything here can be imported into any résumé."
              : "Awards, competitions, certifications, projects, publications, skills and languages."
          }
          actions={
            <Button variant="dark" size="sm" onClick={() => setEditing(null)}>
              <Plus /> Add
            </Button>
          }
        />
        {items.length ? (
          <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
            <StatTile label={isExp ? "Activities" : "Entries"} value={items.length} />
            {isExp ? (
              <>
                <StatTile label="Leadership roles" value={leadership} />
                <StatTile label="Volunteer hours" value={volunteerHours.toLocaleString()} hint="From hours you entered" />
                <StatTile label="Total hours" value={totalHours.toLocaleString()} hint="Estimated" />
              </>
            ) : (
              <>
                <StatTile label="Awards & competitions" value={items.filter((a) => a.category === "award" || a.category === "competition").length} />
                <StatTile label="Certifications" value={items.filter((a) => a.category === "certification").length} />
                <StatTile label="Skills & languages" value={items.filter((a) => a.category === "skill" || a.category === "language").length} />
              </>
            )}
          </div>
        ) : null}

        {items.length === 0 ? (
          <EmptyState
            icon={isExp ? Users : Award}
            title={isExp ? "Add your first activity" : "Add your first achievement"}
            description={isExp ? "Clubs, sports, jobs, volunteering, caring for family members: it all counts. Add what you've done and when." : "Honors, competition results, certificates, projects and skills you can demonstrate."}
          >
            <Button variant="dark" onClick={() => setEditing(null)}>
              <Plus /> Add {isExp ? "activity" : "achievement"}
            </Button>
            <Link href="/app/assistant" className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-brand hover:bg-ice">
              <Sparkles className="size-4" /> Help me remember
            </Link>
          </EmptyState>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate" />
                <Input aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-8 w-48 pl-8" />
              </div>
              <div className="flex flex-wrap gap-1">
                {[{ value: "all" as const, label: "All" }, ...cats].map((c) => {
                  const n = c.value === "all" ? items.length : items.filter((a) => a.category === c.value).length;
                  if (c.value !== "all" && n === 0) return null;
                  return (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setFilter(c.value)}
                      aria-pressed={filter === c.value}
                      className={cn("h-8 rounded-full px-3 text-xs font-medium transition-colors", filter === c.value ? "bg-navy text-white" : "text-slate hover:bg-slate-100 hover:text-ink")}
                    >
                      {c.label} <span className="opacity-60">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white">
              {shown.map((a) => {
                const hours = achievementHours(a);
                const dates = dateRange(a.startDate, a.endDate, a.current);
                return (
                  <li key={a.id} className="group flex items-start gap-4 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-medium text-ink">
                        {a.position ? `${a.position} · ` : ""}
                        {a.title}
                      </p>
                      <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate">
                        <span>{ACHIEVEMENT_CATEGORIES.find((c) => c.value === a.category)?.label}</span>
                        {a.organization ? <span>· {a.organization}</span> : null}
                        {dates ? <span>· {dates}</span> : null}
                        {hours ? (
                          <span className="inline-flex items-center gap-1">
                            · <Clock className="size-3" /> {hours.toLocaleString()} hrs
                          </span>
                        ) : null}
                      </p>
                      {a.description ? <p className="mt-1.5 line-clamp-2 text-[13px] text-ink/75">{a.description}</p> : null}
                    </div>
                    <div className="flex shrink-0 gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                      <IconButton label="Edit" size="xs" onClick={() => setEditing(a)}>
                        <Pencil />
                      </IconButton>
                      <IconButton label="Delete" size="xs" onClick={() => setConfirm(a)}>
                        <Trash2 />
                      </IconButton>
                    </div>
                  </li>
                );
              })}
              {shown.length === 0 ? <li className="px-4 py-8 text-center text-[13px] text-slate">Nothing matches your search.</li> : null}
            </ul>
          </>
        )}
      </PageContainer>
      <AchievementDialog
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        initial={editing}
        defaultCategory={filter !== "all" ? filter : cats[0].value}
        categories={catValues}
        onSave={upsertAchievement}
      />
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && deleteAchievement(confirm.id)}
        title="Delete this entry?"
        description="It will be removed from your profile. Copies already imported into résumés are not affected."
      />
    </>
  );
}
