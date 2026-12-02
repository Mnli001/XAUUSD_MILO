import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";
import { DEFAULT_RULES, TEMPLATES, applyRisk, dayStartAt, getRiskRule, propFields, riskReading, saveRiskRule, type RiskInput, type RiskRule } from "@/lib/risk";
import { PROP_OFF_SERVER } from "@/lib/bot/live";
import type { PushMessage } from "@/lib/push";

const input = (o: Partial<RiskInput> = {}): RiskInput => ({ ...DEFAULT_RULES, accountSize: 10_000, profitTarget: null, template: null, resetZone: "UTC", ...o });
const at = new Date("2026-11-27T05:00:00Z");
const DAY = String(Date.UTC(2026, 10, 27) / 1000);
const rule = (o: Partial<RiskRule> = {}): RiskRule => ({ ...input({ profitTarget: 10 }), dayKey: DAY, dayStartEquity: 10_000, dayStartBalance: 10_000, warned: "", breach: null, ...o });
const acct = (equity: number, balance = equity) => ({ balance, equity });

describe("templates", () => {
  it("load the firms' values, each dated, sourced and marked verified or not", () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(["ftmo", "the5ers", "fundednext", "fundingpips"]);
    expect(TEMPLATES.find((t) => t.id === "ftmo")).toMatchObject({ dailyLoss: 5, dailyUnit: "PCT", dailyPctOf: "INITIAL", dailyBase: "BALANCE", maxLoss: 10, profitTarget: 10, resetZone: "CET", resetHour: 0, countOpen: true, verified: true });
    expect(TEMPLATES.find((t) => t.id === "the5ers")).toMatchObject({ dailyPctOf: "DAY", dailyBase: "HIGHER", verified: true });
    expect(TEMPLATES.find((t) => t.id === "fundingpips")!.verified).toBe(false);
    for (const t of TEMPLATES) { expect(t.checkedOn).toMatch(/^\d{4}-\d\d-\d\d$/); expect(t.source).toMatch(/^https:\/\//); expect(t.blockAt).toBe(85); expect(t.closeAt).toBe(95); }
  });
});

describe("the math", () => {
  it("% of the initial balance, measured on equity from the day's start balance", () => {
    const r = riskReading(rule({ dayStartBalance: 10_200 }), acct(9_900, 10_000), at);
    expect(r.daily).toEqual({ used: 300, limit: 500, pct: 60 });
    expect(r.max).toEqual({ used: 100, limit: 1000, pct: 10 });
    expect(r.target).toEqual({ made: 0, goal: 1000, pct: 0, left: 1000 });
    expect(r.events).toEqual([]);
  });
  it("$ limits are taken as they are", () => {
    const r = riskReading(rule({ dailyLoss: 400, dailyUnit: "USD", maxLoss: 800, maxUnit: "USD", profitTarget: 500, targetUnit: "USD" }), acct(9_800, 10_100), at);
    expect(r.daily).toEqual({ used: 200, limit: 400, pct: 50 });
    expect(r.max).toEqual({ used: 200, limit: 800, pct: 25 });
    expect(r.target).toMatchObject({ made: 100, goal: 500, left: 400 });
  });
  it("% of the day's start, from the higher of its balance or equity (The5ers)", () => {
    const r = riskReading(rule({ dailyPctOf: "DAY", dailyBase: "HIGHER", dayStartBalance: 11_000, dayStartEquity: 11_200 }), acct(10_640, 11_000), at);
    expect(r.daily).toEqual({ used: 560, limit: 560, pct: 100 });
  });
  it("balance vs equity: without open trades only closed ones count", () => {
    expect(riskReading(rule(), acct(9_600, 10_000), at).daily.used).toBe(400);
    expect(riskReading(rule({ countOpen: false }), acct(9_600, 10_000), at).daily.used).toBe(0);
    expect(riskReading(rule({ dailyBase: "EQUITY", dayStartEquity: 9_800 }), acct(9_600, 10_000), at).daily.used).toBe(200);
  });
  it("70% warns, the buffer blocks, the close level stops", () => {
    expect(riskReading(rule(), acct(9_640), at).events).toEqual(["daily_70"]);
    expect(riskReading(rule(), acct(9_570), at).events).toEqual(["daily_block"]);
    expect(riskReading(rule(), acct(9_525), at).events).toEqual(["daily_stop"]);
    expect(riskReading(rule({ dayStartBalance: 9_400 }), acct(9_040), at).events).toEqual(["max_stop", "daily_70"]);
    expect(riskReading(rule(), acct(11_000), at).events).toEqual(["target"]);
    expect(riskReading(rule(), { ...acct(9_900), guard: "PROP_DAY" }, at).events).toEqual(["daily_stop"]);
  });
  it("a new day starts from the first report's balance and equity, or the robot's own day start", () => {
    const r = riskReading(rule({ dayKey: "1", dayStartBalance: 12_000, dayStartEquity: 12_000 }), acct(9_700, 9_800), at);
    expect(r.dayKey).toBe(DAY);
    expect([r.dayStartBalance, r.dayStartEquity]).toEqual([9_800, 9_700]);
    const robot = riskReading(rule(), { ...acct(9_700, 9_800), day: 123, dayBalance: 9_900, dayEquity: 9_950 }, at);
    expect([robot.dayKey, robot.dayStartBalance, robot.dayStartEquity]).toEqual(["123", 9_900, 9_950]);
  });
});

describe("the daily reset", () => {
  it("is at the configured hour of the chosen clock", () => {
    expect(dayStartAt("UTC", 0, at)).toBe(Date.UTC(2026, 10, 27) / 1000);
    expect(dayStartAt("UTC", 22, at)).toBe(Date.UTC(2026, 10, 26, 22) / 1000); // 05:00 is after yesterday's 22:00
    expect(dayStartAt("UTC", 22, new Date("2026-11-27T22:30:00Z"))).toBe(Date.UTC(2026, 10, 27, 22) / 1000);
    expect(dayStartAt("CET", 0, at)).toBe(Date.UTC(2026, 10, 26, 23) / 1000); // CET midnight in winter = 23:00 UTC
    expect(dayStartAt("CET", 0, new Date("2026-07-01T05:00:00Z"))).toBe(Date.UTC(2026, 5, 30, 22) / 1000); // CEST
  });
  it("goes to the robot with the limits worked out in dollars", () => {
    expect(propFields(input({ dailyLoss: 5, maxLoss: 10 }), at)).toEqual({ pOn: true, pDaily: 500, pDailyPct: 0, pBase: 0, pSize: 10_000, pMax: 1000, pOpen: true, pBlock: 85, pClose: 95, pHour: 0, pOff: 0, pCloseAll: true });
    expect(propFields(input({ dailyPctOf: "DAY", dailyBase: "HIGHER", resetZone: "CET", resetHour: 1 }), at)).toMatchObject({ pDaily: 0, pDailyPct: 5, pBase: 2, pHour: 1, pOff: 60 });
    expect(propFields(input({ resetZone: "SERVER" }), at).pOff).toBe(PROP_OFF_SERVER);
    expect(propFields(null, at).pOn).toBe(false);
  });
});

describe("on each robot report", () => {
  let sent: string[];
  let pushed: PushMessage[];
  const deps = { send: async (_c: string, html: string) => { sent.push(html); return true; }, push: async (_u: string, m: PushMessage) => { pushed.push(m); return 1; } };
  beforeEach(async () => { await resetDb(); sent = []; pushed = []; });
  const later = (min: number) => new Date(at.getTime() + min * 6e4);

  it("tells the member once each at 70% and at the buffer, then stops the bot and closes its trades", async () => {
    const u = await makeUser("a@x.mn");
    await db.execute(sql`UPDATE users SET telegram_chat_id = '111' WHERE id = ${u.id}`);
    expect(await saveRiskRule(u.id, "5001", input())).toEqual({});
    expect(await applyRisk(u.id, "5001", acct(10_000), at, deps)).toMatchObject({ stop: false, closeAll: false, fields: { pOn: true, pDaily: 500 } });
    await applyRisk(u.id, "5001", acct(9_640), later(1), deps);
    await applyRisk(u.id, "5001", acct(9_630), later(2), deps);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("70%");
    await applyRisk(u.id, "5001", acct(9_570), later(3), deps);
    await applyRisk(u.id, "5001", acct(9_650), later(4), deps); // back under the buffer: no second 70% notice
    await applyRisk(u.id, "5001", acct(9_560), later(5), deps);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toContain("85%");
    expect(await applyRisk(u.id, "5001", acct(9_520), later(6), deps)).toMatchObject({ stop: true, closeAll: true, reason: "RISK_DAILY" });
    expect(sent).toHaveLength(3);
    expect(pushed.at(-1)!.title).toMatch(/зогслоо/);
    // after the stop the bot stays stopped for the rest of the day, without more messages
    expect(await applyRisk(u.id, "5001", acct(9_600), later(7), deps)).toMatchObject({ stop: true, closeAll: false, reason: "RISK_DAILY" });
    expect(sent).toHaveLength(3);
    // the next day it is free again, and the notices can come again
    expect(await applyRisk(u.id, "5001", acct(9_600), later(24 * 60), deps)).toMatchObject({ stop: false, closeAll: false });
    await applyRisk(u.id, "5001", acct(9_250), later(24 * 60 + 1), deps); // 70% of today's limit, 75% of the overall one
    expect(sent).toHaveLength(5);
  });

  it("the robot's own stop is told once and stops the bot on the web", async () => {
    const u = await makeUser("a@x.mn");
    await db.execute(sql`UPDATE users SET telegram_chat_id = '111' WHERE id = ${u.id}`);
    await saveRiskRule(u.id, "5001", input());
    const day = Number(DAY);
    expect(await applyRisk(u.id, "5001", { ...acct(9_800), day, dayBalance: 10_000, dayEquity: 10_000, guard: "PROP_DAY" }, at, deps)).toMatchObject({ stop: true, reason: "RISK_DAILY" });
    await applyRisk(u.id, "5001", { ...acct(9_800), day, dayBalance: 10_000, dayEquity: 10_000, guard: "PROP_DAY" }, later(1), deps);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("робот зогслоо");
  });

  it("the overall limit holds until the member changes the rules", async () => {
    const u = await makeUser("a@x.mn");
    await saveRiskRule(u.id, "5001", input({ closeOnBreach: false }));
    await applyRisk(u.id, "5001", acct(9_200), at, deps);
    expect(await applyRisk(u.id, "5001", acct(9_040), later(24 * 60), deps)).toMatchObject({ stop: true, closeAll: false, reason: "RISK_MAX" });
    expect(await applyRisk(u.id, "5001", acct(9_500), later(48 * 60), deps)).toMatchObject({ stop: true, reason: "RISK_MAX" });
    await saveRiskRule(u.id, "5001", input({ accountSize: 9_000, closeOnBreach: false }));
    expect((await getRiskRule(u.id, "5001"))!.breach).toBeNull();
    expect(await applyRisk(u.id, "5001", acct(9_500), later(48 * 60), deps)).toMatchObject({ stop: false, closeAll: false });
  });

  it("does nothing without rules, and refuses nonsense settings", async () => {
    const u = await makeUser("a@x.mn");
    expect(await applyRisk(u.id, "5001", acct(1), at, deps)).toMatchObject({ stop: false, closeAll: false, fields: { pOn: false } });
    const err = async (o: Partial<RiskInput>) => (await saveRiskRule(u.id, "5001", input(o))).error;
    expect(await err({ accountSize: 0 })).toBe("accountSize");
    expect(await err({ dailyLoss: 60 })).toBe("dailyLoss");
    expect(await err({ dailyLoss: 20_000, dailyUnit: "USD" })).toBe("dailyLoss");
    expect(await err({ maxLoss: 3 })).toBe("maxLoss");
    expect(await err({ maxLoss: 400, maxUnit: "USD" })).toBe("maxLoss"); // below the $500 daily limit
    expect(await err({ blockAt: 90, closeAt: 80 })).toBe("buffer");
    expect(await err({ resetHour: 24 })).toBe("reset");
    expect(await err({ resetZone: "MARS" as never })).toBe("reset");
    expect(await err({ dailyBase: "X" as never })).toBe("dailyLoss");
    expect(await err({ template: "nope" })).toBeUndefined(); // an unknown template is just not kept
    expect((await getRiskRule(u.id, "5001"))!.template).toBeNull();
  });
});
