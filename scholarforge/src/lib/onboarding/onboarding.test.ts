import { describe, expect, it } from "vitest";
import { emptyProfile, type StudentProfile } from "@/lib/scholarships/schema";
import { hasEnoughForResults, nextQuestion, previousQuestion, questionsFor, stageProgress, type Question } from "./engine";
import { extractActivities, extractionSchema, mergeActivities } from "./extract";

const ids = (p: StudentProfile) => questionsFor(p).map((q) => q.id);
const apply = (q: Question, p: StudentProfile, v: string | string[]) => (q.kind === "single" ? q.apply(p, v as string) : q.kind === "multi" ? q.apply(p, v as string[]) : p);

describe("adaptive questionnaire", () => {
  it("asks homeschool questions only to homeschoolers", () => {
    const p = emptyProfile();
    expect(ids(p)).not.toContain("homeschool_structure");
    const school = questionsFor(p).find((q) => q.id === "school")!;
    const hs = apply(school, p, "homeschool");
    expect(ids(hs)).toContain("homeschool_structure");
    expect(ids(apply(school, hs, "public"))).not.toContain("homeschool_structure");
  });
  it("generates a follow-up per selected activity with category-specific wording", () => {
    const cats = questionsFor(emptyProfile()).find((q) => q.id === "activity_categories")!;
    const p = apply(cats, emptyProfile(), ["debate", "entrepreneurship"]);
    const follow = questionsFor(p).filter((q) => q.kind === "activity");
    expect(follow.map((q) => q.prompt)).toEqual(["Tell us about speech and debate.", "Tell us about what you've built."]);
  });
  it("asks about each college, and skips colleges for trade-school plans", () => {
    const p = { ...emptyProfile(), colleges: [{ name: "State University" }] };
    expect(ids(p)).toContain("college:State University");
    expect(ids({ ...p, collegePlan: "trade" as const })).not.toContain("colleges");
  });
  it("walks forward and back through history", () => {
    let s = { profile: emptyProfile(), history: [] as string[] };
    expect(nextQuestion(s)!.id).toBe("graduation");
    s = { ...s, history: ["graduation"] };
    expect(nextQuestion(s)!.id).toBe("school");
    const back = previousQuestion(s);
    expect(back.question!.id).toBe("graduation");
    expect(back.history).toEqual([]);
  });
  it("reports stages without fake percentages and knows when results are useful", () => {
    const s = { profile: emptyProfile(), history: ["graduation", "school", "gpa", "tests"] };
    expect(stageProgress(s, nextQuestion(s))).toEqual({ stage: "college", completedStages: ["academic"] });
    expect(hasEnoughForResults(emptyProfile())).toBe(false);
    expect(hasEnoughForResults({ ...emptyProfile(), graduationYear: 2027, majors: ["Economics"] })).toBe(true);
  });
});

describe("natural language extraction", () => {
  const text = "I've competed in speech and debate for five years, started an investment club, volunteered with children, and played tennis.";
  it("extracts stated activities only", () => {
    const r = extractActivities(text);
    expect(extractionSchema.safeParse(r).success).toBe(true);
    expect(r.activities.map((a) => [a.category, a.name])).toEqual([
      ["debate", "Speech and debate"],
      ["entrepreneurship", "Investment club"],
      ["community_service", "Volunteering with children"],
      ["athletics", "Tennis"],
    ]);
    expect(r.activities[0].years).toBe(5);
    expect(r.activities[1].founded).toBe(true);
  });
  it("ignores text with no recognizable activity", () => {
    expect(extractActivities("I like dogs and pizza").activities).toEqual([]);
  });
  it("merges without duplicates and replaces category placeholders", () => {
    let n = 0;
    const merged = mergeActivities([{ id: "act-athletics", category: "athletics", name: "Sports" }], extractActivities(text).activities, () => `id${++n}`);
    expect(merged.map((a) => a.name)).toEqual(["Speech and debate", "Investment club", "Volunteering with children", "Tennis"]);
    expect(mergeActivities(merged, extractActivities("played tennis").activities, () => "x")).toHaveLength(4);
  });
});
