"use client";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, FileText } from "lucide-react";
import type { Resume } from "@/types";
import { RESUME_PURPOSES } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { useUndoable } from "@/hooks/use-undoable";
import { reviewResume } from "@/lib/documents/review";
import { TopbarSlot } from "@/components/app/shell";
import { EmptyState } from "@/components/app/page";
import { DocumentActions, EditorLayout, EditorTabs, TitleInput, UndoRedo } from "@/components/editors/editor-chrome";
import { SectionsPanel } from "@/components/editors/resume/sections-panel";
import { ContactPanel, ResumeDesignPanel, ResumeReviewPanel } from "@/components/editors/resume/panels";
import { AiSuggestDialog } from "@/components/editors/resume/ai-suggest";
import { Paper, PAGE_H, PX_PER_IN } from "@/components/documents/paper";
import { ResumeDocument } from "@/components/documents/resume-document";
import { ButtonLink, IconButton } from "@/components/ui/button";

type Tab = "sections" | "contact" | "design" | "review";

export default function ResumeEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { ws } = useWorkspace();
  const r = ws.resumes.find((x) => x.id === id);
  if (!r)
    return (
      <div className="px-6 py-16">
        <EmptyState icon={FileText} title="Résumé not found" description="It may have been deleted, or it belongs to a different workspace.">
          <ButtonLink href="/app/resumes" variant="secondary">
            Back to résumés
          </ButtonLink>
        </EmptyState>
      </div>
    );
  return <Editor r={r} />;
}

const MIN_FIT = 0.8;

function Editor({ r }: { r: Resume }) {
  const router = useRouter();
  const { ws, updateResume, duplicateResume, deleteResume } = useWorkspace();
  const commit = useCallback((fn: (x: Resume) => Resume) => updateResume(r.id, fn), [r.id, updateResume]);
  const { apply, undo, redo, canUndo, canRedo } = useUndoable(r, commit);
  const [tab, setTab] = useState<Tab>("sections");
  const [pages, setPages] = useState(1);
  const [ai, setAi] = useState<{ text: string; context: string; onAccept: (t: string) => void } | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [contentH, setContentH] = useState(0);
  const onPages = useCallback((n: number, h: number) => {
    setPages(n);
    setContentH(h);
  }, []);

  // One-page fitting: content height scales roughly linearly with type size, so
  // adjust the factor toward the usable page height. Hysteresis avoids oscillation.
  const ap = r.appearance;
  useEffect(() => {
    if (!contentH) return;
    const usable = PAGE_H - ap.margin * 2 * PX_PER_IN;
    const fit = ap.fitScale ?? 1;
    let next = fit;
    if (!ap.onePage) {
      if (ap.fitScale !== undefined) next = 1;
      else return;
    } else if (contentH > usable) next = Math.max(MIN_FIT, (fit * usable) / contentH - 0.005);
    else if (fit < 1 && contentH < usable * 0.94) next = Math.min(1, (fit * usable * 0.98) / contentH);
    next = Math.round(next * 1000) / 1000;
    if (Math.abs(next - fit) >= 0.004 || (!ap.onePage && ap.fitScale !== undefined)) {
      updateResume(r.id, (x) => ({ ...x, appearance: { ...x.appearance, fitScale: x.appearance.onePage ? next : undefined } }));
    }
  }, [contentH, ap.onePage, ap.fitScale, ap.margin, r.id, updateResume]);

  const issues = reviewResume(r, pages);
  const purpose = RESUME_PURPOSES.find((p) => p.value === r.purpose)?.label;

  return (
    <>
      <TopbarSlot>
        <IconButton label="All résumés" size="xs" onClick={() => router.push("/app/resumes")}>
          <ChevronLeft />
        </IconButton>
        <TitleInput label="Résumé title" value={r.title} onChange={(v) => apply((x) => ({ ...x, title: v }), "title")} />
        <span className="hidden rounded border border-line px-1.5 py-0.5 text-[10.5px] font-medium text-slate md:inline">{purpose}</span>
        <div className="ml-auto flex items-center gap-1">
          <UndoRedo undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo} />
          <DocumentActions
            kind="resume"
            doc={r}
            previewRef={previewRef}
            margin={r.appearance.margin}
            undo={undo}
            redo={redo}
            onDuplicate={() => {
              const c = duplicateResume(r.id);
              if (c) router.push(`/app/resumes/${c.id}`);
            }}
            onDelete={() => {
              deleteResume(r.id);
              router.push("/app/resumes");
            }}
            onRestore={(snap) => apply(() => ({ ...(snap as Resume), id: r.id }))}
          />
        </div>
      </TopbarSlot>
      <EditorLayout
        editor={
          <div>
            <EditorTabs
              tabs={[
                { value: "sections", label: "Content" },
                { value: "contact", label: "Header & purpose" },
                { value: "design", label: "Design" },
                { value: "review", label: issues.length ? `Review (${issues.length})` : "Review" },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === "sections" ? <SectionsPanel r={r} apply={apply} achievements={ws.achievements} askAi={(text, context, onAccept) => setAi({ text, context, onAccept })} /> : null}
            {tab === "contact" ? <ContactPanel r={r} apply={apply} /> : null}
            {tab === "design" ? <ResumeDesignPanel r={r} apply={apply} pages={pages} /> : null}
            {tab === "review" ? <ResumeReviewPanel r={r} issues={issues} onGo={(a) => setTab(a === "contact" ? "contact" : a === "design" ? "design" : "sections")} /> : null}
          </div>
        }
        previewMeta={
          <>
            <span>Live preview · US Letter</span>
            <span className={pages > 1 && ap.onePage ? "text-amber-700" : undefined}>
              {pages} page{pages > 1 ? "s" : ""}
              {ap.onePage && ap.fitScale && ap.fitScale < 0.999 ? ` · fitted ${Math.round(ap.fitScale * 100)}%` : ""}
            </span>
          </>
        }
        preview={
          <div ref={previewRef}>
            <Paper margin={ap.margin} showPageBreaks onPagesChange={onPages}>
              <ResumeDocument resume={r} />
            </Paper>
          </div>
        }
      />
      <AiSuggestDialog open={ai !== null} onClose={() => setAi(null)} text={ai?.text ?? ""} context={ai?.context} onAccept={(t) => ai?.onAccept(t)} />
    </>
  );
}
