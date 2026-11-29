import { describe, it, expect, beforeEach } from "vitest";
import { resetDb } from "./helpers/db";
import { upsertCandles, SYMBOL } from "@/lib/ingest/prices";
import { loadChartCandles } from "@/lib/chartCandles";
import type { Candle } from "@/lib/analysis/indicators";

const M = 6e4;
const bar = (ms: number, close = 100): Candle => ({ time: new Date(ms), open: close, high: close + 1, low: close - 1, close });
const hhmm = (c: Candle) => c.time.toISOString().slice(11, 16);

beforeEach(resetDb);

describe("loadChartCandles", () => {
  it("M30 is built from the stored M15", async () => {
    const t0 = Date.parse("2026-11-26T09:00:00Z");
    await upsertCandles(SYMBOL, "15min", [0, 1, 2, 3].map((i) => bar(t0 + i * 15 * M, 100 + i)));
    const out = await loadChartCandles("30min", 500);
    expect(out.map((c) => [hhmm(c), c.open, c.close])).toEqual([["09:00", 100, 101], ["09:30", 102, 103]]);
  });

  it("M1 and M5 are read from the stored feed bars, newest last, up to the limit", async () => {
    const t0 = Date.parse("2026-11-26T10:00:00Z");
    await upsertCandles(SYMBOL, "1min", Array.from({ length: 30 }, (_, i) => bar(t0 + i * M, 100 + i)));
    await upsertCandles(SYMBOL, "5min", Array.from({ length: 6 }, (_, i) => bar(t0 + i * 5 * M, 200 + i)));
    const m1 = await loadChartCandles("1min", 10);
    expect(m1).toHaveLength(10);
    expect(m1.at(-1)!.close).toBe(129);
    expect(hhmm(m1[0])).toBe("10:20");
    expect((await loadChartCandles("5min", 500)).map((c) => c.close)).toEqual([200, 201, 202, 203, 204, 205]);
  });

  it("W1 from broker D1 bars: the Monday bar opening Sunday 22:00 UTC belongs to the new week", async () => {
    const sun = Date.parse("2026-11-22T22:00:00Z"); // the broker's Monday 23 Nov
    await upsertCandles(SYMBOL, "1day", [bar(sun - 3 * 864e5, 90), bar(sun, 100), bar(sun + 864e5, 101)]); // Thu 19 (Fri bar), Mon, Tue
    const w = await loadChartCandles("1week", 10);
    expect(w.map((c) => [c.time.toISOString().slice(0, 10), c.open, c.close])).toEqual([["2026-11-16", 90, 90], ["2026-11-23", 100, 101]]);
  });
});
