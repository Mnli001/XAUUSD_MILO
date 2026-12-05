import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { dayOf, type ExpSig, expShape, hourOf, type Hypothesis, type Params, sgn, type Side } from "../engine";

const FROM = 7, TO = 17;
const weekday = (b: Candle) => b.time.getUTCDay() >= 1 && b.time.getUTCDay() <= 5;
/** Yesterday = the last full UTC weekday (Sunday's evening bars are not a day). The first close beyond its high/low 07:00–17:00 UTC with the 4-hour trend; stop k daily ATR. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [];
  let day = "", cH = -Infinity, cL = Infinity, pH = NaN, pL = NaN, done = false;
  m15.forEach((b, i) => {
    if (!weekday(b)) return;
    if (dayOf(b) !== day) { day = dayOf(b); if (cH > -Infinity) { pH = cH; pL = cL; } cH = -Infinity; cL = Infinity; done = false; }
    cH = Math.max(cH, b.high); cL = Math.min(cL, b.low);
    const h = hourOf(b), atr = scoreAt(s.atrD, i) ?? NaN;
    if (done || h < FROM || h >= TO || !Number.isFinite(pH) || !(atr > 0)) return;
    const side = b.close > pH ? 1 : b.close < pL ? -1 : 0;
    if (!side || sgn(scoreAt(s.h4, i)) !== side) return;
    done = true;
    out.push({ i, side: side as Side, stop: b.close - side * +p.k * atr, rr: +p.rr });
  });
  return out;
}

const h: Hypothesis = {
  id: "pdhl-breakout-h4",
  hypothesis: "The first 15-minute close beyond the previous UTC day's high or low, 07:00–17:00 UTC in the 4-hour trend's direction, continues far enough to pay.",
  grid: { k: [0.15, 0.25, 0.35], rr: [1.5, 2, 3] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
