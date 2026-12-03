import { describe, expect, it } from "vitest";
import { itemsToText, type PdfTextItem } from "./pdf-layout";
import { parseTranscriptText } from "./parse";

const t = (str: string, x: number, y: number, width = str.length * 4, height = 8): PdfTextItem => ({ str, x, y, width, height });

describe("itemsToText", () => {
  it("reads side-by-side terms column by column, keeping offset level badges on their row", () => {
    const items: PdfTextItem[] = [
      t("Academic Transcript of a student at a school", 40, 760, 400),
      t("NINTH GRADE", 40, 700), t("2023–2024", 220, 700), t("TENTH GRADE", 320, 700), t("2024–2025", 520, 700),
      t("English 9", 40, 680), t("A", 240, 680), t("1.0", 280, 680), t("English 10", 320, 680), t("H", 460, 681.4, 4, 5), t("A", 500, 680), t("1.0", 550, 680),
      // a right-only row inside the block (e.g. a wrapped note) must not break the columns
      t("Honors section", 320, 670),
      t("Algebra I", 40, 660), t("B+", 240, 660), t("1.0", 280, 660), t("Geometry", 320, 660), t("B", 500, 660), t("1.0", 550, 660),
      // the left column runs longer than the right one
      t("Biology", 40, 640), t("A", 240, 640), t("1.0", 280, 640),
      t("IP = In progress. Credits shown for in-progress courses are attempted.", 40, 600, 420),
    ];
    const text = itemsToText([items]);
    const lines = text.split("\n");
    expect(lines.indexOf("English 9 A 1.0")).toBeGreaterThan(lines.findIndex((l) => l.startsWith("NINTH GRADE")));
    expect(lines.indexOf("English 9 A 1.0")).toBeLessThan(lines.findIndex((l) => l.startsWith("TENTH GRADE")));
    expect(lines).toContain("English 10 H A 1.0");
    const parsed = parseTranscriptText(text);
    const e9 = parsed.courses.find((c) => c.name === "English 9");
    const e10 = parsed.courses.find((c) => c.name === "English 10");
    expect(e9?.termKey.startsWith("grade_9")).toBe(true);
    expect(e10?.termKey.startsWith("grade_10")).toBe(true);
    expect(e10?.level).toBe("honors");
    expect(parsed.courses.find((c) => c.name === "Biology")?.termKey.startsWith("grade_9")).toBe(true);
  });

  it("keeps single-column pages in order", () => {
    const text = itemsToText([[t("Grade 9", 40, 700), t("Biology", 40, 680), t("A", 300, 680), t("1", 340, 680)]]);
    expect(text).toBe("Grade 9\nBiology A 1");
  });
});
