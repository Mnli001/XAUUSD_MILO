import { type Candle, ema } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { type ExpSig, expShape, hourOf, type Hypothesis, type Params } from "../engine";

const FROM = 12, TO = 16;
/** 12:00–16:00 UTC, daily score ≥ thr with the 4-hour trend agreeing: a 15-minute bar dips to the 20 EMA and closes back above it as an up bar (mirror for shorts); stop 0.02 ATR past the last 3 bars' extreme. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [], e = ema(m15.map((c) => c.close), 20), thr = +p.thr;
  for (let i = 2; i < m15.length; i++) {
    const b = m15[i], h = hourOf(b);
    if (h < FROM || h >= TO || !Number.isFinite(e[i])) continue;
    const d = scoreAt(s.daily, i) ?? 0, f = scoreAt(s.h4, i) ?? 0, atr = scoreAt(s.atrD, i) ?? NaN;
    if (!(atr > 0)) continue;
    const lows = Math.min(m15[i].low, m15[i - 1].low, m15[i - 2].low), highs = Math.max(m15[i].high, m15[i - 1].high, m15[i - 2].high);
    if (d >= thr && f > 0 && b.low <= e[i] && b.close > e[i] && b.close > b.open) out.push({ i, side: 1, stop: lows - 0.02 * atr, rr: +p.rr });
    else if (d <= -thr && f < 0 && b.high >= e[i] && b.close < e[i] && b.close < b.open) out.push({ i, side: -1, stop: highs + 0.02 * atr, rr: +p.rr });
  }
  return out;
}

const h: Hypothesis = {
  id: "overlap-ema-pullback",
  hypothesis: "In a strong daily trend with the 4-hour trend agreeing, a 15-minute pullback to the 20 EMA during the London–New York overlap (12:00–16:00 UTC) resumes the trend.",
  grid: { thr: [35, 50, 65], rr: [1.5, 2] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
