import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";
import { botEntry, botGuard, BOT_DAILY_LOSS_PCT, BOT_DD_PCT, type BotOrder } from "@/lib/demo/bot";
import { runDemoBots, startDemoBot, stopDemoBot } from "@/lib/demo/botDb";
import { openDemoAccount, placeDemoOrder, processDemoTick, demoState, listDemoAccounts } from "@/lib/demo/demo";

const now = new Date("2026-11-26T13:50:00Z");
const nowSec = now.getTime() / 1000;
const px = (bid: number) => ({ bid, ask: Math.round((bid + 0.3) * 100) / 100 });
const order = (o: Partial<BotOrder> = {}): BotOrder => ({ id: 1e10 + 1764164700, rule: "ny-open-breakout", dir: 1, entry: 4000, sl: 3990, tp: 4020, ageSec: 120, exitAt: nowSec + 6 * 3600, size: 1, ...o });

describe("taking a signal, the way the MT5 robot does", () => {
  const ctx = { balance: 10_000, leverage: 100, riskPct: 1, botOpen: [] as { side: "BUY" | "SELL" }[], allOpen: [], taken: false };
  it("sizes the trade at the risk percent over the stop from the fill, with the setup's own stop and target", () => {
    const r = botEntry(order(), px(4000.7), ctx, nowSec); // fills at the ask 4001.00: $11 to the stop
    expect(r).toEqual({ ok: { side: "BUY", lots: 0.09, fill: 4001, sl: 3990, tp: 4020, exitAt: nowSec + 6 * 3600 } });
  });
  it("the size factor from the trend, and half again with a trade already open the same way", () => {
    expect(botEntry(order({ size: 1.25 }), px(4000), ctx, nowSec)).toMatchObject({ ok: { lots: 0.12 } }); // $125 over $10.30
    expect(botEntry(order(), px(4000), { ...ctx, botOpen: [{ side: "BUY" }] }, nowSec)).toMatchObject({ ok: { lots: 0.04 } });
  });
  it("holds back: taken already, too old, past the stop, run too far, past the exit time, three open", () => {
    expect(botEntry(order(), px(4000), { ...ctx, taken: true }, nowSec)).toEqual({ skip: "taken" });
    expect(botEntry(order({ ageSec: 31 * 60 }), px(4000), ctx, nowSec)).toEqual({ skip: "old" });
    expect(botEntry(order(), px(3989), ctx, nowSec)).toEqual({ skip: "pastStop" });
    expect(botEntry(order(), px(4003.5), ctx, nowSec)).toMatchObject({ skip: "ran" }); // 0.38R past the entry
    expect(botEntry(order({ exitAt: nowSec - 1 }), px(4000), ctx, nowSec)).toEqual({ skip: "exitPassed" });
    expect(botEntry(order(), px(4000), { ...ctx, botOpen: [{ side: "SELL" }, { side: "SELL" }, { side: "SELL" }] }, nowSec)).toEqual({ skip: "full" });
  });
  it("a small account: every signal at the minimum lot, unless that lot risks over 5% of the balance (robot v3.95)", () => {
    expect(botEntry(order(), px(4000), { ...ctx, balance: 300 }, nowSec)).toMatchObject({ ok: { lots: 0.01 } }); // $10.30 ≤ $15
    expect(botEntry(order(), px(4000), { ...ctx, balance: 150 }, nowSec)).toEqual({ skip: "small" }); // $10.30 > $7.50
  });
  it("not without the margin for it", () => {
    expect(botEntry(order({ entry: 4000.3, sl: 3999 }), px(4000), { ...ctx, riskPct: 5, leverage: 30, balance: 2000 }, nowSec)).toEqual({ skip: "margin" }); // 0.76 lot needs $10,134
  });
});

describe("its own loss limits, like the robot's", () => {
  it(`stops for the day at ${BOT_DAILY_LOSS_PCT}% lost today, and for good at ${BOT_DD_PCT}% down from the peak`, () => {
    expect(botGuard({ equity: 9600, peak: 10_000, dayStartBalance: 10_000, dayBotLoss: 400 })).toBeNull();
    expect(botGuard({ equity: 9500, peak: 10_000, dayStartBalance: 10_000, dayBotLoss: 500 })).toBe("LOSS_DAY");
    expect(botGuard({ equity: 8500, peak: 10_000, dayStartBalance: 8600, dayBotLoss: 100 })).toBe("LOSS_DD");
  });
});

describe("on a demo account", () => {
  beforeEach(resetDb);
  async function paidAccount(paid = true) {
    const u = await makeUser(`b${Math.random()}@x.mn`);
    if (paid) await db.execute(sql`UPDATE users SET access_until = '2027-06-01' WHERE id = ${u.id}`);
    const a = (await openDemoAccount(u.id, { name: "Bot demo", balance: 10_000, leverage: 100, beginner: false }, now)).account!;
    return { u, a };
  }
  const orders = (list: BotOrder[]) => ({ orders: async () => list });

  it("accounts carry their own numbers", async () => {
    const { u } = await paidAccount();
    await openDemoAccount(u.id, { name: "Two", balance: 1000, leverage: 100, beginner: true }, now);
    const [x, y] = await listDemoAccounts(u.id);
    expect(x.number).toBeGreaterThanOrEqual(100000);
    expect(y.number).not.toBe(x.number);
  });
  it("only a paid member can start it", async () => {
    const { u, a } = await paidAccount(false);
    expect(await startDemoBot(u.id, a.id, 1, px(4000), now)).toEqual({ error: "paid" });
  });
  it("takes each signal once, marks the trade as the bot's with its rule, and closes it at the rule's exit time", async () => {
    const { u, a } = await paidAccount();
    expect(await startDemoBot(u.id, a.id, 1, px(4000), now)).toEqual({ ok: true });
    await runDemoBots(px(4000.7), now, orders([order()]));
    await runDemoBots(px(4000.7), new Date(now.getTime() + 5000), orders([order()]));
    let s = (await demoState(u.id, a.id, px(4000.7), now))!;
    expect(s.positions).toHaveLength(1);
    expect(s.positions[0]).toMatchObject({ source: "BOT", rule: "ny-open-breakout", side: "BUY", lots: 0.09, openPrice: 4001, sl: 3990, tp: 4020 });
    expect(s.account.botStatus).toMatch(/^ENTERED/);
    const after = new Date((nowSec + 6 * 3600 + 1) * 1000);
    await processDemoTick(px(4005), after);
    s = (await demoState(u.id, a.id, px(4005), after))!;
    expect(s.history[0]).toMatchObject({ source: "BOT", closeReason: "TIME", profit: 36 }); // (4005 − 4001) × 9
  });
  it("a stopped bot takes nothing; the member's own trades never count against its three", async () => {
    const { u, a } = await paidAccount();
    for (let i = 0; i < 3; i++) await placeDemoOrder(u.id, a.id, { side: "SELL", type: "MARKET", lots: 0.01 }, px(4000), now);
    await startDemoBot(u.id, a.id, 1, px(4000), now);
    await stopDemoBot(u.id, a.id);
    await runDemoBots(px(4000), now, orders([order()]));
    expect((await demoState(u.id, a.id, px(4000), now))!.positions.filter((p) => p.source === "BOT")).toHaveLength(0);
    await startDemoBot(u.id, a.id, 1, px(4000), now);
    await runDemoBots(px(4000), now, orders([order()]));
    expect((await demoState(u.id, a.id, px(4000), now))!.positions.filter((p) => p.source === "BOT")).toHaveLength(1);
  });
  it("when the plan ends, the bot stops", async () => {
    const { u, a } = await paidAccount();
    await startDemoBot(u.id, a.id, 1, px(4000), now);
    await db.execute(sql`UPDATE users SET access_until = '2026-01-01' WHERE id = ${u.id}`);
    await runDemoBots(px(4000), now, orders([order()]));
    const s = (await demoState(u.id, a.id, px(4000), now))!;
    expect(s.account).toMatchObject({ botOn: false, botGuard: "NO_ACCESS" });
    expect(s.positions).toHaveLength(0);
  });
  it("a day's loss past the limit closes the bot's trades and holds it until the next day", async () => {
    const { u, a } = await paidAccount();
    await startDemoBot(u.id, a.id, 5, px(4000), now);
    await runDemoBots(px(4000.7), now, orders([order()])); // 0.45 lot, $495 to the stop at 3990
    await runDemoBots(px(3985), new Date(now.getTime() + 60_000), orders([])); // a gap past the stop: −$720
    let s = (await demoState(u.id, a.id, null, now))!;
    expect(s.account.botGuard).toBe("LOSS_DAY");
    expect(s.positions).toHaveLength(0);
    expect(s.history[0]).toMatchObject({ closeReason: "BOT_LIMIT" });
    const tomorrow = new Date("2026-11-27T01:00:00Z");
    await runDemoBots(px(3985), tomorrow, orders([]));
    s = (await demoState(u.id, a.id, null, tomorrow))!;
    expect(s.account.botGuard).toBeNull();
    expect(s.account.botOn).toBe(true);
  });
});
