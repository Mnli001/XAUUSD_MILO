import { count, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { recomputeSnapshot, upsertCandles, SYMBOL } from "@/lib/ingest/prices";
import { resetDb } from "../helpers/db";
import { seedCandles, makeCandles } from "../helpers/candles";

const candleCount = async (tf?: string) =>
  (await db.select({ c: count() }).from(schema.candles).where(tf ? eq(schema.candles.timeframe, tf) : undefined))[0].c;

beforeEach(resetDb);

test("storing the same candles again overwrites them instead of duplicating", async () => {
  const bars = makeCandles("15min", 30);
  expect(await upsertCandles(SYMBOL, "15min", bars)).toBe(30);
  await upsertCandles(SYMBOL, "15min", bars.map((c) => ({ ...c, close: c.close + 1, high: c.high + 1 })));
  expect(await candleCount("15min")).toBe(30);
  const [last] = await db.select().from(schema.candles).where(eq(schema.candles.time, bars.at(-1)!.time));
  expect(last.close).toBe(bars.at(-1)!.close + 1);
});
test("recomputeSnapshot writes bias, hourly table and levels once there is enough history", async () => {
  const lastAt = new Date("2026-11-20T10:00:00Z");
  await seedCandles("1h", 3000, { lastAt });
  await seedCandles("1day", 300, { lastAt: new Date("2026-11-20T00:00:00Z") });
  await recomputeSnapshot("XAUUSD", new Date("2026-11-20T10:05:00Z"));
  const [s] = await db.select().from(schema.biasSnapshots);
  expect(s.label).toBe("ӨСӨХ хандлага");
  expect(s.buyerPct).toBeGreaterThan(50);
  expect((s.hourly as unknown[]).length).toBe(24);
  expect(s.perTimeframe).toMatchObject({ "15min": null, "4h": null });
  const lv = s.levels as { p: number; atr: number; prevHigh: number };
  expect(lv.prevHigh).toBeGreaterThan(lv.p);
  expect(lv.atr).toBeGreaterThan(0);
});
test("recomputeSnapshot writes nothing when no timeframe has enough history", async () => {
  await seedCandles("15min", 20);
  await recomputeSnapshot("XAUUSD", new Date());
  expect(await db.select().from(schema.biasSnapshots)).toHaveLength(0);
});
