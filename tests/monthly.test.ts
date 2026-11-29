import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { monthlyTotals, monthlyText, prevMonthKey, sendMonthlyReport } from "@/lib/monthly";
import { upsertCandles, SYMBOL } from "@/lib/ingest/prices";
import { MN_VIEWER } from "@/lib/viewer";
import { resetDb } from "./helpers/db";
import { makeUser } from "./helpers/users";

const o = (kind: "WIN" | "LOSS" | "TIME" | "OPEN", r: number | null) => ({ kind, r, at: null });
const row = (iso: string, kind: "WIN" | "LOSS" | "TIME" | "OPEN", r: number | null, unsent = false) => ({ createdAt: new Date(iso), outcome: o(kind, r), unsent });

test("signals are totalled by Ulaanbaatar month, newest month first, losing months kept", () => {
  const months = monthlyTotals([
    row("2026-11-30T17:00:00Z", "WIN", 2), // already 1 December in Ulaanbaatar
    row("2026-11-25T11:47:00Z", "WIN", 2),
    row("2026-11-24T08:33:00Z", "LOSS", -1),
    row("2026-11-10T08:33:00Z", "TIME", 0.4),
    row("2026-10-05T08:00:00Z", "LOSS", -1),
    row("2026-10-06T08:00:00Z", "OPEN", null),
    row("2026-10-07T08:00:00Z", "WIN", 2, true), // never sent: no part of any total
  ]);
  expect(months.map((m) => m.month)).toEqual(["2026-12", "2026-11", "2026-10"]);
  expect(months[1]).toMatchObject({ signals: 3, wins: 2, losses: 1, open: 0 });
  expect(months[1].totalR).toBeCloseTo(1.4, 6);
  expect(months[2]).toMatchObject({ signals: 2, wins: 0, losses: 1, open: 1, totalR: -1 });
});

test("the month before a date, in Ulaanbaatar time", () => {
  expect(prevMonthKey(new Date("2026-12-01T01:00:00Z"))).toBe("2026-11");
  expect(prevMonthKey(new Date("2026-01-01T02:00:00Z"))).toBe("2025-12");
});

test("the report says plainly when a month lost", () => {
  const lost = monthlyText({ month: "2026-10", signals: 6, wins: 2, losses: 4, open: 0, totalR: -1.5 }, MN_VIEWER, null);
  expect(lost).toContain("−1.50R");
  expect(lost).toContain("алдагдалтай");
  const won = monthlyText({ month: "2026-11", signals: 6, wins: 4, losses: 2, open: 0, totalR: 5 }, MN_VIEWER, "https://x.mn");
  expect(won).toContain("+5.00R");
  expect(won).toContain("https://x.mn/#monthly");
});

describe("the monthly report", () => {
  beforeEach(async () => {
    await resetDb();
    await db.execute(sql`TRUNCATE app_state`);
  });
  const signal = (iso: string) => ({ key: `k-${iso}`, name: "Asian breakout", setupId: "asian-breakout", side: "SELL", entry: 3510, stop: 3544, target: 3442, createdAt: new Date(iso), sentTo: 1 });

  test("goes out once on the 1st, from 09:00 Ulaanbaatar, to everyone with Telegram linked", async () => {
    const paid = await makeUser("p@x.mn");
    const free = await makeUser("f@x.mn");
    const paused = await makeUser("s@x.mn");
    await db.execute(sql`UPDATE users SET telegram_chat_id = '1', access_until = '2027-01-01' WHERE id = ${paid.id}`);
    await db.execute(sql`UPDATE users SET telegram_chat_id = '2' WHERE id = ${free.id}`);
    await db.execute(sql`UPDATE users SET telegram_chat_id = '3', signals_paused = true WHERE id = ${paused.id}`);
    await db.insert(schema.signals).values(signal("2026-11-25T11:47:00Z") as never);
    await upsertCandles(SYMBOL, "15min", [{ time: new Date("2026-11-25T12:00:00Z"), open: 3500, high: 3505, low: 3440, close: 3441 }]);
    const sent: string[] = [];
    const send = async (chat: string) => { sent.push(chat); return true; };
    expect(await sendMonthlyReport(new Date("2026-12-01T00:30:00Z"), send)).toBe(0); // 08:30 UB: too early
    expect(await sendMonthlyReport(new Date("2026-12-01T01:05:00Z"), send)).toBe(2);
    expect(await sendMonthlyReport(new Date("2026-12-01T01:20:00Z"), send)).toBe(0); // once
    expect(await sendMonthlyReport(new Date("2026-12-02T01:20:00Z"), send)).toBe(0); // only on the 1st
    expect(sent.sort()).toEqual(["1", "2"]);
  });
  test("a month without signals sends nothing", async () => {
    const u = await makeUser("p@x.mn");
    await db.execute(sql`UPDATE users SET telegram_chat_id = '1' WHERE id = ${u.id}`);
    expect(await sendMonthlyReport(new Date("2026-12-01T01:05:00Z"), async () => true)).toBe(0);
  });
});
