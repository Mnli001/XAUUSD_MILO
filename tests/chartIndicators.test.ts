import { describe, expect, it } from "vitest";
import { sma, bollinger, macd, stochastic, heikinAshi, atrLine, INDICATORS, parseIndicators } from "@/lib/chartIndicators";

describe("indicators on the chart", () => {
  it("SMA averages the last n closes, nothing before n", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([NaN, NaN, 2, 3, 4]);
  });
  it("Bollinger bands sit two standard deviations around the SMA", () => {
    const b = bollinger([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
    expect(b.mid[7]).toBe(5);
    expect(b.upper[7]).toBe(9);
    expect(b.lower[7]).toBe(1);
    expect(Number.isNaN(b.mid[6])).toBe(true);
  });
  it("MACD: the line, its signal and the gap between", () => {
    const closes = Array.from({ length: 60 }, (_, i) => 100 + i);
    const m = macd(closes);
    const i = 59;
    expect(m.hist[i]).toBeCloseTo(m.line[i] - m.signal[i]);
    expect(m.line[i]).toBeGreaterThan(0);
  });
  it("stochastic is 100 at the top of the range and 0 at the bottom", () => {
    const bars = Array.from({ length: 20 }, (_, i) => ({ high: 10 + i, low: i, close: 10 + i }));
    expect(stochastic(bars, 14, 3).k[19]).toBeCloseTo(100);
    const down = bars.map((b, i) => ({ high: 30 - i, low: 20 - i, close: 20 - i }));
    expect(stochastic(down, 14, 3).k[19]).toBeCloseTo(0);
  });
  it("Heikin Ashi bars average the bar with the one before", () => {
    const ha = heikinAshi([{ time: 0, open: 10, high: 14, low: 8, close: 12 }, { time: 1, open: 12, high: 16, low: 11, close: 15 }]);
    expect(ha[0]).toEqual({ time: 0, open: 11, high: 14, low: 8, close: 11 });
    expect(ha[1].open).toBe(11);
    expect(ha[1].close).toBe(13.5);
    expect(ha[1].high).toBe(16);
    expect(ha[1].low).toBe(11);
  });
  it("ATR line follows the true range", () => {
    const bars = Array.from({ length: 30 }, (_, i) => ({ high: 102 + i, low: 98 + i, close: 100 + i }));
    expect(atrLine(bars, 14)[29]).toBeCloseTo(4);
  });
  it("only known indicators are kept from storage", () => {
    expect(parseIndicators('["ema20","rsi","nope"]')).toEqual(["ema20", "rsi"]);
    expect(parseIndicators("garbage")).toEqual(INDICATORS.filter((x) => x.on).map((x) => x.id));
  });
});
