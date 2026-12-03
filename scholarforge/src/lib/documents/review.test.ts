import { describe, expect, it } from "vitest";
import { reviewResume, reviewTranscript } from "./review";
import { newResume, newTranscript, newCourse } from "@/lib/data/factories";
import { sampleResume, sampleTranscript } from "@/lib/data/sample";

describe("reviewTranscript", () => {
  it("flags missing essentials on a blank transcript", () => {
    const msgs = reviewTranscript(newTranscript()).map((i) => i.message).join(" ");
    expect(msgs).toMatch(/Student name is missing/);
    expect(msgs).toMatch(/No courses/);
  });
  it("flags unrecognized grades and over-earned credits", () => {
    const t = newTranscript({ studentName: "A", schoolName: "B", graduationYear: "2027" });
    t.courses = [newCourse(t.terms[0].id, { name: "X", grade: "Q" }), newCourse(t.terms[0].id, { name: "Y", grade: "A", creditsAttempted: 0.5, creditsEarned: 1 })];
    const msgs = reviewTranscript(t).map((i) => i.message).join(" ");
    expect(msgs).toMatch(/not on the active scale/);
    expect(msgs).toMatch(/more credits earned than attempted/);
  });
  it("has no errors for the sample transcript", () => {
    expect(reviewTranscript(sampleTranscript()).filter((i) => i.level === "error")).toEqual([]);
  });
});

describe("reviewResume", () => {
  it("suggests expected sections and flags weak verbs", () => {
    const r = newResume({ purpose: "job", fullName: "A" });
    r.sections[1].entries = [{ id: "e", title: "Cashier", bullets: ["Helped customers at the register"] }];
    const msgs = reviewResume(r).map((i) => i.message).join(" ");
    expect(msgs).toMatch(/email/);
    expect(msgs).toMatch(/weak verb/);
  });
  it("reports multiple pages when one-page fitting is off", () => {
    const r = sampleResume();
    r.appearance.onePage = false;
    expect(reviewResume(r, 2).some((i) => /2 pages/.test(i.message))).toBe(true);
  });
});
