import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { dayOf, type ExpSig, expShape, hourOf, type Hypothesis, type Params, sgn, type Side } from "../engine";

const FROM = 1, TO = 5;
/** The 00:00–01:00 UTC range (4 bars); the first close beyond it 01:00–05:00 UTC with the daily and 4-hour trends decides the day; stop at its middle or far edge. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [];
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  m15.forEach((b, i) => {
    if (dayOf(b) !== day) { day = dayOf(b); hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = hourOf(b);
    if (h < 1) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; return; }
    if (done || h < FROM || h >= TO || n !== 4) return;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side || sgn(scoreAt(s.daily, i)) !== side || sgn(scoreAt(s.h4, i)) !== side) return;
    done = true;
    out.push({ i, side: side as Side, stop: p.stop === "mid" ? (hi + lo) / 2 : side > 0 ? lo : hi, rr: +p.rr });
  });
  return out;
}

const h: Hypothesis = {
  id: "shanghai-open-breakout",
  hypothesis: "The first 15-minute close beyond the 00:00–01:00 UTC (Shanghai open) range, 01:00–05:00 UTC with the daily and 4-hour trends, starts the day's move and reaches its target before 20:00 UTC.",
  grid: { rr: [1.5, 2, 3], stop: ["mid", "edge"] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
