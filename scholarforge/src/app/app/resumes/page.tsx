"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileText, Plus } from "lucide-react";
import { RESUME_PURPOSES } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { EmptyState, PageContainer, PageHeader } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { DocumentList } from "@/components/app/document-list";
import { Button } from "@/components/ui/button";
import { NewResumeDialog } from "@/components/editors/resume/new-resume-dialog";

export default function ResumesPage() {
  const params = useSearchParams();
  const { ws, deleteResume, duplicateResume } = useWorkspace();
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    if (params.get("new") === "1") setCreating(true);
  }, [params]);

  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">Résumés</span>
      </TopbarSlot>
      <PageContainer>
        <PageHeader
          title="Résumés"
          description="Keep a tailored version for each purpose: college, scholarships, jobs, internships and leadership roles."
          actions={
            <Button variant="dark" size="sm" onClick={() => setCreating(true)}>
              <Plus /> New résumé
            </Button>
          }
        />
        {ws.resumes.length === 0 ? (
          <EmptyState icon={FileText} title="Create your first résumé" description="Pick a purpose and ScholarForge sets up the sections readers expect. You can pull entries straight from your achievement profile.">
            <Button variant="dark" onClick={() => setCreating(true)}>
              <Plus /> New résumé
            </Button>
          </EmptyState>
        ) : (
          <DocumentList
            kind="résumé"
            rows={ws.resumes.map((r) => ({
              id: r.id,
              title: r.title,
              href: `/app/resumes/${r.id}`,
              updatedAt: r.updatedAt,
              icon: <FileText className="size-4" />,
              meta: `${RESUME_PURPOSES.find((p) => p.value === r.purpose)?.label} · ${r.sections.filter((s) => s.visible).length} sections`,
            }))}
            onDuplicate={(id) => duplicateResume(id)}
            onDelete={deleteResume}
          />
        )}
      </PageContainer>
      <NewResumeDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}
