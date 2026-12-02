import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";
import { DEFAULT_RULES, applyRisk, deleteRiskRule, forgetRiskRules, getRiskRule, riskTiming, saveRiskRule } from "@/lib/risk";

const at = new Date("2026-11-27T05:00:00Z");
const LOGIN = "5001";
const limits = { ...DEFAULT_RULES, accountSize: 10_000, profitTarget: null, template: null, resetZone: "UTC" as const };
const DAY = String(Date.UTC(2026, 10, 27) / 1000);
const eq = (equity: number) => ({ balance: equity, equity });
const saved = { ...riskTiming };
let userId: string;
const sends = () => { const send = vi.fn(async () => true); const push = vi.fn(async () => 1); return { send, push }; };

beforeEach(async () => {
  await resetDb();
  forgetRiskRules();
  riskTiming.ruleTtlMs = 30_000;
  userId = (await makeUser("risk@x.mn")).id;
  await db.execute(sql`UPDATE users SET telegram_chat_id = '42' WHERE id = ${userId}`);
  await saveRiskRule(userId, LOGIN, limits);
});
afterEach(() => { Object.assign(riskTiming, saved); forgetRiskRules(); });

describe("the risk check on every report", () => {
  it("reads the rule once while it is fresh and writes nothing while nothing changes", async () => {
    const d = sends();
    await applyRisk(userId, LOGIN, eq(10_000), at, d); // the day's first report: day start written
    const before = (await getRiskRule(userId, LOGIN))!;
    expect(before.dayKey).toBe(DAY);
    const pool = db.$client as unknown as { query: (...a: unknown[]) => unknown };
    const spy = vi.spyOn(pool, "query");
    for (let i = 0; i < 5; i++) expect(await applyRisk(userId, LOGIN, eq(9_900 + i), at, d)).toMatchObject({ stop: false, closeAll: false });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(d.send).not.toHaveBeenCalled();
  });

  it("a breach is written, announced once and stops the bot; saving new rules is seen at once", async () => {
    const d = sends();
    await applyRisk(userId, LOGIN, eq(10_000), at, d);
    expect(await applyRisk(userId, LOGIN, eq(9_520), at, d)).toMatchObject({ stop: true, closeAll: true, reason: "RISK_DAILY" });
    expect(await applyRisk(userId, LOGIN, eq(9_510), at, d)).toMatchObject({ stop: true, closeAll: false, reason: "RISK_DAILY" });
    expect(d.send).toHaveBeenCalledTimes(1);
    expect((await getRiskRule(userId, LOGIN))!.breach).toBe(`RISK_DAILY:${DAY}`);
    await saveRiskRule(userId, LOGIN, { ...limits, dailyLoss: 8 }); // clears the breach
    expect((await applyRisk(userId, LOGIN, eq(9_510), at, d)).stop).toBe(false);
    await deleteRiskRule(userId, LOGIN);
    expect(await applyRisk(userId, LOGIN, eq(1), at, d)).toMatchObject({ stop: false, closeAll: false });
  });

  it("when another server already sent a notice, this one does not send it again", async () => {
    const d = sends();
    await applyRisk(userId, LOGIN, eq(10_000), at, d); // this instance now holds the rule in memory
    // another instance saw the same 70% notice first and recorded it
    await db.execute(sql`UPDATE risk_rules SET warned = ${`daily_70:${DAY}`} WHERE user_id = ${userId} AND login = ${LOGIN}`);
    expect(await applyRisk(userId, LOGIN, eq(9_640), at, d)).toMatchObject({ stop: false, closeAll: false });
    expect(d.send).not.toHaveBeenCalled();
    expect(d.push).not.toHaveBeenCalled();
    expect((await getRiskRule(userId, LOGIN))!.warned).toBe(`daily_70:${DAY}`);
  });
});
