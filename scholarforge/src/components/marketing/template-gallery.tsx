"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useInView } from "motion/react";
import { ArrowRight, Eye } from "lucide-react";
import type { Resume, TemplateId, Transcript } from "@/types";
import { TEMPLATES, getTemplate } from "@/lib/documents/templates";
import { sampleResume, sampleTranscript } from "@/lib/data/sample";
import { Paper } from "@/components/documents/paper";
import { TranscriptDocument } from "@/components/documents/transcript-document";
import { ResumeDocument } from "@/components/documents/resume-document";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/utils";

type DocType = "transcript" | "resume";

function withTemplate<T extends Transcript | Resume>(doc: T, id: TemplateId): T {
  const t = getTemplate(id);
  const appearance = { ...doc.appearance, templateId: id, accent: t.defaultAccent } as T["appearance"];
  if ("sections" in doc) (appearance as Resume["appearance"]).fontFamily = t.bodyFont === "inter" ? "sans" : "serif";
  return { ...doc, appearance };
}

function Thumb({ type, id }: { type: DocType; id: TemplateId }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "200px" });
  const base = useMemo(() => (type === "transcript" ? sampleTranscript() : sampleResume()), [type]);
  return (
    <div ref={ref} className="aspect-[8.5/11] w-full">
      {inView ? (
        <Paper margin={0.55} firstPageOnly shadow={false}>
          {type === "transcript" ? (
            <TranscriptDocument transcript={withTemplate(base as Transcript, id)} />
          ) : (
            <ResumeDocument resume={withTemplate(base as Resume, id)} />
          )}
        </Paper>
      ) : (
        <div className="skeleton size-full" />
      )}
    </div>
  );
}

/**
 * Template gallery with hover-to-enlarge preview, type switcher and a working
 * "Use template" action (creates a document in the app with that template).
 */
export function TemplateGallery({ initialType = "transcript", initialTemplate }: { initialType?: DocType; initialTemplate?: TemplateId }) {
  const router = useRouter();
  const [type, setType] = useState<DocType>(initialType);
  const [active, setActive] = useState<TemplateId>(initialTemplate ?? "academic-classic");
  const [dialog, setDialog] = useState<TemplateId | null>(null);
  const tpl = getTemplate(active);
  const base = useMemo(() => (type === "transcript" ? sampleTranscript() : sampleResume()), [type]);

  const use = (id: TemplateId) => router.push(`/app/templates?use=${id}&type=${type}`);

  return (
    <div>
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <Segmented<DocType>
          ariaLabel="Document type"
          value={type}
          onChange={setType}
          options={[
            { value: "transcript", label: "Transcripts" },
            { value: "resume", label: "Résumés" },
          ]}
        />
        <p className="text-[13px] text-slate">Hover a template to preview it. All templates work for both documents.</p>
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.25fr_1fr]">
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3">
          {TEMPLATES.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onMouseEnter={() => setActive(t.id)}
                onFocus={() => setActive(t.id)}
                onClick={() => {
                  setActive(t.id);
                  if (window.matchMedia("(max-width: 1023px)").matches) setDialog(t.id);
                }}
                aria-pressed={active === t.id}
                className="group block w-full text-left"
              >
                <div
                  className={cn(
                    "overflow-hidden rounded-lg bg-white ring-1 transition-all duration-300",
                    active === t.id ? "ring-2 ring-brand shadow-float" : "ring-line group-hover:-translate-y-1 group-hover:shadow-float",
                  )}
                >
                  <Thumb type={type} id={t.id} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-[14px] font-medium text-ink">{t.name}</span>
                  {t.atsFriendly ? <span className="rounded bg-ice px-1.5 py-0.5 text-[10.5px] font-medium text-brand-700">ATS</span> : null}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-slate">{t.description}</p>
              </button>
            </li>
          ))}
        </ul>

        <div className="hidden lg:block">
          <div className="sticky top-24">
            <div className="rounded-2xl bg-[linear-gradient(180deg,#eef4fd,#f7f9fc)] p-6 ring-1 ring-line">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${type}-${active}`}
                  initial={{ opacity: 0, scale: 0.985, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.99 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Paper margin={0.55} firstPageOnly>
                    {type === "transcript" ? (
                      <TranscriptDocument transcript={withTemplate(base as Transcript, active)} />
                    ) : (
                      <ResumeDocument resume={withTemplate(base as Resume, active)} />
                    )}
                  </Paper>
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="mt-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-[15px] font-medium text-ink">{tpl.name}</p>
                <p className="text-[12.5px] text-slate">{tpl.atsFriendly ? "Single column, ATS-friendly" : "Print-optimized layout"}</p>
              </div>
              <Button variant="dark" onClick={() => use(active)}>
                Use template <ArrowRight />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Dialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog ? getTemplate(dialog).name : ""}
        description={dialog ? getTemplate(dialog).description : undefined}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              Close
            </Button>
            <Button variant="dark" onClick={() => dialog && use(dialog)}>
              Use template <ArrowRight />
            </Button>
          </>
        }
      >
        {dialog ? (
          <div className="mx-auto max-w-md">
            <Paper margin={0.55} firstPageOnly>
              {type === "transcript" ? (
                <TranscriptDocument transcript={withTemplate(base as Transcript, dialog)} />
              ) : (
                <ResumeDocument resume={withTemplate(base as Resume, dialog)} />
              )}
            </Paper>
          </div>
        ) : null}
      </Dialog>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate lg:hidden">
        <Eye className="size-3.5" /> Tap a template for a full-size preview.
      </p>
    </div>
  );
}
