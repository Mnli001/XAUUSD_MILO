import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";
import { CONTEST_MAX_DD, CONTEST_MIN_TRADES, contestScore, monthOf, monthRange, rankEntries, type ContestEvent } from "@/lib/demo/contest";
import { contestBoard, joinContest, myEntry } from "@/lib/demo/contestDb";
import { adjustDemoBalance, closeDemoPosition, deleteDemoAccount, openDemoAccount, placeDemoOrder } from "@/lib/demo/demo";

const T0 = Date.parse("2026-12-01T00:00:00Z"), DAY = 864e5;
const cash = (at: number, balanceAfter: number): ContestEvent => ({ at, kind: "cash", balanceAfter });
const trade = (at: number, profit: number, manual = true): ContestEvent => ({ at, kind: "trade", profit, manual });

describe("the month", () => {
  it("is the UTC calendar month", () => {
    expect(monthOf(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12");
    expect(monthOf(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
    expect(monthRange("2026-12")).toEqual({ from: T0, to: Date.parse("2027-01-01T00:00:00Z") });
  });
});

describe("the score", () => {
  it("compounds each hand trade's return on the balance it was taken with", () => {
    const s = contestScore([cash(T0 - DAY, 10_000), trade(T0 + 1, 500), trade(T0 + 2, -210)], T0, T0 + 30 * DAY);
    // +5% on 10,000, then −2% on 10,500
    expect(s.returnPct).toBeCloseTo(2.9, 6);
    expect(s).toMatchObject({ trades: 2, wins: 1 });
    expect(s.maxDdPct).toBeCloseTo(2, 6);
  });
  it("a deposit buys nothing: the same $500 on a bigger balance is a smaller return", () => {
    const small = contestScore([cash(T0 - DAY, 10_000), trade(T0 + 1, 500)], T0, T0 + DAY);
    const big = contestScore([cash(T0 - DAY, 10_000), cash(T0, 100_000), trade(T0 + 1, 500)], T0, T0 + DAY);
    expect(small.returnPct).toBeCloseTo(5);
    expect(big.returnPct).toBeCloseTo(0.5);
  });
  it("counts only hand trades closed inside the window; earlier and bot trades still move the balance", () => {
    const s = contestScore([cash(T0 - 5 * DAY, 10_000), trade(T0 - DAY, 10_000), trade(T0 + 1, 1000, false), trade(T0 + 2, 210), trade(T0 + 40 * DAY, 9999)], T0, T0 + 30 * DAY);
    expect(s.trades).toBe(1);
    expect(s.returnPct).toBeCloseTo(1); // 210 on 21,000
  });
  it("is out once the drawdown from its best point passes the limit", () => {
    const ok = contestScore([cash(T0 - 1, 10_000), trade(T0 + 1, 1000), trade(T0 + 2, -1050)], T0, T0 + DAY);
    expect(ok.maxDdPct).toBeCloseTo(9.545, 2);
    expect(ok.out).toBe(false);
    const out = contestScore([cash(T0 - 1, 10_000), trade(T0 + 1, -600), trade(T0 + 2, -500), trade(T0 + 3, 5000)], T0, T0 + DAY);
    expect(out.maxDdPct).toBeGreaterThan(CONTEST_MAX_DD);
    expect(out.out).toBe(true);
  });
  it("no trades is a zero, not an error", () => {
    expect(contestScore([cash(T0 - 1, 10_000)], T0, T0 + DAY)).toEqual({ returnPct: 0, trades: 0, wins: 0, maxDdPct: 0, out: false });
  });
});

describe("the ranking", () => {
  const row = (nick: string, returnPct: number, trades: number, out = false, voided = false) => ({ nick, userId: nick, returnPct, trades, wins: 0, maxDdPct: 0, out, voided });
  it("ranks by return those with enough trades who are still in; the rest follow without a place", () => {
    const r = rankEntries([row("few", 50, CONTEST_MIN_TRADES - 1), row("b", 3, 6), row("out", 90, 9, true), row("a", 7, 5), row("void", 0, 0, false, true)]);
    expect(r.map((x) => [x.nick, x.place, x.status])).toEqual([
      ["a", 1, "ranked"], ["b", 2, "ranked"], ["few", null, "few"], ["out", null, "out"], ["void", null, "void"],
    ]);
  });
});

describe("joining and the board", () => {
  beforeEach(resetDb);
  const now = new Date("2026-12-03T08:00:00Z");
  const at = (min: number) => new Date(now.getTime() + min * 60_000);
  const px = (bid: number) => ({ bid, ask: bid + 0.3 });
  async function member(email: string) {
    const u = await makeUser(email);
    const { account } = await openDemoAccount(u.id, { name: "Demo", balance: 10_000, leverage: 100, beginner: false }, new Date(now.getTime() - DAY));
    return { u, acct: account! };
  }
  async function roundTrip(userId: string, accountId: string, lots: number, from: number, to: number, min: number) {
    const o = await placeDemoOrder(userId, accountId, { side: "BUY", type: "MARKET", lots, price: null, sl: null, tp: null }, px(from), at(min));
    await closeDemoPosition(userId, o.order!.id, px(to), at(min + 1));
  }

  it("a member enters one of their own accounts once a month, under a nickname", async () => {
    const { u, acct } = await member("a@x.mn"), other = await member("b@x.mn");
    expect((await joinContest(u.id, other.acct.id, "Бат", now)).error).toBe("account");
    expect((await joinContest(u.id, acct.id, "  ", now)).error).toBe("nick");
    expect((await joinContest(u.id, acct.id, "x".repeat(40), now)).error).toBe("nick");
    expect((await joinContest(u.id, acct.id, " Бат ", now)).entry).toMatchObject({ nick: "Бат", month: "2026-12", accountId: acct.id });
    expect((await joinContest(u.id, acct.id, "Дахиад", now)).error).toBe("joined");
    expect((await myEntry(u.id, now))?.nick).toBe("Бат");
    // next month is a new contest
    expect((await joinContest(u.id, acct.id, "Бат", new Date("2027-01-02T00:00:00Z"))).entry?.month).toBe("2027-01");
  });

  it("the board scores trades closed after joining and places members by return", async () => {
    const a = await member("a@x.mn"), b = await member("b@x.mn");
    await roundTrip(a.u.id, a.acct.id, 1, 4000, 4050, -30); // before joining: +$4,970, not counted
    await joinContest(a.u.id, a.acct.id, "Анхаа", now);
    await joinContest(b.u.id, b.acct.id, "Болд", now);
    for (let i = 0; i < 5; i++) await roundTrip(a.u.id, a.acct.id, 0.1, 4000, 4002.3, 10 + i * 5); // +$20 each
    for (let i = 0; i < 5; i++) await roundTrip(b.u.id, b.acct.id, 0.1, 4000, 4005.3, 10 + i * 5); // +$50 each
    const board = await contestBoard("2026-12", at(120));
    expect(board.map((r) => [r.nick, r.place, r.trades])).toEqual([["Болд", 1, 5], ["Анхаа", 2, 5]]);
    expect(board[0].returnPct).toBeCloseTo(2.52, 1);
    expect(board[1].returnPct).toBeGreaterThan(0.6);
    expect(board[1].returnPct).toBeLessThan(0.7); // $100 on about $14,970, not on $10,000
  });

  it("resetting or deleting the entered account voids the entry for the month", async () => {
    const a = await member("a@x.mn"), b = await member("b@x.mn");
    await joinContest(a.u.id, a.acct.id, "Анхаа", now);
    await joinContest(b.u.id, b.acct.id, "Болд", now);
    await adjustDemoBalance(a.u.id, a.acct.id, "RESET", 10_000, px(4000), at(5));
    await deleteDemoAccount(b.u.id, b.acct.id);
    const board = await contestBoard("2026-12", at(10));
    expect(board.map((r) => [r.nick, r.status]).sort()).toEqual([["Анхаа", "void"], ["Болд", "void"]]);
    expect((await joinContest(a.u.id, a.acct.id, "Анхаа", at(20))).error).toBe("joined"); // no second try this month
  });
});
