"use client";
import { useRef } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import type { Transcript, TranscriptVisibility } from "@/types";
import { SUBJECTS } from "@/types";
import { getTemplate } from "@/lib/documents/templates";
import { computeGraduationProgress, formatCredits } from "@/lib/gpa/engine";
import { AppearanceControls, TemplatePicker } from "../appearance";
import { Button, IconButton } from "@/components/ui/button";
import { Input, Switch } from "@/components/ui/form";
import { useToast } from "@/components/ui/overlay";
import { uid } from "@/lib/utils";

type Apply = (fn: (t: Transcript) => Transcript, key?: string) => void;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-slate">{hint}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

const VIS: { key: keyof TranscriptVisibility; label: string }[] = [
  { key: "schoolContact", label: "School contact information" },
  { key: "courseLevelColumn", label: "Course level column" },
  { key: "annualGpa", label: "GPA for each year" },
  { key: "testScores", label: "Standardized test scores" },
  { key: "honors", label: "Academic honors" },
  { key: "requirements", label: "Graduation requirements" },
  { key: "gradingScale", label: "Grading scale and GPA policy" },
  { key: "signature", label: "Signature lines" },
  { key: "logo", label: "School logo" },
];

export function DesignPanel({ t, apply }: { t: Transcript; apply: Apply }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const onLogo = (file: File) => {
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(file.type)) return toast({ kind: "error", title: "Use a PNG, JPG, WebP or SVG image." });
    if (file.size > 300 * 1024) return toast({ kind: "error", title: "Logo must be under 300 KB." });
    const reader = new FileReader();
    reader.onload = () => apply((x) => ({ ...x, logoDataUrl: String(reader.result), visibility: { ...x.visibility, logo: true } }));
    reader.readAsDataURL(file);
  };
  return (
    <div className="space-y-10 px-4 py-6 sm:px-6">
      <Section title="Template">
        <TemplatePicker
          value={t.appearance.templateId}
          onChange={(id) => apply((x) => ({ ...x, appearance: { ...x.appearance, templateId: id, accent: getTemplate(id).defaultAccent } }))}
        />
      </Section>
      <Section title="Appearance">
        <AppearanceControls value={t.appearance} onChange={(patch, key) => apply((x) => ({ ...x, appearance: { ...x.appearance, ...patch } }), key ? `appearance:${key}` : undefined)} />
      </Section>
      <Section title="School logo" hint="Optional. PNG, JPG, WebP or SVG under 300 KB.">
        <div className="flex items-center gap-3">
          {t.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.logoDataUrl} alt="School logo" className="size-14 rounded-md border border-line object-contain p-1" />
          ) : (
            <div className="flex size-14 items-center justify-center rounded-md border border-dashed border-slate-300 text-slate">
              <ImagePlus className="size-5" />
            </div>
          )}
          <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
            {t.logoDataUrl ? "Replace" : "Upload logo"}
          </Button>
          {t.logoDataUrl ? (
            <Button variant="ghost" size="sm" onClick={() => apply((x) => ({ ...x, logoDataUrl: undefined }))}>
              Remove
            </Button>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onLogo(f);
              e.target.value = "";
            }}
          />
        </div>
      </Section>
      <Section title="Show on transcript">
        <div className="grid gap-3 sm:grid-cols-2">
          {VIS.map((v) => (
            <Switch key={v.key} checked={t.visibility[v.key]} onChange={(val) => apply((x) => ({ ...x, visibility: { ...x.visibility, [v.key]: val } }))} label={v.label} />
          ))}
        </div>
      </Section>
    </div>
  );
}

export function ExtrasPanel({ t, apply }: { t: Transcript; apply: Apply }) {
  const progress = computeGraduationProgress(t.courses, t.requirements, t.policy);
  const list = <K extends "testScores" | "honors" | "requirements" | "signatureLines">(key: K, fn: (items: Transcript[K]) => Transcript[K], k?: string) =>
    apply((x) => ({ ...x, [key]: fn(x[key]) }), k);
  return (
    <div className="space-y-10 px-4 py-6 sm:px-6">
      <Section title="Standardized test scores" hint="Include only official scores you have received.">
        <div className="space-y-2">
          {t.testScores.map((s) => (
            <div key={s.id} className="grid grid-cols-[1fr_80px_110px_1fr_32px] items-center gap-2">
              <Input aria-label="Test name" placeholder="SAT" value={s.name} onChange={(e) => list("testScores", (xs) => xs.map((y) => (y.id === s.id ? { ...y, name: e.target.value } : y)), `ts:${s.id}:n`)} />
              <Input aria-label="Score" placeholder="1450" value={s.score} onChange={(e) => list("testScores", (xs) => xs.map((y) => (y.id === s.id ? { ...y, score: e.target.value } : y)), `ts:${s.id}:s`)} />
              <Input aria-label="Date" type="month" value={s.date} onChange={(e) => list("testScores", (xs) => xs.map((y) => (y.id === s.id ? { ...y, date: e.target.value } : y)))} />
              <Input aria-label="Details" placeholder="Section scores" value={s.detail ?? ""} onChange={(e) => list("testScores", (xs) => xs.map((y) => (y.id === s.id ? { ...y, detail: e.target.value || undefined } : y)), `ts:${s.id}:d`)} />
              <IconButton label="Remove test" size="xs" onClick={() => list("testScores", (xs) => xs.filter((y) => y.id !== s.id))}>
                <Trash2 />
              </IconButton>
            </div>
          ))}
          <Button variant="ghost" size="xs" onClick={() => list("testScores", (xs) => [...xs, { id: uid(), name: "", score: "", date: "" }])}>
            <Plus /> Add test score
          </Button>
        </div>
      </Section>

      <Section title="Academic honors">
        <div className="space-y-2">
          {t.honors.map((h) => (
            <div key={h.id} className="grid grid-cols-[1fr_90px_32px] items-center gap-2">
              <Input aria-label="Honor" placeholder="Honor or distinction" value={h.title} onChange={(e) => list("honors", (xs) => xs.map((y) => (y.id === h.id ? { ...y, title: e.target.value } : y)), `h:${h.id}:t`)} />
              <Input aria-label="Year" placeholder="2026" value={h.year} onChange={(e) => list("honors", (xs) => xs.map((y) => (y.id === h.id ? { ...y, year: e.target.value } : y)), `h:${h.id}:y`)} />
              <IconButton label="Remove honor" size="xs" onClick={() => list("honors", (xs) => xs.filter((y) => y.id !== h.id))}>
                <Trash2 />
              </IconButton>
            </div>
          ))}
          <Button variant="ghost" size="xs" onClick={() => list("honors", (xs) => [...xs, { id: uid(), title: "", year: "" }])}>
            <Plus /> Add honor
          </Button>
        </div>
      </Section>

      <Section title="Graduation requirements" hint="Credits earned are matched to requirements by subject name.">
        <datalist id="sf-req-subjects">
          {SUBJECTS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <div className="space-y-2">
          {t.requirements.map((r) => {
            const item = progress.items.find((i) => i.requirement.id === r.id);
            return (
              <div key={r.id} className="grid grid-cols-[1fr_80px_90px_32px] items-center gap-2">
                <Input aria-label="Subject" list="sf-req-subjects" value={String(r.subject)} onChange={(e) => list("requirements", (xs) => xs.map((y) => (y.id === r.id ? { ...y, subject: e.target.value } : y)), `r:${r.id}:s`)} />
                <Input aria-label="Required credits" inputMode="decimal" value={String(r.required)} onChange={(e) => list("requirements", (xs) => xs.map((y) => (y.id === r.id ? { ...y, required: Math.max(0, Number(e.target.value) || 0) } : y)), `r:${r.id}:n`)} />
                <span className={item?.complete ? "text-xs text-emerald-700" : "text-xs text-slate"}>
                  {formatCredits(item?.earned ?? 0)} earned
                </span>
                <IconButton label="Remove requirement" size="xs" onClick={() => list("requirements", (xs) => xs.filter((y) => y.id !== r.id))}>
                  <Trash2 />
                </IconButton>
              </div>
            );
          })}
          <Button variant="ghost" size="xs" onClick={() => list("requirements", (xs) => [...xs, { id: uid(), subject: "Elective", required: 1 }])}>
            <Plus /> Add requirement
          </Button>
        </div>
      </Section>

      <Section title="Signature lines" hint="Blank lines to be signed by hand. ScholarForge never generates or reproduces signatures.">
        <div className="space-y-2">
          {t.signatureLines.map((s) => (
            <div key={s.id} className="grid grid-cols-[1fr_32px] items-center gap-2">
              <Input aria-label="Signature label" value={s.label} onChange={(e) => list("signatureLines", (xs) => xs.map((y) => (y.id === s.id ? { ...y, label: e.target.value } : y)), `sig:${s.id}`)} />
              <IconButton label="Remove signature line" size="xs" onClick={() => list("signatureLines", (xs) => xs.filter((y) => y.id !== s.id))}>
                <Trash2 />
              </IconButton>
            </div>
          ))}
          <Button variant="ghost" size="xs" onClick={() => list("signatureLines", (xs) => [...xs, { id: uid(), label: "Signature" }])}>
            <Plus /> Add signature line
          </Button>
        </div>
      </Section>
    </div>
  );
}
