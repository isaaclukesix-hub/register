import type { TemplateId } from "@/types";

/**
 * Document templates. Each template is a set of typographic and layout tokens
 * consumed by both the transcript and the résumé renderer, so a student's two
 * documents can share a consistent look.
 */
export interface DocumentTemplate {
  id: TemplateId;
  name: string;
  description: string;
  /** Font stack for headings and body. */
  headingFont: "garamond" | "source-serif" | "inter";
  bodyFont: "garamond" | "source-serif" | "inter";
  /** Base body size in points. */
  baseSize: number;
  headerAlign: "left" | "center";
  /** Visual treatment for section headings. */
  sectionStyle: "rule" | "caps" | "band" | "underline" | "plain";
  nameCase: "normal" | "upper" | "small-caps";
  defaultAccent: string;
  atsFriendly: boolean;
  /** Draws a full-width rule under the header block. */
  headerRule: "none" | "thin" | "double" | "accent";
}

export const TEMPLATES: DocumentTemplate[] = [
  {
    id: "academic-classic",
    name: "Academic Classic",
    description: "Garamond serif, centered header, and fine rules. Formal and timeless.",
    headingFont: "garamond",
    bodyFont: "garamond",
    baseSize: 10.5,
    headerAlign: "center",
    sectionStyle: "rule",
    nameCase: "small-caps",
    defaultAccent: "#1E3A8A",
    atsFriendly: false,
    headerRule: "double",
  },
  {
    id: "modern-scholar",
    name: "Modern Scholar",
    description: "A clean sans-serif layout with a single color accent and an airy rhythm.",
    headingFont: "inter",
    bodyFont: "inter",
    baseSize: 9.5,
    headerAlign: "left",
    sectionStyle: "caps",
    nameCase: "normal",
    defaultAccent: "#2563EB",
    atsFriendly: false,
    headerRule: "accent",
  },
  {
    id: "executive",
    name: "Executive",
    description: "Strong section bands and confident hierarchy for professional applications.",
    headingFont: "source-serif",
    bodyFont: "inter",
    baseSize: 9.5,
    headerAlign: "left",
    sectionStyle: "band",
    nameCase: "upper",
    defaultAccent: "#0B1220",
    atsFriendly: false,
    headerRule: "thin",
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "Single column, standard headings, and no decoration. Optimized for applicant tracking systems.",
    headingFont: "inter",
    bodyFont: "inter",
    baseSize: 10,
    headerAlign: "left",
    sectionStyle: "plain",
    nameCase: "normal",
    defaultAccent: "#111827",
    atsFriendly: true,
    headerRule: "none",
  },
  {
    id: "collegiate",
    name: "Collegiate",
    description: "Source Serif with underlined headings and a warm, scholarly character.",
    headingFont: "source-serif",
    bodyFont: "source-serif",
    baseSize: 10,
    headerAlign: "center",
    sectionStyle: "underline",
    nameCase: "normal",
    defaultAccent: "#1D4ED8",
    atsFriendly: false,
    headerRule: "thin",
  },
  {
    id: "traditional",
    name: "Traditional",
    description: "The conventional registrar format: uppercase headings and dense, orderly tables.",
    headingFont: "garamond",
    bodyFont: "source-serif",
    baseSize: 10,
    headerAlign: "center",
    sectionStyle: "caps",
    nameCase: "upper",
    defaultAccent: "#111827",
    atsFriendly: false,
    headerRule: "thin",
  },
];

export function getTemplate(id: TemplateId | string | undefined): DocumentTemplate {
  return TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
}

export const FONT_STACKS: Record<DocumentTemplate["bodyFont"], string> = {
  garamond: "'SF EB Garamond', 'EB Garamond', Garamond, 'Times New Roman', serif",
  "source-serif": "'SF Source Serif', 'Source Serif 4', Georgia, serif",
  inter: "'SF Inter', Inter, 'Helvetica Neue', Arial, sans-serif",
};

export const ACCENT_SWATCHES = ["#1E3A8A", "#2563EB", "#0B1220", "#111827", "#0F766E", "#7C2D12", "#4338CA", "#9F1239"];
