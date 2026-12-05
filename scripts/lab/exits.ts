/**
 * Quant lab, exit management: the same entries, managed differently once filled. A hypothesis wraps the context so its
 * method's own fills (one open trade at a time, costs, the stop first inside a bar) walk with one of these:
 *   be       — the stop moves to the entry from the bar after one that reached +`at` R;
 *   partial  — `size` of the position is closed at +1R, the rest runs to the target with the original stop;
 *   trail    — from the bar after +1R, the stop trails the best price since entry by `k` × the 15-minute ATR(14),
 *              the target kept or dropped (`target`: keep | none);
 *   time     — flat after `hours` hours (or at the rule's own time exit, if sooner);
 *   target   — the target set to `rr` R.
 * A level reached inside a bar takes effect from the next bar, except the partial at 1R (a bar that reaches 1R without
 * touching the stop first). The random-entry baseline (engine nullMeans) still walks its entries with the plain exit.
 */
import { type Candle, atrSeries } from "../../src/lib/analysis/indicators";
import { type Ctx, H, type Params, type Side, type Sig, walk, type Walker } from "./engine";

const atrCache = new WeakMap<Candle[], number[]>();
const atr15 = (m: Candle[]) => { let a = atrCache.get(m); if (!a) { a = atrSeries(m).map((x) => x ?? NaN); atrCache.set(m, a); } return a; };

/** Walks with a stop that may move after each bar closes (`next` returns the new stop), plus an optional partial at 1R. */
function managed(m: Candle[], start: number, side: Side, price: number, risk: number, rr: number, exitAt: number,
  o: { target: boolean; next?: (stop: number, best: number, j: number) => number; partial?: number }): { gross: number; end: number } | null {
  let stop = price - side * risk, best = price, took = 0;
  const target = price + side * rr * risk, one = price + side * risk, rest = 1 - (o.partial ?? 0);
  const R = (px: number) => (side * (px - price)) / risk;
  for (let j = start; j < m.length; j++) {
    const b = m[j], left = took ? rest : 1;
    if (b.time.getTime() >= exitAt) return { gross: took + left * R(m[j - 1].close), end: j - 1 };
    if (side > 0 ? b.low <= stop : b.high >= stop) return { gross: took + left * R(side > 0 ? Math.min(stop, b.open) : Math.max(stop, b.open)), end: j };
    if (o.target && (side > 0 ? b.high >= target : b.low <= target)) return { gross: took + left * rr, end: j };
    if (o.partial && !took && (side > 0 ? b.high >= one : b.low <= one)) took = o.partial; // 1R × the closed share
    best = side > 0 ? Math.max(best, b.high) : Math.min(best, b.low);
    if (o.next) stop = o.next(stop, best, j);
  }
  return null;
}

/** The walker of an exit variant; null for the ones that only change the signal (time, target). */
function walkerOf(m: Candle[], p: Params): Walker | null {
  if (p.exit === "be") return (_m, s, side, px, risk, rr, ex) => managed(m, s, side, px, risk, rr, ex, {
    target: true, next: (stop, best) => (side * (best - px) >= +p.at * risk ? (side > 0 ? Math.max(stop, px) : Math.min(stop, px)) : stop),
  });
  if (p.exit === "partial") return (_m, s, side, px, risk, rr, ex) => managed(m, s, side, px, risk, rr, ex, { target: true, partial: +p.size });
  if (p.exit === "trail") {
    const a = atr15(m);
    return (_m, s, side, px, risk, rr, ex) => managed(m, s, side, px, risk, rr, ex, {
      target: p.target === "keep",
      next: (stop, best, j) => { if (side * (best - px) < risk || !(a[j] > 0)) return stop; const t = best - side * +p.k * a[j]; return side > 0 ? Math.max(stop, t) : Math.min(stop, t); },
    });
  }
  return null;
}

/** The context whose fills use exit variant `p` (p.exit plus its own parameters). */
export function withExit(ctx: Ctx, p: Params): Ctx {
  const walker = walkerOf(ctx.m15, p) ?? walk;
  const adjust = (s: Sig): Sig => {
    if (p.exit === "target") return { ...s, rr: +p.rr };
    if (p.exit === "time") return { ...s, exitAt: Math.min(s.exitAt, ctx.m15[s.i].time.getTime() + 15 * 6e4 + +p.hours * H) };
    return s;
  };
  return { ...ctx, fill: (sigs, mode) => ctx.fill(sigs.map(adjust), mode, walker) };
}
