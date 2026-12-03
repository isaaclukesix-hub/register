"use client";
import { use, useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ChevronLeft, CircleCheck, Lightbulb, TriangleAlert, Upload } from "lucide-react";
import type { Transcript } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { useUndoable } from "@/hooks/use-undoable";
import { computeGpa, formatCredits, formatGpa } from "@/lib/gpa/engine";
import { reviewTranscript } from "@/lib/documents/review";
import { TopbarSlot } from "@/components/app/shell";
import { EmptyState } from "@/components/app/page";
import { DocumentActions, EditorLayout, EditorTabs, TitleInput, UndoRedo } from "@/components/editors/editor-chrome";
import { CoursesPanel } from "@/components/editors/transcript/courses-panel";
import { GradingPanel } from "@/components/editors/transcript/grading-panel";
import { DetailsPanel } from "@/components/editors/transcript/details-panel";
import { DesignPanel, ExtrasPanel } from "@/components/editors/transcript/design-panel";
import { ImportDialog } from "@/components/editors/import-dialog";
import { Paper } from "@/components/documents/paper";
import { TranscriptDocument } from "@/components/documents/transcript-document";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { ScrollText } from "lucide-react";
import { cn } from "@/lib/utils";

type Tab = "courses" | "details" | "grading" | "design" | "extras" | "review";
const TABS: { value: Tab; label: string }[] = [
  { value: "courses", label: "Courses" },
  { value: "details", label: "Student & school" },
  { value: "grading", label: "Grading & GPA" },
  { value: "extras", label: "Tests & honors" },
  { value: "design", label: "Design" },
  { value: "review", label: "Review" },
];

export default function TranscriptEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { ws } = useWorkspace();
  const t = ws.transcripts.find((x) => x.id === id);
  if (!t)
    return (
      <div className="px-6 py-16">
        <EmptyState icon={ScrollText} title="Transcript not found" description="It may have been deleted, or it belongs to a different workspace.">
          <ButtonLink href="/app/transcripts" variant="secondary">
            Back to transcripts
          </ButtonLink>
        </EmptyState>
      </div>
    );
  return <Editor t={t} />;
}

function Editor({ t }: { t: Transcript }) {
  const router = useRouter();
  const { updateTranscript, duplicateTranscript, deleteTranscript } = useWorkspace();
  const commit = useCallback((fn: (x: Transcript) => Transcript) => updateTranscript(t.id, fn), [t.id, updateTranscript]);
  const { apply, undo, redo, canUndo, canRedo } = useUndoable(t, commit);
  const [tab, setTab] = useState<Tab>("courses");
  const [pages, setPages] = useState(1);
  const [importing, setImporting] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const gpa = computeGpa(t.courses, t.policy);
  const issues = reviewTranscript(t);
  const onPages = useCallback((n: number) => setPages(n), []);

  return (
    <>
      <TopbarSlot>
        <IconButton label="All transcripts" size="xs" onClick={() => router.push("/app/transcripts")}>
          <ChevronLeft />
        </IconButton>
        <TitleInput label="Transcript title" value={t.title} onChange={(v) => apply((x) => ({ ...x, title: v }), "title")} />
        <span className={cn("hidden rounded px-1.5 py-0.5 text-[10.5px] font-medium sm:inline", t.status === "draft" ? "border border-line text-slate" : "bg-emerald-50 text-emerald-700")}>
          {t.status === "draft" ? "Draft" : "Final"}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <UndoRedo undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo} />
          <DocumentActions
            kind="transcript"
            doc={t}
            previewRef={previewRef}
            margin={t.appearance.margin}
            undo={undo}
            redo={redo}
            onDuplicate={() => {
              const c = duplicateTranscript(t.id);
              if (c) router.push(`/app/transcripts/${c.id}`);
            }}
            onDelete={() => {
              deleteTranscript(t.id);
              router.push("/app/transcripts");
            }}
            onRestore={(snap) => apply(() => ({ ...(snap as Transcript), id: t.id }))}
          />
        </div>
      </TopbarSlot>

      <EditorLayout
        editor={
          <div>
            <div className="grid grid-cols-3 gap-px border-b border-line bg-line sm:grid-cols-4">
              {[
                ["Weighted GPA", formatGpa(gpa.weighted, t.policy.precision)],
                ["Unweighted GPA", formatGpa(gpa.unweighted, t.policy.precision)],
                ["Credits earned", formatCredits(gpa.creditsEarned)],
              ].map(([k, v]) => (
                <div key={k} className="bg-white px-4 py-2.5 sm:px-6">
                  <p className="text-[11px] text-slate">{k}</p>
                  <p className="text-lg font-semibold tabular-nums text-navy">{v}</p>
                </div>
              ))}
              <div className="hidden items-center justify-end bg-white px-4 sm:flex">
                <Button variant="ghost" size="xs" onClick={() => setImporting(true)}>
                  <Upload /> Import courses
                </Button>
              </div>
            </div>
            <EditorTabs tabs={TABS.map((x) => (x.value === "review" && issues.length ? { ...x, label: `Review (${issues.length})` } : x))} value={tab} onChange={setTab} />
            {tab === "courses" ? <CoursesPanel t={t} apply={apply} /> : null}
            {tab === "details" ? <DetailsPanel t={t} apply={apply} /> : null}
            {tab === "grading" ? <GradingPanel t={t} apply={apply} /> : null}
            {tab === "design" ? <DesignPanel t={t} apply={apply} /> : null}
            {tab === "extras" ? <ExtrasPanel t={t} apply={apply} /> : null}
            {tab === "review" ? (
              <div className="space-y-3 px-4 py-6 sm:px-6">
                <p className="text-xs text-slate">Automatic checks for accuracy and completeness. They run in your browser.</p>
                {issues.length === 0 ? (
                  <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-3 text-[13px] text-emerald-800">
                    <CircleCheck className="size-4" /> No issues found.
                  </p>
                ) : (
                  <ul className="divide-y divide-line rounded-lg border border-line">
                    {issues.map((i, n) => (
                      <li key={n} className="flex items-start gap-3 px-3.5 py-3 text-[13px]">
                        {i.level === "error" ? (
                          <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
                        ) : i.level === "warning" ? (
                          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                        ) : (
                          <Lightbulb className="mt-0.5 size-4 shrink-0 text-brand" />
                        )}
                        <span className="flex-1 text-ink/85">{i.message}</span>
                        {i.area ? (
                          <button type="button" className="shrink-0 text-xs font-medium text-brand hover:underline" onClick={() => setTab(i.area as Tab)}>
                            Fix
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="pt-2 text-xs text-slate">
                  Writing help for résumés lives in the <Link href="/app/assistant" className="text-brand hover:underline">AI Assistant</Link>.
                </p>
              </div>
            ) : null}
          </div>
        }
        previewMeta={
          <>
            <span>Live preview · US Letter</span>
            <span>
              {pages} page{pages > 1 ? "s" : ""}
            </span>
          </>
        }
        preview={
          <div ref={previewRef}>
            <Paper margin={t.appearance.margin} showPageBreaks onPagesChange={onPages}>
              <TranscriptDocument transcript={t} />
            </Paper>
          </div>
        }
      />
      <ImportDialog open={importing} onClose={() => setImporting(false)} targetId={t.id} />
    </>
  );
}
