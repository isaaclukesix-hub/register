"use client";
import { motion } from "motion/react";
import { Check, FileDown, Lightbulb } from "lucide-react";
import { sampleResume, sampleTranscript } from "@/lib/data/sample";
import { computeGpa, computeSubjectGpas, formatCredits, formatGpa } from "@/lib/gpa/engine";
import { Paper } from "@/components/documents/paper";
import { TranscriptDocument } from "@/components/documents/transcript-document";
import { ResumeDocument } from "@/components/documents/resume-document";
import type { Resume } from "@/types";
import { Eyebrow, Reveal } from "./reveal";

const transcript = sampleTranscript();
const resume = sampleResume();
const ease = [0.16, 1, 0.3, 1] as const;

function Copy({ eyebrow, title, body, points }: { eyebrow: string; title: string; body: string; points?: string[] }) {
  return (
    <Reveal>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h3 className="mt-4 font-display text-[36px] leading-[1.05] tracking-[-0.02em] text-navy sm:text-[46px] text-balance">{title}</h3>
      <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/65 text-pretty">{body}</p>
      {points ? (
        <ul className="mt-6 space-y-2.5">
          {points.map((p) => (
            <li key={p} className="flex items-start gap-2.5 text-[14.5px] text-ink/75">
              <Check className="mt-0.5 size-4 shrink-0 text-brand" strokeWidth={2.25} />
              {p}
            </li>
          ))}
        </ul>
      ) : null}
    </Reveal>
  );
}

export function Features() {
  return (
    <section id="features" className="scroll-mt-24 space-y-28 overflow-x-clip py-24 sm:space-y-40 sm:py-32">
      <TranscriptFeature />
      <ResumeFeature />
      <IntelligenceFeature />
      <DiscoveryFeature />
      <ExportFeature />
    </section>
  );
}

function TranscriptFeature() {
  return (
    <div className="mx-auto grid max-w-[1120px] items-center gap-14 px-6 lg:grid-cols-[1fr_1.15fr]">
      <Copy
        eyebrow="Transcripts"
        title="A transcript that reads like it came from a registrar."
        body="Build accurate, organized transcripts with configurable GPA scales, course credits, academic years and institutional information. Every policy is printed on the document so readers know exactly how the numbers were calculated."
        points={[
          "Ninth through twelfth grade, summer and dual enrollment",
          "Standard, Honors, AP, IB, Dual Enrollment and College Prep",
          "Clear labels for student-prepared, parent-issued and school-issued records",
        ]}
      />
      <div className="relative">
        <div className="absolute -inset-8 -z-10 rounded-[32px] atmosphere-soft opacity-80" />
        <motion.div
          initial={{ opacity: 0, y: 30, rotate: 1.5 }}
          whileInView={{ opacity: 1, y: 0, rotate: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 1, ease }}
          className="relative mx-auto max-w-[560px]"
        >
          {/* A close crop of the header and first year, so this reads differently from the hero. */}
          <div className="h-[380px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_72%,transparent)] sm:h-[440px]">
            <Paper margin={0.55} firstPageOnly>
              <TranscriptDocument transcript={transcript} />
            </Paper>
          </div>
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.3, ease }}
            className="absolute -right-3 top-16 w-[210px] rounded-lg border border-line bg-white/95 p-3 shadow-float backdrop-blur sm:-right-10"
            aria-hidden
          >
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-slate">Grading policy</p>
            {[
              ["Scale", "4.0 plus/minus"],
              ["Honors", "+0.5"],
              ["AP / IB / DE", "+1.0"],
              ["Incompletes", "Excluded"],
            ].map(([k, v]) => (
              <div key={k} className="mt-1.5 flex justify-between text-[11.5px]">
                <span className="text-slate">{k}</span>
                <span className="font-medium text-navy">{v}</span>
              </div>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

function ResumeFeature() {
  const versions: { label: string; r: Resume }[] = [
    { label: "Scholarship", r: { ...resume, appearance: { ...resume.appearance, templateId: "collegiate", accent: "#1D4ED8", fontFamily: "serif" } } },
    { label: "Job", r: { ...resume, appearance: { ...resume.appearance, templateId: "minimal", accent: "#111827", fontFamily: "sans" } } },
    { label: "College", r: resume },
  ];
  return (
    <div className="mx-auto grid max-w-[1120px] items-center gap-14 px-6 lg:grid-cols-[1.15fr_1fr]">
      <div className="relative order-2 h-[440px] sm:h-[520px] lg:order-1" aria-hidden>
        {versions.map((v, i) => (
          <motion.div
            key={v.label}
            initial={{ opacity: 0, y: 40, rotate: 0 }}
            whileInView={{ opacity: 1, y: 0, rotate: (i - 1) * 5 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 1, delay: i * 0.12, ease }}
            className="absolute top-6 w-[56%] max-w-[300px]"
            style={{ left: `${8 + i * 18}%`, zIndex: i }}
          >
            <Paper margin={0.5} firstPageOnly>
              <ResumeDocument resume={v.r} />
            </Paper>
            <span className="absolute -top-3 left-3 rounded-md bg-navy px-2 py-0.5 text-[10.5px] font-medium text-white shadow">{v.label}</span>
          </motion.div>
        ))}
      </div>
      <div className="order-1 lg:order-2">
        <Copy
          eyebrow="Résumés"
          title="One record. A résumé for every opportunity."
          body="Turn academic accomplishments, work experience, leadership and activities into polished résumés. Keep separate versions for college, scholarship, job, internship and leadership applications without retyping a thing."
          points={["Fifteen section types, reordered by drag and drop", "ATS-friendly single-column template", "Margins, typography and one-page fitting"]}
        />
      </div>
    </div>
  );
}

function IntelligenceFeature() {
  const overall = computeGpa(transcript.courses, transcript.policy);
  const subjects = computeSubjectGpas(transcript.courses, transcript.policy).filter((s) => s.unweighted !== null).slice(0, 6);
  return (
    <div className="mx-auto max-w-[1120px] px-6">
      <div className="relative overflow-hidden rounded-3xl bg-navy px-6 py-14 text-white sm:px-14 sm:py-20">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_85%_0%,rgb(37_99_235/0.45),transparent_70%),radial-gradient(40%_60%_at_0%_100%,rgb(139_92_246/0.18),transparent_70%)]" />
        <div className="relative grid gap-12 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <p className="flex items-center gap-2.5 text-[13px] font-medium text-white/60">
              <span aria-hidden className="h-px w-6 bg-electric" />
              Academic intelligence
            </p>
            <h3 className="mt-4 font-display text-[36px] leading-[1.05] tracking-[-0.02em] sm:text-[46px]">Know exactly where you stand.</h3>
            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-white/65">
              Weighted and unweighted GPA, credits earned, and graduation progress, calculated by subject, semester and year. Every
              excluded course comes with the reason it was excluded.
            </p>
            <div className="mt-10 grid max-w-md grid-cols-3 gap-px overflow-hidden rounded-xl bg-white/10">
              {[
                ["Weighted", formatGpa(overall.weighted)],
                ["Unweighted", formatGpa(overall.unweighted)],
                ["Credits", formatCredits(overall.creditsEarned)],
              ].map(([k, v]) => (
                <div key={k} className="bg-navy/80 px-4 py-4">
                  <p className="text-[12px] text-white/50">{k}</p>
                  <p className="mt-1 font-display text-4xl tabular-nums">{v}</p>
                </div>
              ))}
            </div>
          </Reveal>
          <div className="self-center">
            <p className="text-xs text-white/50">Subject GPA, unweighted</p>
            <ul className="mt-4 space-y-4">
              {subjects.map((s, i) => (
                <li key={String(s.subject)}>
                  <div className="flex justify-between text-[13px]">
                    <span className="text-white/75">{s.subject}</span>
                    <span className="tabular-nums text-white">{formatGpa(s.unweighted)}</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: (s.unweighted ?? 0) / 4 }}
                      viewport={{ once: true }}
                      transition={{ duration: 1.1, delay: i * 0.08, ease }}
                      className="h-full origin-left rounded-full bg-electric"
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function DiscoveryFeature() {
  const qa = [
    { q: "Have you trained or mentored other students?", a: "Yes — I run weekly build sessions for new robotics members." },
    { q: "Have you organized an event or led a team?", a: "I planned our co-op's spring robotics showcase." },
    { q: "Have you participated in community service?", a: "Reading tutor at the public library since ninth grade." },
  ];
  return (
    <div className="mx-auto grid max-w-[1120px] items-center gap-14 px-6 lg:grid-cols-[1fr_1.1fr]">
      <Copy
        eyebrow="Achievement discovery"
        title="Find the accomplishments you forgot you had."
        body="Guided questions help students recall mentoring, organizing, service and independent work, then the assistant helps phrase it clearly. It works only from what you tell it, and you review every suggestion."
        points={["Never invents awards, titles, numbers or experience", "Accept, reject or regenerate every suggestion", "Only the text being edited is sent for rewriting"]}
      />
      <div className="space-y-3">
        {qa.map((x, i) => (
          <motion.div
            key={x.q}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.7, delay: i * 0.12, ease }}
            className="rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04)]"
            style={{ marginLeft: `${i * 6}%` }}
          >
            <p className="flex items-center gap-2 text-[13.5px] font-medium text-navy">
              <Lightbulb className="size-4 text-brand" strokeWidth={1.75} />
              {x.q}
            </p>
            <p className="mt-2 border-l-2 border-ice pl-3 text-[13.5px] text-ink/65">{x.a}</p>
          </motion.div>
        ))}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, delay: 0.45, ease }}
          className="ml-[18%] rounded-xl bg-ice/70 p-4 text-[13px] text-navy"
        >
          <span className="font-medium">Added to your profile:</span> Leadership · Robotics showcase organizer
        </motion.div>
      </div>
    </div>
  );
}

function ExportFeature() {
  return (
    <div className="mx-auto max-w-[1120px] px-6">
      <div className="grid items-center gap-14 rounded-3xl border border-line bg-[linear-gradient(180deg,#f7f9fc,#fff)] px-6 py-14 sm:px-14 lg:grid-cols-[1fr_1fr]">
        <Copy
          eyebrow="PDF export"
          title="Print-ready PDFs. No watermark. Ever."
          body="Download high-resolution US Letter PDFs with crisp, selectable text, preserved typography and page breaks that fall between sections, not through them."
        />
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.8, ease }}
          className="overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04),0_24px_48px_-32px_rgb(15_23_42/0.35)]"
        >
          <div className="flex items-center gap-3 border-b border-line px-5 py-4">
            <span className="flex h-9 w-7 items-end justify-center rounded-[3px] border border-line bg-mist pb-1 text-[7.5px] font-semibold tracking-wide text-brand">PDF</span>
            <div className="min-w-0">
              <p className="truncate font-mono text-[12.5px] text-navy">Morgan_Avery_Transcript_2027.pdf</p>
              <p className="text-[11.5px] text-slate">Generated just now · ready to send</p>
            </div>
            <FileDown className="ml-auto size-4 shrink-0 text-slate" strokeWidth={1.75} />
          </div>
          <dl className="divide-y divide-line text-[13px]">
            {[
              ["Page size", "US Letter, 8.5 × 11 in"],
              ["Text", "Vector, selectable, searchable"],
              ["Fonts", "Embedded, so it prints the same everywhere"],
              ["Page breaks", "Never through a table row or after a heading"],
              ["Branding", "None. It's your document."],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-3 px-5 py-3">
                <dt className="text-slate">{k}</dt>
                <dd className="text-navy">{v}</dd>
              </div>
            ))}
          </dl>
        </motion.div>
      </div>
    </div>
  );
}
