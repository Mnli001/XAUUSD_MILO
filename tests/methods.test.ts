import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { EXP_RULES, expRuleOf, expSetup, expTrades } from "@/lib/setup/expRules";
import { activeMethods, parseMethods, rankMethods, reviewMethods, saveMethods, setMethodStatus, shouldRetire, wantsMethod, type LiveStats } from "@/lib/methods";
import { emitSignals, listSignals } from "@/lib/signals";
import { ordersFor } from "@/lib/bot/liveDb";
import type { Setup, SetupsView, ExpSetup } from "@/lib/setup/build";
import { telegramTiming } from "@/lib/telegram";
import type { Candle } from "@/lib/analysis/indicators";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

const ORB = expRuleOf("exp-ny-orb")!;
const DAY = Date.UTC(2026, 11, 1); // a Tuesday
const bar = (h: number, o: number, hi: number, lo: number, c: number): Candle => ({ time: new Date(DAY + h * 36e5), open: o, high: hi, low: lo, close: c });
// 13:30–14:00 UTC range 4000–4010, then a 14:00 close above it, then a bar reaching 1.5R
const orbBars = [bar(13.5, 4005, 4010, 4000, 4006), bar(13.75, 4006, 4009, 4001, 4005), bar(14, 4005, 4013, 4004, 4012)];
const win = bar(14.25, 4012, 4031, 4010, 4029);
const up = { daily: 0, h4: 50, atrD: 30 }, down = { ...up, h4: -50 }, flat = { ...up, h4: 0 };

/** A seeded random walk, three weeks of 15-minute bars: enough for every rule to find its pattern. */
function walk(): Candle[] {
  let seed = 7, p = 4000;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return Array.from({ length: 96 * 20 }, (_, i) => {
    const o = p; p += (rnd() - 0.5) * 6;
    return { time: new Date(Date.UTC(2026, 9, 5) + i * 9e5), open: o, high: Math.max(o, p) + rnd() * 2, low: Math.min(o, p) - rnd() * 2, close: p };
  });
}

describe("experimental rules", () => {
  test("NY ORB: the first close beyond the 13:30–14:00 range with the 4-hour trend; stop the far edge, 1.5R", () => {
    const [t] = expTrades(ORB, [...orbBars, win], up, []);
    expect(t).toMatchObject({ side: 1, entry: 4012, stop: 4000, target: 4030, rr: 1.5, end: { kind: "WIN", r: 1.5 } });
    expect(expTrades(ORB, [...orbBars, win], down, [])).toEqual([]); // against the trend: nothing
    expect(expTrades(ORB, orbBars.slice(1), up, [])).toEqual([]); // no full range: nothing
    expect(expTrades(ORB, [...orbBars, win], up, [new Date(DAY + 14.5 * 36e5)])).toEqual([]); // a release due: nothing
  });
  test("a fresh ORB signal reads ACTIVE at size ×0.5", () => {
    const s = expSetup(ORB, orbBars, up, [], new Date(DAY + 14.25 * 36e5 + 6e4));
    expect(s).toMatchObject({ status: "ACTIVE", side: "BUY", entry: 4012, stop: 4000, target: 4030, size: 0.5 });
  });
  test.each(EXP_RULES.map((r) => [r.id, r] as const))("%s fires on the walk in the trend's direction only, and not without a trend", (_id, rule) => {
    const m15 = walk();
    for (const [s, side] of [[up, 1], [down, -1]] as const) {
      const ts = expTrades(rule, m15, s, []);
      expect(ts.length).toBeGreaterThan(0);
      expect(ts.every((x) => x.side === side && x.at.getUTCHours() >= Math.floor(rule.from) && x.at.getUTCHours() <= rule.to)).toBe(true);
    }
    expect(expTrades(rule, m15, flat, [])).toEqual([]);
  });
});

describe("member choice", () => {
  const none = new Set<string>(), orbOff = new Set(["exp-ny-orb"]);
  test("a member who never chose has the core only; nothing ever leaves them with no method", () => {
    expect(activeMethods(["core"], none)).toEqual(["core"]);
    expect(activeMethods(null, none)).toEqual(["core"]);
    expect(activeMethods(["exp-ny-orb"], orbOff)).toEqual(["core"]);
    expect(wantsMethod({ methods: ["core"] }, "asian-breakout", none)).toBe(true);
    expect(wantsMethod({ methods: ["core"] }, "exp-ny-orb", none)).toBe(false);
    expect(wantsMethod({ methods: ["exp-ny-orb"] }, "asian-breakout", none)).toBe(false);
    expect(wantsMethod({ methods: ["core"] }, "old-rule", none)).toBe(true); // not a method: not filtered
  });
  test("saving accepts known, non-retired ids, at least one, in catalog order", () => {
    expect(parseMethods(["exp-smc-ob", "core", "core"], none)).toEqual({ methods: ["core", "exp-smc-ob"] });
    expect(parseMethods([], none)).toEqual({ error: "empty" });
    expect(parseMethods(["bogus"], none)).toEqual({ error: "unknown" });
    expect(parseMethods("core", none)).toEqual({ error: "unknown" });
    expect(parseMethods(["exp-ny-orb"], orbOff)).toEqual({ error: "retired" });
  });
  test("robot orders: the member's methods; experimental ones only to a robot that reads the size field", () => {
    const orders = [{ rule: "asian-breakout", size: 1 }, { rule: "exp-ny-orb", size: 0.5 }];
    expect(ordersFor(orders, { methods: ["core"] }, 16, none)).toEqual([orders[0]]); // as before
    expect(ordersFor(orders, { methods: ["core", "exp-ny-orb"] }, 16, none)).toEqual(orders);
    expect(ordersFor(orders, { methods: ["core", "exp-ny-orb"] }, 14, none)).toEqual([orders[0]]);
    expect(ordersFor(orders, { methods: ["exp-ny-orb"] }, 16, none)).toEqual([orders[1]]);
    expect(ordersFor(orders, { methods: ["core", "exp-ny-orb"] }, 16, orbOff)).toEqual([orders[0]]);
  });
  test("retire rule and ranking", () => {
    const s = (trades: number, totalR: number, pf: number | null): LiveStats => ({ trades, wins: 0, totalR, pf });
    expect(shouldRetire(s(19, -3, 0.5))).toBe(false);
    expect(shouldRetire(s(20, -3, 0.89))).toBe(true);
    expect(shouldRetire(s(20, 1, 0.9))).toBe(false);
    expect(shouldRetire(s(9, -8.5, 0.1))).toBe(true);
    const ranked = rankMethods([
      { id: "core", status: "core", live: s(3, 2, 2) },
      { id: "exp-ny-orb", status: "experimental", live: s(12, 5, 1.5) },
      { id: "exp-smc-ob", status: "retired", live: s(30, -9, 0.5) },
      { id: "exp-rsi-pullback", status: "experimental", live: s(0, 0, null) },
    ] as const);
    expect(ranked.map((m) => m.id)).toEqual(["exp-ny-orb", "core", "exp-rsi-pullback", "exp-smc-ob"]);
  });
});

describe("delivery and retiring (database)", () => {
  const now = new Date(Date.UTC(2026, 11, 3, 14, 20));
  const history = { n: 10, winPct: 50, avgR: 0.1, profitFactor: 1.2 };
  const core: Setup = { id: "ny-open-breakout", name: "NY open", rule: "…", status: "ACTIVE", side: "BUY", headline: "…", detail: "…", entry: 4006, stop: 4000, target: 4018, band: null, checks: [], history, recent: history, at: new Date(now.getTime() - 5 * 6e4) };
  const exp: ExpSetup = { ...core, id: "exp-ny-orb", name: "NY ORB", size: 0.5 };
  const view = (e: ExpSetup[]): SetupsView => ({ setups: [core], exp: e, candles: [], lastCandleAt: core.at!, historyFrom: null });
  let sent: { chat: string; text: string }[];
  const send = async (chat: string, text: string) => { sent.push({ chat, text }); return true; };
  const realSleep = telegramTiming.sleep;
  afterEach(() => { telegramTiming.sleep = realSleep; });
  beforeEach(async () => {
    telegramTiming.sleep = async () => {};
    await resetDb();
    await db.execute(sql`DELETE FROM app_state WHERE key LIKE 'method_status:%'`);
    sent = [];
    for (const [email, chat, methods] of [["a@x.mn", "111", null], ["b@x.mn", "222", ["core", "exp-ny-orb"]], ["c@x.mn", "333", ["exp-ny-orb"]]] as const) {
      const u = await makeUser(email);
      await db.execute(sql`UPDATE users SET access_until = '2027-01-01', telegram_chat_id = ${chat} WHERE id = ${u.id}`);
      if (methods) expect(await saveMethods(u.id, methods)).toEqual({});
    }
  });
  const methodsOf = async (email: string) => ((await db.execute(sql`SELECT methods FROM users WHERE email = ${email}`)).rows[0] as { methods: string[] }).methods;

  test("each member gets the methods they chose; an experimental signal is marked and sized ×0.5", async () => {
    expect(await methodsOf("a@x.mn")).toEqual(["core"]); // the column's default
    expect(await emitSignals(now, { view: view([exp]), send })).toBe(2);
    const to = (id: string) => sent.filter((s) => s.text.includes(id === "core" ? "NY open" : "NY ORB")).map((s) => s.chat).sort();
    expect(to("core")).toEqual(["111", "222"]);
    expect(to("exp")).toEqual(["222", "333"]);
    const msg = sent.find((s) => s.text.includes("NY ORB"))!.text;
    expect(msg).toContain("🧪 Туршилтын арга: NY ORB · хэмжээ ×0.5");
    expect(msg).not.toContain("Тренд");
    expect(sent.find((s) => s.text.includes("NY open"))!.text).not.toContain("🧪");
    expect((await listSignals(10)).map((s) => s.name).sort()).toEqual(["NY open", "🧪 NY ORB"]);
  });
  test("a retired method sends nothing", async () => {
    await db.insert(schema.appState).values({ key: "method_status:exp-ny-orb", value: "retired", updatedAt: now });
    expect(await emitSignals(now, { view: view([exp]), send })).toBe(1);
    expect(sent.every((s) => s.text.includes("NY open"))).toBe(true);
  });
  test("admin only; retiring moves members back to the core and tells them once; restoring does not opt them back in", async () => {
    const member = await makeUser("m@x.mn");
    await expect(setMethodStatus(member.id, "exp-ny-orb", "retired", now, send)).rejects.toThrow("admin only");
    const admin = await makeUser("adm@x.mn", "ADMIN");
    expect(await setMethodStatus(admin.id, "core", "retired", now, send)).toEqual({ error: "method" });
    await setMethodStatus(admin.id, "exp-ny-orb", "retired", now, send);
    expect(await methodsOf("b@x.mn")).toEqual(["core"]);
    expect(await methodsOf("c@x.mn")).toEqual(["core"]);
    expect(sent.map((s) => s.chat).sort()).toEqual(["222", "333"]);
    expect(sent[0].text).toContain("зогслоо");
    await setMethodStatus(admin.id, "exp-ny-orb", "retired", now, send);
    expect(sent).toHaveLength(2); // once
    expect(await saveMethods(member.id, ["exp-ny-orb"])).toEqual({ error: "retired" });
    await setMethodStatus(admin.id, "exp-ny-orb", "active", now, send);
    expect(await methodsOf("b@x.mn")).toEqual(["core"]);
    expect(await saveMethods(member.id, ["exp-ny-orb"])).toEqual({});
  });
  test("the hourly review retires a method below −8R live", async () => {
    for (let d = 3; d <= 11; d++) {
      const at = new Date(Date.UTC(2026, 11, d, 14));
      await db.insert(schema.signals).values({ key: `exp-ny-orb:${d}`, setupId: "exp-ny-orb", name: "🧪 NY ORB", side: "BUY", entry: 4000, stop: 3990, target: 4015, createdAt: at, sentTo: 1 });
      await db.insert(schema.candles).values({ symbol: "XAUUSD", timeframe: "15min", time: at, open: 4000, high: 4001, low: 3980, close: 3985 });
    }
    const later = new Date(Date.UTC(2026, 11, 12));
    expect(await reviewMethods(later, send)).toBe(1);
    expect(await methodsOf("c@x.mn")).toEqual(["core"]);
    expect(await reviewMethods(later, send)).toBe(0);
  });
});
