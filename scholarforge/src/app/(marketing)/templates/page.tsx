import type { Metadata } from "next";
import type { TemplateId } from "@/types";
import { TEMPLATES } from "@/lib/documents/templates";
import { TemplateGallery } from "@/components/marketing/template-gallery";

export const metadata: Metadata = {
  title: "Transcript and résumé templates",
  description: "Six professionally designed templates for high school transcripts and résumés, including an ATS-friendly résumé layout.",
};

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ type?: string; template?: string }> }) {
  const sp = await searchParams;
  const type = sp.type === "resume" ? "resume" : "transcript";
  const template = TEMPLATES.some((t) => t.id === sp.template) ? (sp.template as TemplateId) : undefined;
  return (
    <div className="relative">
      <div className="atmosphere-soft absolute inset-x-0 top-0 -z-10 h-[520px]" />
      <div className="mx-auto max-w-[1120px] px-6 pb-24 pt-36 sm:pt-44">
        <h1 className="max-w-3xl font-display text-[48px] leading-[1] tracking-[-0.025em] text-navy sm:text-[76px]">Templates</h1>
        <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink/60">
          Every template renders the same data, so you can switch at any time without retyping. Previews use a fictional student.
        </p>
        <div className="mt-14">
          <TemplateGallery initialType={type} initialTemplate={template} />
        </div>
      </div>
    </div>
  );
}
