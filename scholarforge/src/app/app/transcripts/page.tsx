"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, ScrollText, Star, Upload } from "lucide-react";
import { useWorkspace } from "@/lib/data/workspace-context";
import { computeGpa, formatCredits, formatGpa } from "@/lib/gpa/engine";
import { EmptyState, PageContainer, PageHeader } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { DocumentList } from "@/components/app/document-list";
import { ImportDialog } from "@/components/editors/import-dialog";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/overlay";

export default function TranscriptsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const { ws, createTranscript, deleteTranscript, duplicateTranscript, updateProfile } = useWorkspace();
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (params.get("import") === "1") setImporting(true);
  }, [params]);

  const create = () => router.push(`/app/transcripts/${createTranscript().id}`);

  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">Transcripts</span>
      </TopbarSlot>
      <PageContainer>
        <PageHeader
          title="Transcripts"
          description="Academic records by year, with GPA calculated under the grading policy you choose."
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={() => setImporting(true)}>
                <Upload /> Import
              </Button>
              <Button variant="dark" size="sm" onClick={create}>
                <Plus /> New transcript
              </Button>
            </>
          }
        />
        {ws.transcripts.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title="Create your first transcript"
            description="Start from a blank four-year layout, or import courses from an existing transcript or spreadsheet."
          >
            <Button variant="dark" onClick={create}>
              <Plus /> New transcript
            </Button>
            <Button variant="secondary" onClick={() => setImporting(true)}>
              <Upload /> Import CSV or PDF
            </Button>
          </EmptyState>
        ) : (
          <DocumentList
            kind="transcript"
            rows={ws.transcripts.map((t) => {
              const g = computeGpa(t.courses, t.policy);
              const primary = ws.profile.primaryTranscriptId === t.id;
              return {
                id: t.id,
                title: t.title,
                href: `/app/transcripts/${t.id}`,
                updatedAt: t.updatedAt,
                icon: <ScrollText className="size-4" />,
                meta: `${t.courses.length} courses · ${formatGpa(g.weighted, t.policy.precision)} W · ${formatCredits(g.creditsEarned)} cr`,
                badge: (
                  <>
                    {t.status === "draft" ? <span className="rounded border border-line px-1.5 text-[10.5px] text-slate">Draft</span> : null}
                    {primary ? (
                      <Tooltip content="Shown on the dashboard">
                        <Star className="size-3.5 fill-amber-400 text-amber-400" aria-label="Dashboard transcript" />
                      </Tooltip>
                    ) : null}
                  </>
                ),
              };
            })}
            onDuplicate={(id) => duplicateTranscript(id)}
            onDelete={deleteTranscript}
            onMakePrimary={(id) => updateProfile({ primaryTranscriptId: id })}
          />
        )}
      </PageContainer>
      <ImportDialog open={importing} onClose={() => setImporting(false)} />
    </>
  );
}
