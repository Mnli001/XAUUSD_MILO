import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { dayOf, type ExpSig, expShape, hourOf, type Hypothesis, type Params, type Side } from "../engine";

const FROM = 14.75, TO = 15;
/** At the 15:00 UTC close: a move of at least k daily ATR since the 13:30 UTC open is faded; stop 0.05 ATR beyond the 13:30–15:00 extreme. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [];
  let day = "", o = NaN, hi = -Infinity, lo = Infinity, n = 0;
  m15.forEach((b, i) => {
    if (dayOf(b) !== day) { day = dayOf(b); o = NaN; hi = -Infinity; lo = Infinity; n = 0; }
    const h = hourOf(b);
    if (h < 13.5 || h >= 15) return;
    if (h === 13.5) o = b.open;
    hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++;
    const atr = scoreAt(s.atrD, i) ?? NaN, move = b.close - o;
    if (h !== 14.75 || n !== 6 || !(atr > 0) || !(Math.abs(move) >= +p.k * atr)) return;
    const side: Side = move > 0 ? -1 : 1;
    out.push({ i, side, stop: side < 0 ? hi + 0.05 * atr : lo - 0.05 * atr, rr: +p.rr });
  });
  return out;
}

const h: Hypothesis = {
  id: "ny-1500-fade",
  hypothesis: "A 13:30→15:00 UTC move of at least k daily ATR (the US data spike) overshoots, so fading it at the 15:00 UTC (10:00 ET) close pays before 20:00 UTC.",
  grid: { k: [0.3, 0.5, 0.7], rr: [1, 1.5, 2] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
