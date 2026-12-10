"use client";
import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Eyebrow, Reveal } from "./reveal";

export const FAQS = [
  {
    q: "Is scholarship discovery really free?",
    a: "Yes. Answering the questions, seeing your matches, reading why each one fits and saving them are free, with no account required. Premium tools for organizing applications may be offered later; payments are not active today.",
  },
  {
    q: "Where do the scholarships come from?",
    a: "Each listing comes from the provider’s official page, records where it came from and shows when its details were last checked. Expired listings are left out. If no verified listings match you, ScholarForge says so instead of padding the results.",
  },
  {
    q: "How are matches decided?",
    a: "Your answers are turned into themes (a finance club points to business, economics and leadership, for example) and compared with what each scholarship looks for. Eligibility is checked separately: what you meet, what you don’t, and what you need to confirm. The fit label describes how well a scholarship matches your profile. It is not your chance of winning.",
  },
  {
    q: "Do I have to share sensitive information?",
    a: "No. Questions about financial need or being a first-generation student are optional, and ScholarForge never guesses things like these from your other answers. When you describe your activities in your own words, you confirm what was understood before it is used.",
  },
  {
    q: "Can homeschool students use ScholarForge?",
    a: "Yes. ScholarForge was designed with homeschool families in mind. You can record courses from home instruction, co-ops, online providers and community colleges, name the parent or administrator who issues the transcript, and print a clear statement of your grading policy. Requirements for homeschool records vary by state and by the institution receiving them, so check what each school or program asks for.",
  },
  {
    q: "How does GPA calculation work?",
    a: "GPA is credit-weighted: each course's quality points are multiplied by its credits attempted, summed, and divided by total credits. Unweighted GPA uses your grading scale only. Weighted GPA adds the bonus you set for each course level, such as +0.5 for Honors or +1.0 for AP, with an optional cap. Pass/fail, withdrawn and in-progress courses are handled by explicit rules shown next to every result.",
  },
  {
    q: "Can I import an existing transcript?",
    a: "You can upload a CSV file or a text-based PDF. ScholarForge extracts the course rows it can recognize and shows them for review. Nothing is saved until you confirm, and missing courses, grades or credits are never filled in automatically. Scanned image PDFs cannot be read; enter those courses manually.",
  },
  {
    q: "Can I customize my grading scale?",
    a: "Yes. Start from a common preset, then edit every letter, percentage cut-off and quality-point value. You also control level weights, weighted caps, and how incompletes, pass/fail and in-progress courses are treated.",
  },
  {
    q: "Can I create multiple résumés?",
    a: "Yes. Create as many versions as you need for college, scholarship, job, internship or leadership applications. Each version pulls from the same achievement profile, so you never retype the same activity.",
  },
  {
    q: "How do PDF exports work?",
    a: "Documents are rendered on the server into US Letter PDFs with selectable text, embedded fonts and your chosen margins. No watermark or ScholarForge branding is added. Filenames describe the document, for example Morgan_Avery_Resume_College.pdf.",
  },
  {
    q: "Is my academic information private?",
    a: "Your records are private by default and are never published. With an account, each row in the database is protected so only you can read or change it. The writing assistant sends only the text you ask it to improve, without your name or contact details. You can export or permanently delete your data at any time from Settings.",
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  const base = useId();
  return (
    <section id="faq" className="scroll-mt-24 py-24 sm:py-32">
      <div className="mx-auto grid max-w-[1120px] gap-12 px-6 lg:grid-cols-[1fr_1.6fr]">
        <Reveal>
          <Eyebrow>Questions</Eyebrow>
          <h2 className="mt-5 font-display text-[40px] leading-[1.04] tracking-[-0.02em] text-navy sm:text-[52px]">Good questions, plain answers.</h2>
        </Reveal>
        <div className="border-t border-line">
          {FAQS.map((f, i) => {
            const isOpen = open === i;
            return (
              <div key={f.q} className="border-b border-line">
                <h3>
                  <button
                    type="button"
                    id={`${base}-q${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`${base}-a${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex w-full items-center justify-between gap-6 py-5 text-left text-[16.5px] tracking-tight text-navy"
                  >
                    {f.q}
                    <Plus className={cn("size-4 shrink-0 text-slate transition-transform duration-300", isOpen && "rotate-45")} />
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      id={`${base}-a${i}`}
                      role="region"
                      aria-labelledby={`${base}-q${i}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="max-w-2xl pb-6 text-[15px] leading-relaxed text-ink/65">{f.a}</p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
