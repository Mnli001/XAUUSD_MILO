import { describe, it, expect } from "vitest";
import { FEATURE_TIER, TIERS, atLeast, can, isTier, tierOf } from "@/lib/tiers";
import { PLANS, applyPlan, isPlanId, planName, tierForPlan } from "@/lib/plans";

const DAY = 864e5;
const now = new Date("2026-12-01T00:00:00Z");
const later = (d: number) => new Date(now.getTime() + d * DAY);
const user = (tier: string | null, until: Date | null, role: "USER" | "ADMIN" = "USER") => ({ role, accessUntil: until, tier });

describe("tiers", () => {
  it("rank Signal < Robot < Pro, each opening everything below it", () => {
    expect(TIERS).toEqual(["SIGNAL", "ROBOT", "PRO"]);
    expect(atLeast("PRO", "SIGNAL")).toBe(true);
    expect(atLeast("ROBOT", "ROBOT")).toBe(true);
    expect(atLeast("SIGNAL", "ROBOT")).toBe(false);
    expect(atLeast("ROBOT", "PRO")).toBe(false);
  });

  it("know their ids and nothing else", () => {
    expect(TIERS.every(isTier)).toBe(true);
    for (const v of ["signal", "PLUS", "MAX", "", null, 2]) expect(isTier(v)).toBe(false);
  });

  it("put each paid feature in the tier agreed on", () => {
    expect(FEATURE_TIER).toMatchObject({
      signals: "SIGNAL", alerts: "SIGNAL", paidLessons: "SIGNAL", demoBot: "SIGNAL",
      robot: "ROBOT", robotJournal: "ROBOT", robotHealth: "ROBOT",
      propFirm: "PRO", conditionAlerts: "PRO",
    });
  });
});

describe("tierOf", () => {
  it("is the user's tier while access runs, and nothing once it ends", () => {
    expect(tierOf(user("ROBOT", later(3)), now)).toBe("ROBOT");
    expect(tierOf(user("ROBOT", later(-1)), now)).toBeNull();
    expect(tierOf(user("ROBOT", null), now)).toBeNull();
    expect(tierOf(user(null, null), now)).toBeNull();
  });
  it("counts access from before the tiers (no tier written) as Pro, as it opened everything", () => {
    expect(tierOf(user(null, later(3)), now)).toBe("PRO");
  });
  it("gives admins Pro with no end", () => {
    expect(tierOf(user(null, null, "ADMIN"), now)).toBe("PRO");
  });
});

describe("can", () => {
  it("opens a feature from its tier upward", () => {
    expect(can(user("SIGNAL", later(5)), "signals", now)).toBe(true);
    expect(can(user("SIGNAL", later(5)), "robot", now)).toBe(false);
    expect(can(user("ROBOT", later(5)), "robot", now)).toBe(true);
    expect(can(user("ROBOT", later(5)), "propFirm", now)).toBe(false);
    expect(can(user("PRO", later(5)), "propFirm", now)).toBe(true);
  });
  it("opens nothing without access, and everything for admins", () => {
    expect(can(user("PRO", later(-1)), "signals", now)).toBe(false);
    expect(can(user(null, null, "ADMIN"), "conditionAlerts", now)).toBe(true);
  });
});

describe("plans", () => {
  it("are three monthly tiers: Signal 30,000₮, Robot 50,000₮, Pro 90,000₮, 30 days each", () => {
    expect(PLANS.SIGNAL).toMatchObject({ name: "Signal", days: 30, amount: 30000 });
    expect(PLANS.ROBOT).toMatchObject({ name: "Robot", days: 30, amount: 50000 });
    expect(PLANS.PRO).toMatchObject({ name: "Pro", days: 30, amount: 90000 });
    expect(["SIGNAL", "ROBOT", "PRO"].every(isPlanId)).toBe(true);
    expect(isPlanId("PLUS")).toBe(false);
  });
  it("still name the old plans on old payments, and give their buyers Pro", () => {
    expect(planName("PLUS")).toBe("Plus");
    expect(planName("MAX")).toBe("Max");
    expect(planName("ROBOT")).toBe("Robot");
    expect(planName("WEIRD")).toBe("WEIRD");
    expect(tierForPlan("PLUS")).toBe("PRO");
    expect(tierForPlan("MAX")).toBe("PRO");
    expect(tierForPlan("SIGNAL")).toBe("SIGNAL");
  });
});

describe("applyPlan", () => {
  it("starts from now when there was no access, or it ended", () => {
    expect(applyPlan({ tier: null, until: null }, now, "ROBOT", 30)).toEqual({ tier: "ROBOT", until: later(30) });
    expect(applyPlan({ tier: "PRO", until: later(-4) }, now, "SIGNAL", 30)).toEqual({ tier: "SIGNAL", until: later(30) });
  });
  it("adds to the end when the same tier is renewed early, so no day is lost", () => {
    expect(applyPlan({ tier: "SIGNAL", until: later(10) }, now, "SIGNAL", 30)).toEqual({ tier: "SIGNAL", until: later(40) });
  });
  it("treats access from before the tiers as Pro when renewing", () => {
    expect(applyPlan({ tier: null, until: later(10) }, now, "PRO", 30)).toEqual({ tier: "PRO", until: later(40) });
  });
  it("turns the days left into the new tier's days by price on an upgrade", () => {
    // 18 Signal days are worth 18 × 30,000 / 90,000 = 6 Pro days
    expect(applyPlan({ tier: "SIGNAL", until: later(18) }, now, "PRO", 30)).toEqual({ tier: "PRO", until: later(36) });
  });
  it("and on a downgrade, so the money already paid is kept", () => {
    // 10 Robot days are worth 10 × 50,000 / 30,000 ≈ 16.67 Signal days
    const r = applyPlan({ tier: "ROBOT", until: later(10) }, now, "SIGNAL", 30);
    expect(r.tier).toBe("SIGNAL");
    expect(r.until.getTime()).toBe(now.getTime() + Math.round(10 * DAY * 50000 / 30000) + 30 * DAY);
  });
});
