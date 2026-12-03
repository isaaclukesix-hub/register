"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ResumePurpose, TemplateId } from "@/types";
import { RESUME_PURPOSES } from "@/types";
import { useWorkspace } from "@/lib/data/workspace-context";
import { newResume } from "@/lib/data/factories";
import { prefillResume } from "@/lib/data/resume-prefill";
import { Button } from "@/components/ui/button";
import { Field, Input, Switch } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

export function NewResumeDialog({ open, onClose, templateId }: { open: boolean; onClose: () => void; templateId?: TemplateId }) {
  const router = useRouter();
  const { ws, createResume } = useWorkspace();
  const [purpose, setPurpose] = useState<ResumePurpose>("college");
  const [title, setTitle] = useState("");
  const [useProfile, setUseProfile] = useState(true);
  const transcript = ws.transcripts.find((t) => t.id === ws.profile.primaryTranscriptId) ?? ws.transcripts[0];

  const create = () => {
    const label = RESUME_PURPOSES.find((p) => p.value === purpose)!.label;
    let base = newResume({ purpose, title: title.trim() || `${label.replace(" applications", "").replace(" opportunities", "")} résumé`, fullName: ws.profile.fullName, email: ws.profile.email });
    if (templateId) base = { ...base, appearance: { ...base.appearance, templateId } };
    if (useProfile) base = prefillResume(base, { achievements: ws.achievements, transcript });
    const r = createResume(undefined, { ...base });
    onClose();
    router.push(`/app/resumes/${r.id}`);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New résumé"
      description="Choose who it's for. You can change everything later."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="dark" onClick={create}>
            Create résumé
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Purpose">
          {RESUME_PURPOSES.map((p) => (
            <button
              key={p.value}
              type="button"
              role="radio"
              aria-checked={purpose === p.value}
              onClick={() => setPurpose(p.value)}
              className={cn("rounded-lg border px-3 py-2.5 text-left text-[13px] transition-colors", purpose === p.value ? "border-brand bg-ice/60 text-ink ring-2 ring-brand/15" : "border-line text-ink/80 hover:border-slate-300")}
            >
              {p.label}
            </button>
          ))}
        </div>
        <Field label="Title" optional>
          {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Engineering internships" />}
        </Field>
        <Switch
          checked={useProfile}
          onChange={setUseProfile}
          label="Start from my records"
          description={
            ws.achievements.length || transcript
              ? `Copies ${ws.achievements.length} achievement${ws.achievements.length === 1 ? "" : "s"}${transcript ? " and your school and GPA" : ""} into matching sections.`
              : "Your profile is empty, so sections will start blank."
          }
        />
      </div>
    </Dialog>
  );
}
