"use client";
import { Paper } from "@/components/documents/paper";
import { TranscriptDocument } from "@/components/documents/transcript-document";
import { ResumeDocument } from "@/components/documents/resume-document";
import type { Resume, Transcript } from "@/types";

/** First page of a sample document, as rendered by the real document components. */
export function DocPreview({ transcript, resume, margin }: { transcript?: Transcript; resume?: Resume; margin: number }) {
  return (
    <Paper margin={margin} firstPageOnly>
      {transcript ? <TranscriptDocument transcript={transcript} /> : resume ? <ResumeDocument resume={resume} /> : null}
    </Paper>
  );
}
