/**
 * The live quality filter (src/lib/setup/quality.ts) scores a signal exactly as the quant lab's trained model does:
 * tests/fixtures/quality-sample.json holds 2023 → feature rows of core and New York ORB trades with the probability
 * the lab's pooled model (scripts/lab/meta.ts, trained on the broker's 2019–2022 trades) gave each. The full
 * trade-for-trade check is `npx tsx scripts/lab/port-check.ts`.
 */
import { readFileSync } from "node:fs";
import { QUALITY, qualityRow, qualityScore, skipKey } from "@/lib/setup/quality";
import type { Candle } from "@/lib/analysis/indicators";

const sample = JSON.parse(readFileSync("tests/fixtures/quality-sample.json", "utf8")) as { method: string; row: number[]; p: number }[];

test("the frozen model is the lab's: same probability on every sample row", () => {
  expect(sample.length).toBeGreaterThan(20);
  for (const { method, row, p } of sample) expect(qualityScore(row, method)).toBeCloseTo(p, 12);
  // both sides of the threshold are in the sample, so the keep decision is exercised too
  const kept = sample.filter((x) => qualityScore(x.row, x.method) >= QUALITY.threshold).length;
  expect(kept).toBeGreaterThan(0);
  expect(kept).toBeLessThan(sample.length);
});

test("the weights cover the 19 features plus the method one-hot", () => {
  expect(QUALITY.w).toHaveLength(19 + QUALITY.methods.length - 1);
  expect(QUALITY.mu).toHaveLength(QUALITY.w.length);
  expect(QUALITY.sd).toHaveLength(QUALITY.w.length);
});

test("a feature row reads only bars up to the signal and trades closed by then", () => {
  const t0 = Date.UTC(2024, 0, 1, 0, 0);
  const m: Candle[] = Array.from({ length: 96 * 8 }, (_, i) => ({ time: new Date(t0 + i * 9e5), open: 2000 + i * 0.1, high: 2001 + i * 0.1, low: 1999 + i * 0.1, close: 2000.5 + i * 0.1 }));
  const s = { daily: m.map(() => 50), h4: m.map(() => 40), atrD: m.map(() => 20) };
  const sig = { i: 96 * 7 + 40, side: 1 as const, risk: 5 };
  const closeAt = m[sig.i].time.getTime() + 9e5;
  const base = qualityRow(m, s, sig, [{ r: 1, exit: closeAt }]);
  // a later bar changing, or a trade not closed by the signal's close, changes nothing
  const later = m.map((c, i) => (i > sig.i ? { ...c, high: c.high + 50 } : c));
  expect(qualityRow(later, s, sig, [{ r: 1, exit: closeAt }, { r: -1, exit: closeAt + 1 }])).toEqual(base);
  expect(base[17]).toBe(1); // the one closed trade's R
  expect(skipKey("exp-ny-orb", closeAt)).toBe(`exp-ny-orb@${closeAt}`);
});
