import type { Metadata } from "next";
import { ProsePage } from "@/components/marketing/prose-page";

export const metadata: Metadata = { title: "Privacy", description: "How ScholarForge handles student information." };

export default function PrivacyPage() {
  return (
    <ProsePage title="Privacy" intro="ScholarForge handles academic records for students, many of them minors. We collect as little as possible and keep it private by default." updated="December 2026">
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account information:</strong> your email address and the name you provide, used to sign you in.</li>
        <li><strong>Records you enter:</strong> courses, grades, credits, activities, achievements and document settings.</li>
        <li><strong>Optional details:</strong> date of birth, student ID, address and phone are optional and hidden on documents unless you turn them on.</li>
      </ul>
      <h2>How it is stored</h2>
      <p>
        With an account, records are stored in a PostgreSQL database with row-level security: each row is tied to your account and the
        database only returns it to you. Without an account, the local workspace stores records in this browser only; clearing your
        browser data removes them.
      </p>
      <h2>Writing assistant</h2>
      <p>
        When you ask the assistant to improve text, only that text and its section type are sent to our AI provider. Your name, contact
        details, school and grades are not included. Suggestions are never applied without your approval.
      </p>
      <h2>Usage counts</h2>
      <p>
        To learn whether ScholarForge helps, we count a few steps (a visit, finishing the questions, saving a scholarship) as daily totals,
        with the kind of site you came from (for example Instagram or a shared link). We store no identifiers, cookies or IP addresses, never
        your answers, and nothing is counted when your browser sends Do Not Track or Global Privacy Control.
      </p>
      <h2>Sharing</h2>
      <p>Your documents are never published. We do not sell personal information or use it for advertising.</p>
      <h2>Your controls</h2>
      <ul>
        <li>Export everything as JSON from Settings at any time.</li>
        <li>Delete your account from Settings; all associated records are permanently removed.</li>
      </ul>
      <h2>Students under 13</h2>
      <p>ScholarForge is intended for high school students. Students under 13 should not create an account without a parent or guardian.</p>
      <p className="callout">
        This policy describes how the software is built. An operator deploying ScholarForge publicly should have it reviewed by counsel;
        see COMPLIANCE.md in the source repository.
      </p>
    </ProsePage>
  );
}
