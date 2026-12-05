import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { dayOf, type ExpSig, expShape, hourOf, type Hypothesis, type Params } from "../engine";

const FROM = 7, TO = 18;
const weekday = (b: Candle) => b.time.getUTCDay() >= 1 && b.time.getUTCDay() <= 5;
/** Last week = the previous Monday–Friday (UTC). 07:00–18:00 UTC, a bar past its high/low (by poke × daily ATR) that closes back inside fades it; stop 0.02 ATR beyond today's extreme. One a day. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [];
  let wk = -1, cH = -Infinity, cL = Infinity, wH = NaN, wL = NaN, day = "", dH = -Infinity, dL = Infinity, done = false;
  m15.forEach((b, i) => {
    if (!weekday(b)) return;
    const t = b.time.getTime(), monday = Math.floor((t - (b.time.getUTCDay() - 1) * 864e5) / 864e5);
    if (monday !== wk) { wk = monday; if (cH > -Infinity) { wH = cH; wL = cL; } cH = -Infinity; cL = Infinity; }
    if (dayOf(b) !== day) { day = dayOf(b); dH = -Infinity; dL = Infinity; done = false; }
    cH = Math.max(cH, b.high); cL = Math.min(cL, b.low); dH = Math.max(dH, b.high); dL = Math.min(dL, b.low);
    const h = hourOf(b), atr = scoreAt(s.atrD, i) ?? NaN;
    if (done || h < FROM || h >= TO || !Number.isFinite(wH) || !(atr > 0)) return;
    const poke = +p.poke * atr;
    if (b.high > wH + poke && b.close < wH) { done = true; out.push({ i, side: -1, stop: dH + 0.02 * atr, rr: +p.rr }); }
    else if (b.low < wL - poke && b.close > wL) { done = true; out.push({ i, side: 1, stop: dL - 0.02 * atr, rr: +p.rr }); }
  });
  return out;
}

const h: Hypothesis = {
  id: "pweek-sweep",
  hypothesis: "When price runs beyond last week's high or low and the same 15-minute bar closes back inside (07:00–18:00 UTC), the sweep fails and price reverses far enough to pay.",
  grid: { rr: [1, 2, 3], poke: [0, 0.1] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
