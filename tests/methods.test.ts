import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { EXP_RULES, expRuleOf, expSetup, expTrades } from "@/lib/setup/expRules";
import { activeMethods, BACKTEST, DAILY_CAP, expectedPerDay, liveStatsOf, methodStatuses, nextReserve, parseMethods, rankMethods, reviewMethods, saveMethods, savePaperMuted, setMethodStatus, shouldPromote, shouldRetire, underCap, wantsMethod, wantsNotice, type LiveStats, type Statuses } from "@/lib/methods";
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
  test.each(EXP_RULES.slice(0, 3).map((r) => [r.id, r] as const))("%s fires on the walk in the trend's direction only, and not without a trend", (_id, rule) => {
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
    const s = (trades: number, totalR: number, pf: number | null): LiveStats => ({ trades, wins: 0, totalR, pf, maxDdR: 0, last: [] });
    expect(shouldRetire(s(19, -3, 0.5))).toBe(false);
    expect(shouldRetire(s(20, -3, 0.89))).toBe(true);
    expect(shouldRetire(s(20, 1, 0.9))).toBe(false);
    expect(shouldRetire(s(9, -8.5, 0.1))).toBe(true);
    const ranked = rankMethods([
      { id: "core", status: "core", live: s(3, 2, 2) },
      { id: "exp-ny-orb", status: "paper", live: s(12, 5, 1.5) },
      { id: "exp-smc-ob", status: "retired", live: s(30, -9, 0.5) },
      { id: "exp-rsi-pullback", status: "paper", live: s(0, 0, null) },
    ] as const);
    expect(ranked.map((m) => m.id)).toEqual(["exp-ny-orb", "core", "exp-rsi-pullback", "exp-smc-ob"]);
  });
  test("the lab's kill switch: a live drawdown past the method's Monte Carlo 95th-percentile drawdown retires it", () => {
    const win = (r: number) => ({ kind: r > 0 ? "WIN" : "LOSS", r, at: null }) as const;
    expect(liveStatsOf([2, -1, -1, -1, 1, -1].map(win))).toMatchObject({ trades: 6, totalR: -1, maxDdR: 3 });
    const live = (maxDdR: number): LiveStats => ({ trades: 12, wins: 6, totalR: -2, pf: 1, maxDdR, last: [] });
    const mc = BACKTEST["exp-ny-orb"].mcDdR;
    expect(shouldRetire(live(mc + 0.5), mc)).toBe(true);
    expect(shouldRetire(live(mc), mc)).toBe(false);
    expect(shouldRetire(live(99))).toBe(false); // without a Monte Carlo figure only the PF / total R rules apply
  });
  test("promote at ≥ 30 live trades, PF ≥ 1.2 and above +0.05R a trade", () => {
    const p = (trades: number, totalR: number, pf: number | null): LiveStats => ({ trades, wins: 0, totalR, pf, maxDdR: 0, last: [] });
    expect(shouldPromote(p(30, 3, 1.3))).toBe(true);
    expect(shouldPromote(p(29, 3, 1.3))).toBe(false);
    expect(shouldPromote(p(30, 3, 1.19))).toBe(false);
    expect(shouldPromote(p(30, 1.5, 1.3))).toBe(false); // exactly +0.05R a trade: not above
    expect(shouldPromote(p(30, 30, null))).toBe(true); // no loss at all
  });
  test("only the lab methods that made money out of sample send; the losers are off for good and none is held in reserve", () => {
    expect(EXP_RULES.filter((r) => r.reserve)).toEqual([]);
    expect(EXP_RULES.filter((r) => r.dropped).map((r) => r.id).sort()).toEqual(["asian-fade-london", "inside-day-breakout", "london-orb", "monday-gap-fill", "nr7-breakout", "ny-1500-fade", "overlap-ema-pullback", "pweek-sweep"]);
    expect(EXP_RULES.filter((r) => !r.dropped).every((r) => BACKTEST[r.id].second.avgR > 0)).toBe(true); // 2023 → after costs
    const st = Object.fromEntries([["core", "core"], ...EXP_RULES.map((r) => [r.id, r.dropped ? "retired" : "paper"])]) as unknown as Statuses;
    expect(nextReserve(st)).toBeNull();
    expect(nextReserve({ ...st, "london-orb": "reserve" })).toBe("london-orb"); // the machinery still works for a future reserve
    expect(expectedPerDay(st)).toBeGreaterThanOrEqual(2); // 2–3 signals a weekday
    expect(expectedPerDay(st, ["core"])).toBe(BACKTEST.core.perDay);
  });
});

describe("tier routing and the daily cap", () => {
  const st = Object.fromEntries([["core", "core"], ...EXP_RULES.map((r) => [r.id, r.dropped ? "retired" : "paper"])]) as unknown as Statuses;
  test("paper goes to everyone who has not muted it, and always to a member whose robot trades it; core follows the robot list", () => {
    expect(wantsNotice({ methods: null }, "exp-ny-orb", st)).toBe(true);
    expect(wantsNotice({ methods: null, paperMuted: true }, "exp-ny-orb", st)).toBe(false);
    expect(wantsNotice({ methods: ["core", "exp-ny-orb"], paperMuted: true }, "exp-ny-orb", st)).toBe(true);
    expect(wantsNotice({ methods: null, paperMuted: true }, "asian-breakout", st)).toBe(true);
    expect(wantsNotice({ methods: ["exp-ny-orb"] }, "asian-breakout", st)).toBe(false);
    expect(wantsNotice({ methods: null }, "london-orb", st)).toBe(false); // dropped: silent
    expect(wantsNotice({ methods: null }, "exp-ny-orb", { ...st, "exp-ny-orb": "retired" })).toBe(false);
    expect(wantsNotice({ methods: null, paperMuted: true }, "exp-ny-orb", { ...st, "exp-ny-orb": "promoted" })).toBe(true);
    // the robot still takes only its own list
    expect(wantsMethod({ methods: null }, "exp-ny-orb", new Set())).toBe(false);
  });
  test(`at most ${DAILY_CAP} a day: paper is held back past the cap, the core never`, () => {
    const u = { methods: null };
    const at = (h: number) => new Date(Date.UTC(2026, 11, 8, h));
    const paper = ["exp-ny-orb", "exp-smc-ob", "exp-rsi-pullback", "pdhl-breakout-h4", "shanghai-open-breakout", "late-trend-drift"].map((id, i) => ({ setupId: id, createdAt: at(i + 1) }));
    const seventh = { setupId: "exp-rsi-pullback", createdAt: at(10) };
    expect(paper.every((x, i) => underCap(u, x, paper.slice(0, i), st))).toBe(true);
    expect(underCap(u, seventh, paper, st)).toBe(false);
    expect(underCap(u, { setupId: "ny-open-breakout", createdAt: at(11) }, [...paper, seventh], st)).toBe(true);
    // a core signal earlier in the day takes a place; one the day before does not
    const core = { setupId: "asian-breakout", createdAt: at(0) };
    expect(underCap(u, paper[5], [core, ...paper.slice(0, 5)], st)).toBe(false);
    expect(underCap(u, paper[5], [{ ...core, createdAt: new Date(Date.UTC(2026, 11, 7, 23)) }, ...paper.slice(0, 5)], st)).toBe(true);
    // signals the member does not get do not count
    expect(underCap({ methods: null, paperMuted: true }, { setupId: "exp-ny-orb", createdAt: at(12) }, [...paper, core], st)).toBe(true);
  });
});

describe("delivery, promoting and stopping (database)", () => {
  const now = new Date(Date.UTC(2026, 11, 8, 14, 20));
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
    // a: never chose (core robot); b: core + ORB on the robot; c: ORB only, paper muted; d: core, paper muted
    for (const [email, chat, methods, muted] of [["a@x.mn", "111", null, false], ["b@x.mn", "222", ["core", "exp-ny-orb"], false], ["c@x.mn", "333", ["exp-ny-orb"], true], ["d@x.mn", "444", null, true]] as const) {
      const u = await makeUser(email);
      await db.execute(sql`UPDATE users SET access_until = '2028-01-01', telegram_chat_id = ${chat} WHERE id = ${u.id}`);
      if (methods) expect(await saveMethods(u.id, methods)).toEqual({});
      if (muted) await savePaperMuted(u.id, true);
    }
  });
  const methodsOf = async (email: string) => ((await db.execute(sql`SELECT methods FROM users WHERE email = ${email}`)).rows[0] as { methods: string[] }).methods;
  const insertTrades = async (id: string, n: number, win: boolean) => {
    for (let d = 0; d < n; d++) {
      const at = new Date(Date.UTC(2026, 11, 9) + d * 864e5);
      await db.insert(schema.signals).values({ key: `${id}:${d}`, setupId: id, name: id, side: "BUY", entry: 4000, stop: 3990, target: 4015, createdAt: at, sentTo: 1 });
      await db.insert(schema.candles).values({ symbol: "XAUUSD", timeframe: "15min", time: at, open: 4000, high: win ? 4020 : 4001, low: win ? 3999 : 3980, close: win ? 4018 : 3985 });
    }
    return new Date(Date.UTC(2026, 11, 9) + (n + 1) * 864e5);
  };

  test("paper goes to everyone but those who muted it (unless their robot trades it), marked and not auto-traded", async () => {
    expect(await methodsOf("a@x.mn")).toEqual(["core"]); // the column's default
    expect(await emitSignals(now, { view: view([exp]), send })).toBe(2);
    const to = (name: string) => sent.filter((s) => s.text.includes(name)).map((s) => s.chat).sort();
    expect(to("NY open")).toEqual(["111", "222", "444"]);
    expect(to("NY ORB")).toEqual(["111", "222", "333"]);
    const paper = sent.find((s) => s.chat === "111" && s.text.includes("NY ORB"))!.text;
    expect(paper).toContain("🧪 Туршилтын · цаасан туршилт · робот автоматаар орохгүй");
    expect(paper).toContain("📊 Бодит үр дүн: хаагдсан арилжаа одоохондоо алга");
    expect(paper).not.toContain("🤖");
    expect(sent.find((s) => s.chat === "222" && s.text.includes("NY ORB"))!.text).toContain("🤖"); // b's robot trades it, ×0.5
    expect(sent.find((s) => s.text.includes("NY open"))!.text).toContain("✅ Баталгаатай арга · робот автоматаар орно");
    expect((await listSignals(10)).map((s) => s.name).sort()).toEqual(["NY open", "🧪 NY ORB"]);
  });
  test("a reserve or stopped method sends nothing", async () => {
    expect(await emitSignals(now, { view: view([{ ...exp, id: "london-orb", name: "London ORB" }]), send })).toBe(1);
    await db.insert(schema.appState).values({ key: "method_status:exp-ny-orb", value: "retired", updatedAt: now });
    expect(await emitSignals(new Date(now.getTime() + 864e5), { view: view([{ ...exp, at: new Date(now.getTime() + 864e5 - 5 * 6e4) }]), send })).toBe(0);
    expect(sent.every((s) => s.text.includes("NY open"))).toBe(true);
  });
  test("admin only; stopping moves robots back to the core and tells each member once; a dropped method stays off", async () => {
    const member = await makeUser("m@x.mn");
    await expect(setMethodStatus(member.id, "exp-ny-orb", "retired", now, send)).rejects.toThrow("admin only");
    const admin = await makeUser("adm@x.mn", "ADMIN");
    expect(await setMethodStatus(admin.id, "core", "retired", now, send)).toEqual({ error: "method" });
    await setMethodStatus(admin.id, "exp-ny-orb", "retired", now, send);
    expect(await methodsOf("b@x.mn")).toEqual(["core"]);
    expect(await methodsOf("c@x.mn")).toEqual(["core"]);
    expect(sent.map((s) => s.chat).sort()).toEqual(["111", "222", "333"]); // the ones who were getting it
    expect(sent[0].text).toContain("зогслоо");
    expect(sent[0].text).not.toContain("Лондонгийн нээлтийн breakout"); // no reserve to bring in
    await setMethodStatus(admin.id, "london-orb", "active", now, send);
    expect((await methodStatuses())["london-orb"]).toBe("retired");
    await setMethodStatus(admin.id, "exp-ny-orb", "retired", now, send);
    expect(sent).toHaveLength(3); // once
    expect(await saveMethods(member.id, ["exp-ny-orb"])).toEqual({ error: "retired" });
    await setMethodStatus(admin.id, "exp-ny-orb", "active", now, send);
    expect(await methodsOf("b@x.mn")).toEqual(["core"]); // restoring does not opt robots back in
    expect(await saveMethods(member.id, ["exp-ny-orb"])).toEqual({});
  });
  test("the scheduler's review stops a method below −8R", async () => {
    const later = await insertTrades("pdhl-breakout-h4", 9, false);
    expect(await reviewMethods(later, send)).toBe(1);
    const st = await methodStatuses();
    expect([st["pdhl-breakout-h4"], st["london-orb"]]).toEqual(["retired", "retired"]);
    expect(sent.map((s) => s.chat).sort()).toEqual(["111", "222"]); // c and d muted paper
    expect(await reviewMethods(later, send)).toBe(0);
  });
  test("the scheduler's review promotes a method with a proven live record, and says so once", async () => {
    const later = await insertTrades("exp-smc-ob", 30, true);
    expect(await reviewMethods(later, send)).toBe(1);
    expect((await methodStatuses())["exp-smc-ob"]).toBe("promoted");
    expect(sent.map((s) => s.chat).sort()).toEqual(["111", "222"]);
    expect(sent[0].text).toContain("баталгаажлаа");
    expect(await reviewMethods(later, send)).toBe(0);
    expect(await methodsOf("a@x.mn")).toEqual(["core"]); // promoted is offered, never switched on for a robot
  });
});
