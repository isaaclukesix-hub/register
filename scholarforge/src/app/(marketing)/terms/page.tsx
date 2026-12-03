import type { Metadata } from "next";
import { ProsePage } from "@/components/marketing/prose-page";

export const metadata: Metadata = { title: "Terms", description: "Terms of use for ScholarForge." };

export default function TermsPage() {
  return (
    <ProsePage title="Terms" intro="The short version: your records are yours, and you are responsible for their accuracy." updated="December 2026">
      <h2>Your content</h2>
      <p>You own everything you enter. You grant ScholarForge only the permissions needed to store it and generate your documents.</p>
      <h2>Accuracy</h2>
      <p>
        You are responsible for the accuracy of transcripts and résumés you create. ScholarForge calculates GPA from the data and policy
        you provide. It does not verify grades, issue official transcripts, or provide accreditation, and documents should be labeled
        accurately as student-prepared, parent/administrator-issued, or school-issued copies.
      </p>
      <h2>Signatures</h2>
      <p>ScholarForge provides blank signature lines. It does not create or reproduce signatures, and you may not use it to imitate one.</p>
      <h2>Acceptable use</h2>
      <p>Do not use ScholarForge to create misleading or fraudulent records, or to access another person&apos;s data.</p>
      <h2>No guarantees</h2>
      <p>ScholarForge does not guarantee admission, scholarships, employment or any other outcome.</p>
      <p className="callout">These terms are a starting point and should be reviewed by counsel before public launch.</p>
    </ProsePage>
  );
}
