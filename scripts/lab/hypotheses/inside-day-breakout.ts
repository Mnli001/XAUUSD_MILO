import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { dayOf, type ExpSig, expShape, hourOf, type Hypothesis, type Params, sgn, type Side } from "../engine";

const FROM = 7, TO = 17;
const weekday = (b: Candle) => b.time.getUTCDay() >= 1 && b.time.getUTCDay() <= 5;
/** After an inside day (the last full UTC weekday inside the one before), the first close beyond it 07:00–17:00 UTC (with the daily trend when trend = "daily"); stop at its middle. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [], days: { h: number; l: number }[] = [];
  let day = "", cH = -Infinity, cL = Infinity, done = false;
  m15.forEach((b, i) => {
    if (!weekday(b)) return;
    if (dayOf(b) !== day) { day = dayOf(b); if (cH > -Infinity) days.push({ h: cH, l: cL }); cH = -Infinity; cL = Infinity; done = false; }
    cH = Math.max(cH, b.high); cL = Math.min(cL, b.low);
    const h = hourOf(b), y = days.at(-1), y2 = days.at(-2);
    if (done || h < FROM || h >= TO || !y || !y2 || !(y.h <= y2.h && y.l >= y2.l)) return;
    const side = b.close > y.h ? 1 : b.close < y.l ? -1 : 0;
    if (!side || (p.trend === "daily" && sgn(scoreAt(s.daily, i)) !== side)) return;
    done = true;
    out.push({ i, side: side as Side, stop: (y.h + y.l) / 2, rr: +p.rr });
  });
  return out;
}

const h: Hypothesis = {
  id: "inside-day-breakout",
  hypothesis: "After an inside day, the first 15-minute close beyond that day's high or low (07:00–17:00 UTC) starts a range expansion that reaches its target before the stop at the inside day's middle.",
  grid: { rr: [1, 1.5, 2], trend: ["none", "daily"] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
