import type { Candle } from "../../../src/lib/analysis/indicators";
import { type AsianScores, scoreAt } from "../../../src/lib/setup/setups";
import { dayOf, type ExpSig, expShape, hourOf, type Hypothesis, type Params } from "../engine";

const FROM = 7, TO = 10;
/** Asian range 00:00–07:00 UTC (≥ 20 bars). 07:00–10:00 UTC, once price has poked past an edge (by poke × daily ATR) a close back inside fades it; stop beyond the poke's extreme. */
export function signals(m15: Candle[], s: AsianScores, p: Params): ExpSig[] {
  const out: ExpSig[] = [];
  let day = "", aHi = -Infinity, aLo = Infinity, n = 0, sHi = -Infinity, sLo = Infinity, done = false;
  m15.forEach((b, i) => {
    if (dayOf(b) !== day) { day = dayOf(b); aHi = -Infinity; aLo = Infinity; n = 0; sHi = -Infinity; sLo = Infinity; done = false; }
    const h = hourOf(b);
    if (h < 7) { aHi = Math.max(aHi, b.high); aLo = Math.min(aLo, b.low); n++; return; }
    if (done || h >= TO || n < 20) return;
    sHi = Math.max(sHi, b.high); sLo = Math.min(sLo, b.low);
    const atr = scoreAt(s.atrD, i) ?? NaN, d = scoreAt(s.daily, i), poke = +p.poke * atr;
    if (!(atr > 0) || (p.weak === "weak" && !(d !== null && Math.abs(d) < 35))) return;
    const inside = b.close < aHi && b.close > aLo;
    if (inside && sHi > aHi + poke) { done = true; out.push({ i, side: -1, stop: sHi + 0.02 * atr, rr: +p.rr }); }
    else if (inside && sLo < aLo - poke) { done = true; out.push({ i, side: 1, stop: sLo - 0.02 * atr, rr: +p.rr }); }
  });
  return out;
}

const h: Hypothesis = {
  id: "asian-fade-london",
  hypothesis: "When London (07:00–10:00 UTC) pokes beyond the Asian 00:00–07:00 UTC range and a 15-minute bar closes back inside, the breakout was false and fading it pays.",
  grid: { rr: [1, 1.5, 2], weak: ["any", "weak"], poke: [0, 0.05] },
  trades: (ctx, p) => ctx.fill(expShape(ctx, signals(ctx.m15, ctx.scores, p), FROM, TO), "close"),
};
export default h;
