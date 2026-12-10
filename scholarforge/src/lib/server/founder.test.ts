import { afterEach, describe, expect, it, vi } from "vitest";
import { checkFounderCode, founderToken } from "./founder";

afterEach(() => vi.unstubAllEnvs());

describe("founder access", () => {
  it("is off without a strong code", () => {
    vi.stubEnv("FOUNDER_ACCESS_CODE", "");
    expect(founderToken()).toBeNull();
    expect(checkFounderCode("")).toBe(false);
    vi.stubEnv("FOUNDER_ACCESS_CODE", "short");
    expect(founderToken()).toBeNull();
    expect(checkFounderCode("short")).toBe(false);
  });
  it("accepts only the exact code and never puts the code in the token", () => {
    vi.stubEnv("FOUNDER_ACCESS_CODE", "a-long-enough-test-code");
    expect(checkFounderCode("a-long-enough-test-code")).toBe(true);
    expect(checkFounderCode("a-long-enough-test-cod")).toBe(false);
    expect(checkFounderCode("A-LONG-ENOUGH-TEST-CODE")).toBe(false);
    const t = founderToken()!;
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(t).not.toContain("long-enough");
  });
  it("changing the code invalidates old tokens", () => {
    vi.stubEnv("FOUNDER_ACCESS_CODE", "first-test-code-xyz");
    const a = founderToken();
    vi.stubEnv("FOUNDER_ACCESS_CODE", "second-test-code-xyz");
    expect(founderToken()).not.toBe(a);
  });
});
