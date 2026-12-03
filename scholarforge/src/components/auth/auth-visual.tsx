"use client";
import { useMemo } from "react";
import { motion } from "motion/react";
import { sampleTranscript } from "@/lib/data/sample";
import { Paper } from "@/components/documents/paper";
import { TranscriptDocument } from "@/components/documents/transcript-document";

export function AuthVisual() {
  const t = useMemo(() => sampleTranscript(), []);
  return (
    <div className="atmosphere relative hidden overflow-hidden lg:block" aria-hidden>
      <div className="absolute inset-0 hairline-grid opacity-40" />
      <div className="relative flex h-full flex-col justify-between p-12">
        <p className="font-display max-w-md text-[44px] leading-[1.05] tracking-tight text-navy">
          Everything you&apos;ve accomplished. <em className="text-brand">Everything you&apos;re becoming.</em>
        </p>
        <motion.div initial={{ opacity: 0, y: 24, rotate: -1 }} animate={{ opacity: 1, y: 0, rotate: -2 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} className="mx-auto w-[78%] max-w-[520px]">
          <Paper margin={0.5} firstPageOnly>
            <TranscriptDocument transcript={t} />
          </Paper>
        </motion.div>
        <p className="text-xs text-slate">Sample transcript with fictional data.</p>
      </div>
    </div>
  );
}
