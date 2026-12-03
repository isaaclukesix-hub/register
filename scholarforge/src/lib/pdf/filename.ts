import type { Resume, Transcript } from "@/types";
import { RESUME_PURPOSES } from "@/types";

function clean(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function nameParts(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return clean(parts[0]);
  return `${clean(parts[parts.length - 1])}_${clean(parts.slice(0, -1).join(" "))}`;
}

/** e.g. Morgan_Avery_Transcript_2027.pdf, Morgan_Avery_Resume_College.pdf */
export function documentFilename(type: "transcript" | "resume", doc: Transcript | Resume): string {
  if (type === "transcript") {
    const t = doc as Transcript;
    const who = nameParts(t.student.fullName) || clean(t.title) || "Transcript";
    return [who, "Transcript", t.student.graduationYear, t.status === "draft" ? "Draft" : ""].filter(Boolean).join("_") + ".pdf";
  }
  const r = doc as Resume;
  const who = nameParts(r.contact.fullName) || "Resume";
  const purpose = RESUME_PURPOSES.find((p) => p.value === r.purpose)?.label.split(" ")[0];
  return [who, "Resume", purpose && r.purpose !== "general" ? purpose : ""].filter(Boolean).join("_") + ".pdf";
}
