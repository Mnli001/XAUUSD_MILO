import type { Candle } from "../analysis/indicators";
import { sessionOrders } from "../bot/ideas";
import { DEFAULT_PARAMS } from "../bot/strategy";
import { SESSION_RULES } from "./sessionRules";
import type { AsianScores } from "./setups";
import { expRuleOf, expTrades } from "./expRules";

/**
 * The quality filter (meta-labeling): a frozen L2 logistic model of P(the trade wins) from what is known at the signal
 * bar's close, trained by the quant lab on all 15 methods' 2019–2022 trades (scripts/lab/meta.ts, the pooled model)
 * and judged on 2023 → as core-sessions-pml (PASS) and exp-ny-orb-pml (WATCH). A signal it scores below the threshold
 * is skipped; the method still counts as holding that trade (as the lab: the filter acts after one-open-at-a-time).
 * The weights are scripts/lab/meta-export.ts --json "pooled"; tests/quality.test.ts checks this score against the lab's.
 * Features read closed bars and the last CLOSED daily / 4-hour scores and daily ATR (aligned like the lab's context),
 * and the method's own last 10 trades closed by their time exit. Gold's volatility as a share of its price has been
 * far above 2019–2022 since 2025, so the model now keeps fewer trades than it did out of sample (about a quarter of
 * the core's in 2026 against 86% in 2023–25).
 */
export const QUALITY = {
  methods: ["core-sessions", "exp-ny-orb", "exp-smc-ob", "exp-rsi-pullback", "london-orb", "asian-fade-london", "ny-1500-fade", "pdhl-breakout-h4", "inside-day-breakout", "monday-gap-fill", "nr7-breakout", "pweek-sweep", "overlap-ema-pullback", "late-trend-drift", "shanghai-open-breakout"],
  mu: [0.35996252696694625, 0.46173443900491773, 0.8044468256094294, 1.4062685571538374, 0.4487757835521014, 0.6577905384773075, 0.2790802765604794, -0.0013829624229306206, -0.5257601486541709, 0.21135815697830163, 0.2027859630324136, 0.20251808197160462, 0.17974819180283955, 0.20621465045042037, 0.2792974185905337, 0.4518440399018583, 0.6655626621736754, -0.016429529005128514, 0.05779772262671541, 0.10849182962764532, 0.048754353067238146, 0.17733726225555854, 0.07607822126975623, 0.022502009107956068, 0.05304045004018216, 0.1358156978301634, 0.01660862577015805, 0.019019555317439058, 0.031074203053844094, 0.06241628716849719, 0.09295472810072328, 0.013661934101259042, 0.08438253415483525],
  sd: [0.5768318283484527, 0.4862827491478973, 0.3966259325565429, 0.25018712376243935, 0.3293074116563029, 0.39316667015256934, 0.1657359249799204, 0.669775201571713, 0.5243810950650745, 0.4082718291249561, 0.4020743914121295, 0.4018762352343577, 0.38397757661933224, 0.6924310733695136, 0.712260950076855, 0.8771101963579716, 1.1825931319188152, 0.40124587054683325, 0.0348154961580484, 0.31100056677069793, 0.21535404831169008, 0.38195386851198276, 0.265123227043934, 0.1483093681938539, 0.2241141688954841, 0.3425927524818153, 0.12779976259831316, 0.13659360099568074, 0.17351828998239452, 0.24191009541686936, 0.2903689835785599, 0.11608309807147639, 0.2779606484458499],
  w: [0.007782386273280356, 0.017856830473503046, 0.03299862727377811, -0.1231766213014315, 0.027374551943564633, -0.021810571541673505, 0.010103633074932759, -0.09117937427209793, -0.10478806135504354, 0.04996335016469986, -0.04170247571208505, -0.0007160075660550915, -0.005455225442393074, -0.00994383168556294, -0.034119494767312554, 0.01301857121440761, -0.012867620457656919, -0.006872676805260531, -0.17673727060997804, 0.020817976833052993, -0.03438878769383507, -0.020149276666938644, -0.027217420294604222, -0.012854343251179862, 0.014495610626411474, -0.04740531687754386, 0.03315575210844882, 0.060971577031985545, 0.004249615159927565, -0.03241363207823017, 0.026172633184508718, -0.0022689051904442852, -0.07209975216544146],
  b: -0.3712084996562554,
  threshold: 0.42448070854590997, // keeps 45% of the 2019–2022 trades (λ 100)
};
export type QualityMethod = "core-sessions" | "exp-ny-orb";
/** The setups (core rules and 🧪 methods) the filter is on: the lab's PASS / WATCH variants. */
export const QUALITY_ON: readonly QualityMethod[] = ["core-sessions", "exp-ny-orb"];

const M15 = 15 * 6e4, H = 36e5;
/** Costs in $ a trade as the lab charges them ($0.30 spread, $0.05 slippage in and out), and the spread alone. */
const COST = 0.4, SPREAD = 0.3;
type Score = number | null;
type Arr = (Score | undefined)[];
const arr = (x: AsianScores[keyof AsianScores]): Arr => (Array.isArray(x) ? x : []);
const dayOf = (b: Candle) => b.time.toISOString().slice(0, 10);

/** The lab's walk (scripts/lab/engine.ts): the stop first inside a bar (a gap past it fills at the open), then the target, else the last close before `exitAt`. Null while open. */
export function walk(m: Candle[], start: number, side: 1 | -1, price: number, risk: number, rr: number, exitAt: number): { gross: number; end: number } | null {
  const stop = price - side * risk, target = price + side * rr * risk;
  for (let j = start; j < m.length; j++) {
    const b = m[j];
    if (b.time.getTime() >= exitAt) return { gross: (side * (m[j - 1].close - price)) / risk, end: j - 1 };
    if (side > 0 ? b.low <= stop : b.high >= stop) return { gross: (side * ((side > 0 ? Math.min(stop, b.open) : Math.max(stop, b.open)) - price)) / risk, end: j };
    if (side > 0 ? b.high >= target : b.low <= target) return { gross: rr, end: j };
  }
  return null;
}

type DayInfo = { pdh: number[]; pdl: number[]; wkOpen: number[]; c5: number[]; dHi: number[]; dLo: number[] };
const dayCache = new WeakMap<Candle[], DayInfo>();
/** Per bar, from closed bars only: yesterday's high / low, this week's open (weeks start Sunday UTC), the close 5 sessions back, today's high / low so far. */
function dayInfo(m: Candle[]): DayInfo {
  const hit = dayCache.get(m);
  if (hit) return hit;
  const n = m.length, r: DayInfo = { pdh: new Array(n), pdl: new Array(n), wkOpen: new Array(n), c5: new Array(n), dHi: new Array(n), dLo: new Array(n) };
  let day = "", hi = NaN, lo = NaN, pdh = NaN, pdl = NaN, wk = NaN, wkOpen = NaN;
  const closes: number[] = [];
  for (let i = 0; i < n; i++) {
    const b = m[i], d = dayOf(b);
    if (d !== day) { if (day) { pdh = hi; pdl = lo; closes.push(m[i - 1].close); } day = d; hi = b.high; lo = b.low; }
    else { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); }
    const dn = Math.floor(b.time.getTime() / 864e5), ws = dn - ((dn + 4) % 7);
    if (ws !== wk) { wk = ws; wkOpen = b.open; }
    r.pdh[i] = pdh; r.pdl[i] = pdl; r.wkOpen[i] = wkOpen; r.c5[i] = closes.length >= 5 ? closes[closes.length - 5] : NaN; r.dHi[i] = hi; r.dLo[i] = lo;
  }
  dayCache.set(m, r);
  return r;
}

const rankCache = new WeakMap<object, number[]>();
/** The daily ATR's percentile among the last 100 closed daily values (it changes once a day). */
function atrRanks(atrD: Arr): number[] {
  const hit = rankCache.get(atrD);
  if (hit) return hit;
  const hist: number[] = [], out = new Array<number>(atrD.length);
  for (let i = 0; i < atrD.length; i++) {
    const a = atrD[i] ?? NaN;
    if (Number.isFinite(a) && a !== (atrD[i - 1] ?? NaN)) { hist.push(a); if (hist.length > 100) hist.shift(); }
    out[i] = Number.isFinite(a) && hist.length ? hist.filter((x) => x <= a).length / hist.length : NaN;
  }
  rankCache.set(atrD, out);
  return out;
}

/** A signal to score: its bar, side and risk ($, entry to stop). A past trade: its R after costs and its time exit. */
export type QSignal = { i: number; side: 1 | -1; risk: number };
export type QPast = { r: number; exit: number };
/**
 * The feature row of a signal (the order of scripts/lab/meta.ts FEATURES). `prev`: the method's earlier trades in
 * entry order; only those past their time exit at the signal bar's close count, the last 10 of them.
 */
export function qualityRow(m: Candle[], s: AsianScores, sig: QSignal, prev: readonly QPast[]): number[] {
  const atrD = arr(s.atrD), di = dayInfo(m), ranks = atrRanks(atrD);
  const i = sig.i, b = m[i], c = b.close, atr = atrD[i] ?? NaN, sd = sig.side, d = arr(s.daily)[i] ?? 0, f = arr(s.h4)[i] ?? 0;
  const h = b.time.getUTCHours() + b.time.getUTCMinutes() / 60 + 0.25, wd = b.time.getUTCDay(), t0 = b.time.getTime() + M15;
  const closed = prev.filter((p) => p.exit <= t0).slice(-10);
  return [
    (sd * d) / 100, (sd * f) / 100, Math.sign(d) !== 0 && Math.sign(d) === Math.sign(f) ? 1 : 0, (100 * atr) / c, ranks[i],
    (di.dHi[i] - di.dLo[i]) / atr, sig.risk / atr, Math.sin((2 * Math.PI * h) / 24), Math.cos((2 * Math.PI * h) / 24),
    wd === 2 ? 1 : 0, wd === 3 ? 1 : 0, wd === 4 ? 1 : 0, wd === 5 ? 1 : 0,
    (sd * (c - di.pdh[i])) / atr, (sd * (c - di.pdl[i])) / atr, (sd * (c - di.wkOpen[i])) / atr, (sd * (c - di.c5[i])) / atr,
    closed.length ? closed.reduce((a, p) => a + p.r, 0) / closed.length : 0, SPREAD / sig.risk,
  ];
}

/** P(win) of a feature row for a method: the row plus the method one-hot (the core is the baseline), standardised, missing values at the mean. */
export function qualityScore(row: readonly number[], method: string, md: Pick<typeof QUALITY, "methods" | "mu" | "sd" | "w" | "b"> = QUALITY): number {
  const x = [...row, ...md.methods.slice(1).map((id) => (id === method ? 1 : 0))];
  let z = md.b;
  for (let j = 0; j < md.w.length; j++) { const v = (x[j] - md.mu[j]) / md.sd[j]; z += md.w[j] * (Number.isFinite(v) ? v : 0); }
  return 1 / (1 + Math.exp(-z));
}

type QTrade = QSignal & QPast & { at: number; closed: boolean; id: string };
/** The core's trades as the lab fills them (scripts/lab/hypotheses/core-sessions.ts): each rule's orders at the next bar's open, one at a time per rule. */
function coreTrades(m: Candle[], s: AsianScores, news: Date[]): QTrade[] {
  const atr = arr(s.atrD).map((x) => x ?? NaN);
  return SESSION_RULES.flatMap((rule) => {
    const orders = sessionOrders(m, rule, { news, params: { ...DEFAULT_PARAMS, maxTradesPerDay: 1 }, trend: arr(s.daily) as Score[], confirm: arr(s.h4) as Score[], atr, onNews: "skip" });
    const out: QTrade[] = [];
    let busy = -1;
    orders.forEach((o, i) => {
      if (!o) return;
      const k = i + 1, side = o.side === "BUY" ? 1 : -1, exit = m[i].time.getTime() + M15 * (1 + (o.maxBars ?? 0));
      // the signal is scored as soon as its bar closes, before the entry bar exists
      if (k >= m.length) { out.push({ i, side, risk: o.stopDist, r: NaN, exit, at: m[i].time.getTime() + M15, closed: false, id: rule.id }); return; }
      if (k <= busy || m[k].time.getTime() - m[i].time.getTime() > 2 * H || m[k].time.getTime() >= exit) return;
      const w = walk(m, k, side, m[k].open, o.stopDist, o.targetDist / o.stopDist, exit);
      if (w) busy = w.end;
      else busy = Infinity;
      out.push({ i, side, risk: o.stopDist, r: w ? w.gross - COST / o.stopDist : NaN, exit, at: m[k].time.getTime(), closed: !!w, id: rule.id });
    });
    return out;
  }).sort((a, b) => a.at - b.at);
}

/** A 🧪 method's trades as the live rule takes them (expTrades), with the lab's R after costs. */
function expQTrades(id: QualityMethod, m: Candle[], s: AsianScores, news: Date[], now: number): QTrade[] {
  return expTrades(expRuleOf(id)!, m, s, news, now).map((x) => {
    const risk = x.side * (x.entry - x.stop), w = x.end ? walk(m, x.i + 1, x.side, x.entry, risk, x.rr, x.exitAt.getTime()) : null;
    return { i: x.i, side: x.side, risk, r: w ? w.gross - COST / risk : NaN, exit: x.exitAt.getTime(), at: x.at.getTime(), closed: !!w, id };
  });
}

/** A skipped signal: its rule (a core session rule or the 🧪 method's id) and its bar's close time (ms); two core rules can fire on one bar. */
export const skipKey = (rule: string, closeMs: number) => `${rule}@${closeMs}`;
/**
 * The signals of `method` on these bars that the quality filter skips (skipKey). Scores every
 * signal the method takes, from its trades closed before it; give it enough history for the features (about 100
 * trading days of 15-minute bars: the daily ATR's rank reads 100 days).
 */
export function qualitySkips(method: QualityMethod, m: Candle[], s: AsianScores, news: Date[], now = Infinity): Set<string> {
  const trades = method === "core-sessions" ? coreTrades(m, s, news) : expQTrades(method, m, s, news, now);
  const out = new Set<string>(), past = trades.filter((t) => t.closed);
  for (const t of trades) {
    const prev = past.filter((p) => p.at < t.at);
    if (qualityScore(qualityRow(m, s, t, prev), method) < QUALITY.threshold) out.add(skipKey(t.id, m[t.i].time.getTime() + M15));
  }
  return out;
}
export const QUALITY_BARS = 15_000; // about 150 trading days of 15-minute bars
