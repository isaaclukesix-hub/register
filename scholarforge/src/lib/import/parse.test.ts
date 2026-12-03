import { describe, expect, it } from "vitest";
import { detectLevel, detectTerm, parseCsvRows, parseTranscriptCsv, parseTranscriptText } from "./parse";

describe("parseCsvRows", () => {
  it("handles quotes, escaped quotes and CRLF", () => {
    const rows = parseCsvRows('Course,Grade\r\n"Algebra, Honors",A\r\n"The ""Great"" Books",B+\r\n');
    expect(rows).toEqual([
      ["Course", "Grade"],
      ["Algebra, Honors", "A"],
      ['The "Great" Books', "B+"],
    ]);
  });
  it("accepts tab-separated input", () => {
    expect(parseCsvRows("Course\tGrade\nBiology\tA")[1]).toEqual(["Biology", "A"]);
  });
});

describe("parseTranscriptCsv", () => {
  it("maps common headers and groups by year", () => {
    const r = parseTranscriptCsv(
      "Year,Course,Grade,Credits,Level\n9th,English 9,A,1,\n9th,Biology,B+,1,\n10,AP World History,A-,1,AP\nSenior,Physics,,1,",
    );
    expect(r.courses).toHaveLength(4);
    expect(r.terms.map((t) => t.kind)).toEqual(["grade_9", "grade_10", "grade_12"]);
    expect(r.courses[2].level).toBe("ap");
    expect(r.courses[0].subject).toBe("English");
  });
  it("never fills in missing values, and flags them instead", () => {
    const r = parseTranscriptCsv("Course,Grade,Credits\nPhysics,,\n");
    const c = r.courses[0];
    expect(c.grade).toBe("");
    expect(c.credits).toBeNull();
    expect(c.warnings).toEqual(expect.arrayContaining(["Grade missing", "Credits missing", "Year not detected"]));
  });
  it("reports when no course column is present", () => {
    const r = parseTranscriptCsv("Foo,Bar\n1,2");
    expect(r.courses).toHaveLength(0);
    expect(r.skipped[0]).toMatch(/No course name column/);
  });
});

describe("parseTranscriptText", () => {
  it("extracts courses under year headings", () => {
    const text = [
      "Student Name: Riley Park",
      "Grade 9 (2022-2023)",
      "Course Grade Credits",
      "English 9 A 1.0",
      "Algebra I B+ 1.0",
      "Studio Art A 0.5",
      "Grade 10 2023-2024",
      "AP World History 1.0 A-",
      "Cumulative GPA 3.80",
    ].join("\n");
    const r = parseTranscriptText(text);
    expect(r.studentName).toBe("Riley Park");
    expect(r.courses.map((c) => c.name)).toEqual(["English 9", "Algebra I", "Studio Art", "AP World History"]);
    expect(r.courses[2].credits).toBe(0.5);
    expect(r.courses[3].level).toBe("ap");
    expect(r.terms.map((t) => t.schoolYear)).toEqual(["2022–2023", "2023–2024"]);
  });
  it("does not invent courses from unrelated text", () => {
    const r = parseTranscriptText("This is a letter of recommendation.\nShe is a great student.");
    expect(r.courses).toHaveLength(0);
  });
});

describe("detectors", () => {
  it("detects levels and terms", () => {
    expect(detectLevel("Honors Chemistry")).toBe("honors");
    expect(detectLevel("Calculus", "Dual Enrollment")).toBe("dual_enrollment");
    expect(detectTerm("Junior")?.kind).toBe("grade_11");
    expect(detectTerm("Summer 2024")?.kind).toBe("summer");
    expect(detectTerm("2024-25")?.schoolYear).toBe("2024–2025");
    expect(detectTerm("")).toBeNull();
  });
});
