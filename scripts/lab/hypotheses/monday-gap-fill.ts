import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { type ExpSig, expShape, hourOf, type Hypothesis, type Params, type Side } from "../engine";

const FROM = 0, TO = 0.25;
/** At the close of Monday's 00:00 UTC bar: at least g daily ATR from Friday's last close → toward it; stop s × the gap beyond the entry, target Friday's close. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [];
  let fri = NaN;
  m15.forEach((b, i) => {
    const wd = b.time.getUTCDay();
    if (wd === 5) { fri = b.close; return; }
    if (wd !== 1 || hourOf(b) !== 0 || !Number.isFinite(fri)) return;
    const gap = b.close - fri, atr = scoreAt(s.atrD, i) ?? NaN;
    fri = NaN;
    if (!(atr > 0) || !(Math.abs(gap) >= +p.g * atr)) return;
    const side: Side = gap > 0 ? -1 : 1;
    out.push({ i, side, stop: b.close - side * +p.s * Math.abs(gap), rr: 1 / +p.s });
  });
  return out;
}

const h: Hypothesis = {
  id: "monday-gap-fill",
  hypothesis: "When gold is still at least g daily ATR away from Friday's close at 00:15 UTC on Monday, it returns to Friday's close before 20:00 UTC more often than the stop pays for.",
  grid: { g: [0.1, 0.2, 0.3], s: [0.5, 1] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
