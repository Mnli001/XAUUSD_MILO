import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { dayOf, type ExpSig, expShape, hourOf, type Hypothesis, type Params, sgn, type Side } from "../engine";

const FROM = 17, TO = 19;
/** 17:00–19:00 UTC, |daily score| ≥ thr with the 4-hour trend agreeing: a close within 0.1 daily ATR of the UTC day's extreme in the trend's direction and at least 0.5 ATR from the day's open → with the trend; stop s ATR. One a day. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [];
  let day = "", o = NaN, hi = -Infinity, lo = Infinity, done = false;
  m15.forEach((b, i) => {
    if (dayOf(b) !== day) { day = dayOf(b); o = b.open; hi = -Infinity; lo = Infinity; done = false; }
    hi = Math.max(hi, b.high); lo = Math.min(lo, b.low);
    const h = hourOf(b), d = scoreAt(s.daily, i), atr = scoreAt(s.atrD, i) ?? NaN;
    if (done || h < FROM || h >= TO || d === null || Math.abs(d) < +p.thr || !(atr > 0)) return;
    const side = sgn(d) as Side;
    if (sgn(scoreAt(s.h4, i)) !== side || side * (b.close - o) < 0.5 * atr) return;
    if (side > 0 ? b.close < hi - 0.1 * atr : b.close > lo + 0.1 * atr) return;
    done = true;
    out.push({ i, side, stop: b.close - side * +p.s * atr, rr: +p.rr });
  });
  return out;
}

const h: Hypothesis = {
  id: "late-trend-drift",
  hypothesis: "On a strong trend day, a 17:00–19:00 UTC close near the day's extreme in the trend's direction keeps drifting that way into the 20:00 UTC close.",
  grid: { thr: [35, 50, 65], s: [0.15, 0.25], rr: [1, 1.5] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
