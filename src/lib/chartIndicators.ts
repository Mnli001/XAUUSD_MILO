/**
 * Indicators the chart can lay over the candles or under them in a pane of their own, worked out from the bars it
 * already holds. Pure: the chart (components/CandleChart.tsx) draws them.
 */
import { ema, rsi } from "./analysis/indicators";

type Bar = { high: number; low: number; close: number };
type Ohlc = { time: number; open: number; high: number; low: number; close: number };

/** Simple moving average; NaN until there are `n` values. */
export function sma(values: readonly number[], n: number): number[] {
  const out = new Array<number>(values.length).fill(NaN);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

/** Bollinger bands: the SMA and `k` standard deviations (of the same closes) either side. */
export function bollinger(closes: readonly number[], n = 20, k = 2) {
  const mid = sma(closes, n);
  const upper = mid.map(() => NaN), lower = mid.map(() => NaN);
  for (let i = n - 1; i < closes.length; i++) {
    let v = 0;
    for (let j = i - n + 1; j <= i; j++) v += (closes[j] - mid[i]) ** 2;
    const sd = Math.sqrt(v / n);
    upper[i] = mid[i] + k * sd;
    lower[i] = mid[i] - k * sd;
  }
  return { mid, upper, lower };
}

/** MACD 12/26/9: the line (fast EMA less slow), its signal (EMA of the line) and the histogram between them. */
export function macd(closes: readonly number[], fast = 12, slow = 26, sig = 9) {
  const f = ema([...closes], fast), s = ema([...closes], slow);
  const line = closes.map((_, i) => f[i] - s[i]);
  const start = line.findIndex((v) => !Number.isNaN(v));
  const signal = line.map(() => NaN);
  if (start >= 0) {
    const e = ema(line.slice(start), sig);
    for (let i = start; i < line.length; i++) signal[i] = e[i - start];
  }
  return { line, signal, hist: line.map((v, i) => v - signal[i]) };
}

/** Stochastic %K (where the close sits in the last `n` bars' range, 0–100) and %D (its `d`-bar average). */
export function stochastic(bars: readonly Bar[], n = 14, d = 3) {
  const k = bars.map((b, i) => {
    if (i < n - 1) return NaN;
    let hi = -Infinity, lo = Infinity;
    for (let j = i - n + 1; j <= i; j++) { hi = Math.max(hi, bars[j].high); lo = Math.min(lo, bars[j].low); }
    return hi === lo ? 50 : ((b.close - lo) / (hi - lo)) * 100;
  });
  const first = k.findIndex((v) => !Number.isNaN(v));
  const dd = k.map(() => NaN);
  if (first >= 0) sma(k.slice(first), d).forEach((v, i) => { dd[first + i] = v; });
  return { k, d: dd };
}

/** Average true range as a line (Wilder smoothing). */
export function atrLine(bars: readonly Bar[], n = 14): number[] {
  const out = new Array<number>(bars.length).fill(NaN);
  if (bars.length <= n) return out;
  const tr = (i: number) => i === 0 ? bars[0].high - bars[0].low
    : Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
  let a = 0;
  for (let i = 1; i <= n; i++) a += tr(i);
  a /= n;
  out[n] = a;
  for (let i = n + 1; i < bars.length; i++) { a = (a * (n - 1) + tr(i)) / n; out[i] = a; }
  return out;
}

/** Heikin Ashi bars: each close the bar's average, each open halfway along the previous Heikin Ashi bar. */
export function heikinAshi(rows: readonly Ohlc[]): Ohlc[] {
  const out: Ohlc[] = [];
  rows.forEach((r, i) => {
    const close = (r.open + r.high + r.low + r.close) / 4;
    const open = i === 0 ? (r.open + r.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({ time: r.time, open, close, high: Math.max(r.high, open, close), low: Math.min(r.low, open, close) });
  });
  return out;
}

export { rsi };

/** The indicators on offer: over the candles, or in a pane under them. `on` says which a new chart shows (none: a
 * clean chart, the member adds what they use). */
export const INDICATORS = [
  { id: "ema20", name: "EMA 20", pane: false, on: false },
  { id: "ema50", name: "EMA 50", pane: false, on: false },
  { id: "ema200", name: "EMA 200", pane: false, on: false },
  { id: "sma20", name: "SMA 20", pane: false, on: false },
  { id: "sma50", name: "SMA 50", pane: false, on: false },
  { id: "bb", name: "Bollinger Bands (20, 2)", pane: false, on: false },
  { id: "rsi", name: "RSI (14)", pane: true, on: false },
  { id: "macd", name: "MACD (12, 26, 9)", pane: true, on: false },
  { id: "stoch", name: "Stochastic (14, 3)", pane: true, on: false },
  { id: "atr", name: "ATR (14)", pane: true, on: false },
] as const;
export type IndicatorId = (typeof INDICATORS)[number]["id"];

/** The saved choice of indicators; anything unreadable gives the defaults. */
export function parseIndicators(raw: string | null): IndicatorId[] {
  const ids = INDICATORS.map((x) => x.id) as readonly string[];
  try {
    const v = JSON.parse(raw ?? "");
    if (Array.isArray(v)) return v.filter((x): x is IndicatorId => typeof x === "string" && ids.includes(x));
  } catch { /* fall through */ }
  return INDICATORS.filter((x) => x.on).map((x) => x.id);
}

export const CHART_TYPES = ["candles", "hollow", "bars", "line", "area", "heikin"] as const;
export type ChartType = (typeof CHART_TYPES)[number];
export const isChartType = (x: unknown): x is ChartType => typeof x === "string" && (CHART_TYPES as readonly string[]).includes(x);
