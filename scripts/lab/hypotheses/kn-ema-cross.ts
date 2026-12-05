import { type Candle, atrSeries, ema } from "../../../src/lib/analysis/indicators";
import { scoreAt } from "../../../src/lib/setup/setups";
import { type Ctx, H, hourOf, M15, type Params, type Sig } from "../engine";

/**
 * The "KN - Smart TP SL Signals" TradingView indicator (owner's paste): EMA 5 crosses EMA 13 → enter at the close,
 * stop 1.5 × ATR(14) of that timeframe, target rr × the stop. Shared by kn-ema-m15 and kn-ema-h1 (the hashed files).
 * Params: rr (target in R), trend (none | h4 | both: the daily and 4-hour scores must agree with the side),
 * session (all | ldn-ny: only crosses closing 07:00–17:00 UTC).
 */
export function knSignals(ctx: Ctx, p: Params, tf: "m15" | "h1" | "h4" | "d1"): Sig[] {
  const m15 = ctx.m15;
  // h1: every m15 bar that closes an hour (:45) closes an hourly candle built from the last 4 m15 bars
  const idx: number[] = [], bars: Candle[] = [];
  for (let i = 0; i < m15.length; i++) {
    if (tf === "m15") { idx.push(i); bars.push(m15[i]); continue; }
    if (tf === "h4" || tf === "d1") {
      // the m15 bar that ends a UTC 4-hour / day bucket closes that candle, built from the bucket's m15 bars
      const P = (tf === "h4" ? 4 : 24) * H, end = m15[i].time.getTime() + M15;
      if (end % P !== 0) continue;
      let j = i;
      while (j > 0 && m15[j - 1].time.getTime() >= end - P) j--;
      const part = m15.slice(j, i + 1);
      idx.push(i); bars.push({ ...m15[i], open: part[0].open, high: Math.max(...part.map((c) => c.high)), low: Math.min(...part.map((c) => c.low)) });
      continue;
    }
    if (m15[i].time.getUTCMinutes() !== 45 || i < 3) continue;
    const part = m15.slice(i - 3, i + 1);
    idx.push(i); bars.push({ ...m15[i], open: part[0].open, high: Math.max(...part.map((c) => c.high)), low: Math.min(...part.map((c) => c.low)) });
  }
  const closes = bars.map((c) => c.close), fast = ema(closes, 5), slow = ema(closes, 13), atr = atrSeries(bars, 14);
  const hold = ({ m15: 24, h1: 72, h4: 168, d1: 480 } as const)[tf] * H, out: Sig[] = [];
  for (let k = 1; k < bars.length; k++) {
    if (![fast[k], slow[k], fast[k - 1], slow[k - 1], atr[k]].every(Number.isFinite)) continue;
    const side = fast[k - 1] <= slow[k - 1] && fast[k] > slow[k] ? 1 : fast[k - 1] >= slow[k - 1] && fast[k] < slow[k] ? -1 : 0;
    if (!side) continue;
    const i = idx[k], h = hourOf(m15[i]);
    if (p.session === "ldn-ny" && (h < 7 || h >= 17)) continue;
    const d = scoreAt(ctx.daily, i) ?? 0, f = scoreAt(ctx.h4, i) ?? 0;
    if (p.trend !== "none" && !(f * side > 0)) continue;
    if (p.trend === "both" && !(d * side > 0)) continue;
    out.push({ i, side, dist: 1.5 * atr[k], rr: +p.rr, exitAt: m15[i].time.getTime() + hold });
  }
  return out;
}

export const KN_GRID = { rr: [1, 2, 3], trend: ["none", "h4", "both"], session: ["all", "ldn-ny"] } as const;
