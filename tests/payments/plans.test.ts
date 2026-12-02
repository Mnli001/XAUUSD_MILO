import { describe, it, expect } from "vitest";
import { extendAccess } from "@/lib/plans";

// The plans themselves and the tier conversion are in tests/tiers.test.ts.

const DAY = 864e5;

describe("extendAccess", () => {
  const now = new Date("2026-11-26T10:00:00Z");
  it("starts from now when there was no access", () => {
    expect(extendAccess(null, now, 30).getTime()).toBe(now.getTime() + 30 * DAY);
  });
  it("starts from now when access already ended", () => {
    expect(extendAccess(new Date(now.getTime() - 5 * DAY), now, 30).getTime()).toBe(now.getTime() + 30 * DAY);
  });
  it("adds to the end date when access is still running, so renewing early loses nothing", () => {
    const end = new Date(now.getTime() + 10 * DAY);
    expect(extendAccess(end, now, 180).getTime()).toBe(end.getTime() + 180 * DAY);
  });
});
