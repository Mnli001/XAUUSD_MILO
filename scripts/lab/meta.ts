/**
 * Quant lab, meta-labeling: a filter on a method's own trades that predicts P(the trade wins, R > 0) from what is known
 * at the signal bar's close, so a "<id>-ml" hypothesis is the method's trades with the low-probability ones dropped.
 * The procedure is fixed here and runs inside the hypothesis, so the lab's critic, Monte Carlo, red flags and ledger
 * apply unchanged (docs/RESEARCH_RULES.md):
 *   1. features of every trade (no look-ahead: closed bars, the last CLOSED daily / 4-hour inputs, closed trades only);
 *   2. L2 logistic regression; λ from {1, 10, 100} by purged walk-forward CV inside 2019–2022 (train on the years before,
 *      test on 2020, 2021, 2022; a training trade must have reached its time exit before the test year starts);
 *   3. keep share q from {0.40, 0.45 … 1.00} on the out-of-fold probabilities by max expectancy × √trades;
 *   4. the model refit on all of 2019–2022, the threshold the probability that keeps share q of its in-sample trades;
 *      frozen, then applied to every trade (2023 → is never seen by any step).
 * The filter only drops trades the method took (it acts after the one-open-trade rule), so live it is a check on the
 * method's own signal. The export (frozen means, scales, weights, threshold) is plain numbers: `frozen()`.
 * News days are not a feature: the broker export has no release times.
 */
import { qualityRow } from "../../src/lib/setup/quality";
import type { Ctx, LabTrade } from "./engine";
import { IS_FROM, OOS_FROM } from "./lib";

export const FEATURES = [
  "dTrend", "h4Trend", "agree", "atrPct", "atrRank", "rangeAtr", "stopAtr", "hourSin", "hourCos",
  "tue", "wed", "thu", "fri", "pdhAtr", "pdlAtr", "wkOpenAtr", "ret5Atr", "roll10", "spreadStop",
] as const;
const LAMBDAS = [1, 10, 100], KEEP = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1];
const CV_YEARS = [2020, 2021, 2022];

/** Time the trade is certainly closed: its time exit. */
export const exitOf = (ctx: Ctx, t: LabTrade) => ctx.m15[t.i].time.getTime() + t.hold;

/** The feature row of each trade (trades in time order), each from what was known at its signal bar's close (src/lib/setup/quality.ts qualityRow, which the live filter uses). */
export function featureRows(ctx: Ctx, trades: readonly LabTrade[]): number[][] {
  const past = trades.map((t) => ({ r: t.r, exit: exitOf(ctx, t) }));
  return trades.map((t, k) => qualityRow(ctx.m15, ctx.scores, t, past.slice(0, k)));
}

// ---- L2 logistic regression (Newton / IRLS), dependency-free ----

export type Model = { mu: number[]; sd: number[]; w: number[]; b: number };
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
/** P(win) of one raw feature row: missing values sit at the training mean. */
export function score(md: Model, x: readonly number[]): number {
  let z = md.b;
  for (let j = 0; j < md.w.length; j++) { const v = (x[j] - md.mu[j]) / md.sd[j]; z += md.w[j] * (Number.isFinite(v) ? v : 0); }
  return sigmoid(z);
}

function solve(A: number[][], g: number[]): number[] {
  const n = g.length, M = A.map((row, i) => [...row, g[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) { if (r === c || M[c][c] === 0) continue; const k = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]; }
  }
  return M.map((row, i) => (row[i] === 0 ? 0 : row[n] / row[i]));
}

/** Fits on raw rows: standardised with these rows' means and scales, intercept not penalised. */
export function fit(X: readonly number[][], y: readonly number[], lambda: number): Model {
  const d = X[0]?.length ?? 0, n = X.length;
  const mu = Array.from({ length: d }, (_, j) => { const v = X.map((r) => r[j]).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; });
  const sd = Array.from({ length: d }, (_, j) => { const v = X.map((r) => r[j]).filter(Number.isFinite); const s = v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mu[j]) ** 2, 0) / v.length) : 0; return s > 1e-9 ? s : 1; });
  const Z = X.map((r) => [...r.map((v, j) => { const z = (v - mu[j]) / sd[j]; return Number.isFinite(z) ? z : 0; }), 1]);
  let w = new Array<number>(d + 1).fill(0);
  for (let it = 0; it < 50; it++) {
    const H = Array.from({ length: d + 1 }, (_, a) => Array.from({ length: d + 1 }, (_, b) => (a === b && a < d ? lambda : 0)));
    const g = w.map((v, j) => (j < d ? -lambda * v : 0));
    for (let k = 0; k < n; k++) {
      const z = Z[k], p = sigmoid(z.reduce((a, v, j) => a + v * w[j], 0)), q = p * (1 - p), e = y[k] - p;
      for (let a = 0; a <= d; a++) { g[a] += e * z[a]; for (let b = 0; b <= d; b++) H[a][b] += q * z[a] * z[b]; }
    }
    const step = solve(H, g);
    w = w.map((v, j) => v + step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-8) break;
  }
  return { mu, sd, w: w.slice(0, d), b: w[d] };
}

const logLoss = (p: number[], y: number[]) => -p.reduce((a, q, k) => a + (y[k] ? Math.log(Math.max(q, 1e-9)) : Math.log(Math.max(1 - q, 1e-9))), 0) / Math.max(1, p.length);
const quantile = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)))]; };

export type Frozen = Model & { lambda: number; keep: number; threshold: number; features: readonly string[]; isTrades: number; oof: { n: number; exp: number; keptN: number; keptExp: number } };
/**
 * Steps 2–4 above on rows with the trades' entry times, time exits and R. Only rows entered before 2023 are read.
 * `extra` adds columns (the pooled model's method one-hot).
 */
export function train(rows: { x: number[]; at: number; exit: number; r: number }[], names: readonly string[] = FEATURES): Frozen {
  const is = rows.filter((t) => t.at >= IS_FROM && t.at < OOS_FROM);
  const y = (ts: typeof is) => ts.map((t) => (t.r > 0 ? 1 : 0));
  // Purged walk-forward folds: train on trades closed before the test year, test on that year.
  const folds = CV_YEARS.map((yr) => { const a = Date.UTC(yr, 0, 1), b = Date.UTC(yr + 1, 0, 1); return { train: is.filter((t) => t.exit <= a), test: is.filter((t) => t.at >= a && t.at < b) }; })
    .filter((f) => f.train.length >= 20 && f.test.length > 0);
  const oofOf = (lambda: number) => folds.flatMap((f) => { const md = fit(f.train.map((t) => t.x), y(f.train), lambda); return f.test.map((t) => ({ p: score(md, t.x), r: t.r })); });
  let lambda = LAMBDAS[1], best = Infinity;
  for (const l of LAMBDAS) { const o = oofOf(l); const ll = logLoss(o.map((v) => v.p), o.map((v) => (v.r > 0 ? 1 : 0))); if (ll < best) { best = ll; lambda = l; } }
  const oof = oofOf(lambda);
  // Keep share by expectancy × √trades on the out-of-fold probabilities (at least 40% kept).
  let keep = 1, bestScore = -Infinity, keptN = oof.length, keptExp = 0;
  for (const q of KEEP) {
    if (!oof.length) break;
    const thr = q >= 1 ? -Infinity : quantile(oof.map((v) => v.p), 1 - q), kept = oof.filter((v) => v.p >= thr);
    const exp = kept.reduce((a, v) => a + v.r, 0) / Math.max(1, kept.length), s = exp * Math.sqrt(kept.length);
    if (kept.length && s > bestScore + 1e-12) { bestScore = s; keep = q; keptN = kept.length; keptExp = exp; }
  }
  const md = fit(is.map((t) => t.x), y(is), lambda);
  const threshold = keep >= 1 ? 0 : quantile(is.map((t) => score(md, t.x)), 1 - keep);
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  return { ...md, lambda, keep, threshold, features: names, isTrades: is.length, oof: { n: oof.length, exp: r(oof.reduce((a, v) => a + v.r, 0) / Math.max(1, oof.length)), keptN, keptExp: r(keptExp) } };
}

// ---- The two filters the -ml / -pml hypotheses use ----

const rowsOf = (ctx: Ctx, trades: readonly LabTrade[], extra: (t: LabTrade) => number[] = () => []) =>
  featureRows(ctx, trades).map((x, k) => ({ x: [...x, ...extra(trades[k])], at: trades[k].at, exit: exitOf(ctx, trades[k]), r: trades[k].r }));

const perMethod = new WeakMap<Ctx, Map<string, Frozen>>();
/** One method's own model: trained on its 2019–2022 trades in this context, then applied to all of them. */
export function metaFilter(ctx: Ctx, id: string, trades: LabTrade[]): LabTrade[] {
  const rows = rowsOf(ctx, trades);
  const cache = perMethod.get(ctx) ?? new Map<string, Frozen>();
  perMethod.set(ctx, cache);
  const md = cache.get(id) ?? train(rows);
  cache.set(id, md);
  return trades.filter((_, k) => score(md, rows[k].x) >= md.threshold);
}

/** Every method's trades in a context, keyed by id (set by hypotheses/pooled.ts, which knows the list). */
export type Methods = { id: string; trades: (ctx: Ctx) => LabTrade[] }[];
const pooledCache = new WeakMap<Ctx, { md: Frozen; ids: string[]; byId: Map<string, { trades: LabTrade[]; rows: number[][] }> }>();
/** The pooled model: all methods' 2019–2022 trades, with the method as a one-hot (the first method is the baseline). */
export function pooled(ctx: Ctx, methods: Methods) {
  const hit = pooledCache.get(ctx);
  if (hit) return hit;
  const ids = methods.map((x) => x.id), byId = new Map<string, { trades: LabTrade[]; rows: number[][] }>();
  const all: { x: number[]; at: number; exit: number; r: number }[] = [];
  for (const meth of methods) {
    const trades = meth.trades(ctx), oneHot = ids.slice(1).map((x) => (x === meth.id ? 1 : 0));
    const rows = rowsOf(ctx, trades, () => oneHot);
    byId.set(meth.id, { trades, rows: rows.map((r) => r.x) });
    all.push(...rows);
  }
  all.sort((a, b) => a.at - b.at);
  const md = train(all, [...FEATURES, ...ids.slice(1).map((x) => `is:${x}`)]);
  const res = { md, ids, byId };
  pooledCache.set(ctx, res);
  return res;
}
export function pooledFilter(ctx: Ctx, methods: Methods, id: string): LabTrade[] {
  const { md, byId } = pooled(ctx, methods), mine = byId.get(id)!;
  return mine.trades.filter((_, k) => score(md, mine.rows[k]) >= md.threshold);
}

/** The pooled model of this context (trained on the methods as they are) applied to other trades of method `id` (an exit variant's). */
export function pooledFilterOn(ctx: Ctx, methods: Methods, id: string, trades: LabTrade[]): LabTrade[] {
  const { md, ids } = pooled(ctx, methods), oneHot = ids.slice(1).map((x) => (x === id ? 1 : 0));
  const rows = featureRows(ctx, trades);
  return trades.filter((_, k) => score(md, [...rows[k], ...oneHot]) >= md.threshold);
}

/** The frozen per-method model as the lab trains it on the base context (for porting and the report). */
export const frozenOf = (ctx: Ctx, id: string, trades: LabTrade[]): Frozen => train(rowsOf(ctx, trades));
