"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, ScrollText } from "lucide-react";
import type { TemplateId } from "@/types";
import { TEMPLATES, getTemplate } from "@/lib/documents/templates";
import { useWorkspace } from "@/lib/data/workspace-context";
import { PageContainer, PageHeader } from "@/components/app/page";
import { TopbarSlot } from "@/components/app/shell";
import { TemplateGallery } from "@/components/marketing/template-gallery";
import { NewResumeDialog } from "@/components/editors/resume/new-resume-dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Dialog, useToast } from "@/components/ui/overlay";

export default function AppTemplatesPage() {
  const params = useSearchParams();
  const router = useRouter();
  const use = params.get("use");
  const typeParam = params.get("type") === "resume" ? "resume" : "transcript";
  const valid = TEMPLATES.some((t) => t.id === use) ? (use as TemplateId) : null;
  const close = () => router.replace("/app/templates");

  return (
    <>
      <TopbarSlot>
        <span className="text-[13px] font-medium text-ink">Templates</span>
      </TopbarSlot>
      <PageContainer wide>
        <PageHeader title="Templates" description="Six typographic styles that work for both transcripts and résumés. Switch any document's template at any time from its Design tab." />
        <TemplateGallery initialType={typeParam} initialTemplate={valid ?? undefined} />
      </PageContainer>
      {valid ? <UseTemplateDialog key={`${valid}-${typeParam}`} id={valid} type={typeParam} onClose={close} /> : null}
    </>
  );
}

function UseTemplateDialog({ id, type, onClose }: { id: TemplateId; type: "transcript" | "resume"; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const { ws, createTranscript, updateTranscript, updateResume } = useWorkspace();
  const tpl = getTemplate(id);
  const docs = type === "transcript" ? ws.transcripts : ws.resumes;
  const [target, setTarget] = useState<string>("new");
  const [resumeOpen, setResumeOpen] = useState(false);

  const apply = () => {
    if (target === "new") {
      if (type === "transcript") {
        const t = createTranscript();
        updateTranscript(t.id, (x) => ({ ...x, appearance: { ...x.appearance, templateId: id, accent: tpl.defaultAccent } }));
        router.push(`/app/transcripts/${t.id}`);
      } else {
        setResumeOpen(true);
      }
      return;
    }
    if (type === "transcript") {
      updateTranscript(target, (x) => ({ ...x, appearance: { ...x.appearance, templateId: id, accent: tpl.defaultAccent } }));
      router.push(`/app/transcripts/${target}`);
    } else {
      updateResume(target, (x) => ({ ...x, appearance: { ...x.appearance, templateId: id, accent: tpl.defaultAccent, fontFamily: tpl.bodyFont === "inter" ? "sans" : "serif" } }));
      router.push(`/app/resumes/${target}`);
    }
    toast({ kind: "success", title: `Applied ${tpl.name}` });
  };

  if (resumeOpen) return <NewResumeDialog open onClose={onClose} templateId={id} />;

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={`Use ${tpl.name}`}
      description={tpl.description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="dark" onClick={apply}>
            {target === "new" ? "Create" : "Apply"}
          </Button>
        </>
      }
    >
      <label className="block text-xs font-medium text-ink/80" htmlFor="tpl-target">
        {type === "transcript" ? (
          <span className="flex items-center gap-1.5">
            <ScrollText className="size-3.5" /> Transcript
          </span>
        ) : (
          <span className="flex items-center gap-1.5">
            <FileText className="size-3.5" /> Résumé
          </span>
        )}
      </label>
      <Select id="tpl-target" className="mt-1.5" value={target} onChange={(e) => setTarget(e.target.value)}>
        <option value="new">New {type === "transcript" ? "transcript" : "résumé"}</option>
        {docs.map((d) => (
          <option key={d.id} value={d.id}>
            Apply to “{d.title}”
          </option>
        ))}
      </Select>
      <p className="mt-2 text-xs text-slate">Applying a template changes only the design. Your content stays the same.</p>
    </Dialog>
  );
}
