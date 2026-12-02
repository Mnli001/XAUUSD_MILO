/* eslint-disable @typescript-eslint/no-explicit-any -- research grid parameters are loosely typed */
/**
 * Second-tier day-trader setups (1–3 signals / trading day in total) next to the live 3-session system. Broker candles
 * (JustMarkets M15 — no M5/M1 export exists), 2019–2022 in-sample vs 2023 → out-of-sample, spreads $0.30 / $0.50.
 * Machinery copied from scripts/range-regime-research.ts: daily / 4h scoreSeries aligned to CLOSED bars, daily ATR,
 * entry at the next bar's open ± spread, stop first inside a bar, gaps fill at the open, trades crossing an M15 hole
 * > 4 days dropped, $1,500 account with concurrent positions, base risk bisected to an equal max DD.
 * All setups: signal bars 07:00–18:00 UTC, flat 20:00 UTC, max 1 open position per setup, risk ≥ 0.05·dATR.
 *   1 ema-pull    H1 EMA50 side + slope → M15 bar touches EMA20 and closes back in trend → stop beyond pullback low
 *   2 orb         London 07:00 / NY 13:30 opening range (15 / 30 min), first 4h-trend-side close beyond it
 *   3 pdhl-retest close beyond yesterday's high/low, later bar retests the level and closes back beyond it, with trend
 *   4 vwap-reclaim session TWAP (no volume in the export) from 07:00 / 13:30, close crosses back in the H1 trend direction
 *   5 h1-pattern  H1 inside bar / NR4, M15 close beyond it within 2 h, with trend
 *   6 rsi-pull    |4h score| ≥ thr, M15 RSI(14) back above 40 (below 60) → with trend
 *   npx tsx scripts/daytrade-research.ts > daytrade.txt
 */
import { load } from "./broker-data";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, sizeFactor, type SessionRule } from "../src/lib/setup/sessionRules";

const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, WK = 7 * DAY, YR = 365.25 * DAY, CUT = Date.UTC(2023, 0, 1), HOLE = 4 * DAY;
const START = 1500, SPREADS = [0.3, 0.5], SEEDS = 500, MIN_N = 30, MIN_PD = 0.4, DD_TARGETS = [7.5, 11.1], SAME_DIR_MUL = 0.5;
const W0 = 7, W1 = 18;

// ───────────────────────────── data ─────────────────────────────
type Ctx = {
  m15: Candle[]; t: number[]; daily: (number | null)[]; four: (number | null)[]; atrD: number[]; pdh: number[]; pdl: number[];
  ema20: number[]; rsi: number[]; h1: Candle[]; h1t: number[]; h1c: number[]; h1dir: number[]; ib: boolean[]; nr4: boolean[];
};
let CTX: Ctx, T0 = 0, T1 = 0;
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const hourOf = (ms: number) => (ms % DAY) / H;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const monthKey = (ms: number) => new Date(ms).toISOString().slice(0, 7);
const d0Of = (ms: number) => Math.floor(ms / DAY) * DAY;
function ema(v: number[], n: number) { const k = 2 / (n + 1), o: number[] = []; v.forEach((x, i) => o.push(i ? o[i - 1] + k * (x - o[i - 1]) : x)); return o; }
function rsiSeries(c: number[], n = 14) {
  const o = new Array<number>(c.length).fill(NaN); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; if (i < n) continue; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return o;
}

type Trade = { r: number; at: number; entryT: number; end: number; rule: string; side: number; entry: number; risk: number; j0: number; tgtR: number; exitAt: number; d1: number; h4: number; live: boolean };

function walk(j0: number, side: number, entry: number, stop: number, target: number, risk: number, exitAt: number) {
  const { m15, t } = CTX, R = (px: number) => (side * (px - entry)) / risk;
  for (let j = j0; j < m15.length; j++) {
    const c = m15[j];
    if (j > j0 && t[j] - t[j - 1] > HOLE) return null;
    if (t[j] >= exitAt) return { r: R(c.open), end: t[j] };
    if (side > 0 ? c.low <= stop : c.high >= stop) return { r: R(side > 0 ? Math.min(stop, c.open) : Math.max(stop, c.open)), end: t[j] + M15 };
    if (side > 0 ? c.high >= target : c.low <= target) return { r: R(target), end: t[j] + M15 };
  }
  return null;
}
/** Signal on bar i's close → entry at bar i+1's open ± spread, fixed-R target, flat 20:00 UTC. "skip" = no trade, null = dropped (hole). */
function take(rule: string, i: number, side: number, stop: number, rr: number, spread: number, minStopAtr = 0.05): Trade | null | "skip" {
  const { m15, t } = CTX, j0 = i + 1, exitAt = d0Of(t[i]) + 20 * H;
  if (j0 >= m15.length || t[j0] >= exitAt || t[j0] - t[i] > H) return "skip";
  const entry = m15[j0].open + side * spread, risk = side * (entry - stop);
  if (!(risk > 0.2) || !(risk >= minStopAtr * CTX.atrD[i])) return "skip";
  const res = walk(j0, side, entry, stop, entry + side * rr * risk, risk, exitAt);
  if (!res) return null;
  return { r: res.r, at: t[i], entryT: t[j0], end: res.end, rule, side, entry, risk, j0, tgtR: rr, exitAt, d1: 0, h4: 0, live: false };
}
const inWin = (i: number) => { const h = hourOf(CTX.t[i]); return h >= W0 && h < W1; };
const lowest = (i: number, n: number) => { let m = Infinity; for (let k = Math.max(0, i - n + 1); k <= i; k++) m = Math.min(m, CTX.m15[k].low); return m; };
const highest = (i: number, n: number) => { let m = -Infinity; for (let k = Math.max(0, i - n + 1); k <= i; k++) m = Math.max(m, CTX.m15[k].high); return m; };

// ───────────────────────────── live ─────────────────────────────
function liveTrades(rule: SessionRule, spread: number): Trade[] {
  const { m15, t } = CTX, out: Trade[] = [];
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  for (let i = 0; i < m15.length - 1; i++) {
    const b = m15[i], k = dayKey(t[i]);
    if (k !== day) { day = k; hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = hourOf(t[i]);
    if (h >= rule.rangeFrom && h < rule.rangeTo) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; continue; }
    if (done || h < rule.rangeTo || h >= rule.entryTo || n < rule.minBars) continue;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side) continue;
    const d = CTX.daily[i], f = CTX.four[i];
    if (sgn(d) !== side || sgn(f) !== side) continue;
    done = true;
    const mid = (hi + lo) / 2, R0 = Math.abs(b.close - mid);
    if (!(R0 >= rule.minStopAtr * CTX.atrD[i])) continue;
    if (rule.minDailyScore && Math.abs(d!) < rule.minDailyScore) continue;
    const nx = m15[i + 1];
    if (side * (nx.open - mid) <= 0) continue;
    const d0 = Date.parse(`${k}T00:00:00Z`), fri = new Date(d0).getUTCDay() === 5;
    const exitAt = rule.exit === "same20" || fri ? d0 + 20 * H : d0 + 31 * H;
    const entry = nx.open + side * spread, risk = side * (entry - mid);
    if (!(risk > 0.2)) continue;
    const res = walk(i + 1, side, entry, mid, entry + side * rule.rr * risk, risk, exitAt);
    if (res) out.push({ r: res.r, at: t[i], entryT: t[i + 1], end: res.end, rule: rule.id, side, entry, risk, j0: i + 1, tgtR: rule.rr, exitAt, d1: d!, h4: f!, live: true });
  }
  return out;
}
const live = (spread: number) => SESSION_RULES.flatMap((r) => liveTrades(r, spread)).sort((a, b) => a.entryT - b.entryT || a.at - b.at);

// ───────────────────────────── setups ─────────────────────────────
/** Runs a per-bar signal function with "max 1 open" (busy until the last trade's exit). */
function run(rule: string, spread: number, sig: (i: number, newDay: boolean) => { side: number; stop: number; rr: number; minStop?: number } | null): Trade[] {
  const { t } = CTX, out: Trade[] = [];
  let busy = 0, day = -1;
  for (let i = 1; i < t.length - 1; i++) {
    const d = d0Of(t[i]), nd = d !== day; day = d;
    const s = sig(i, nd);
    if (!s || !inWin(i) || t[i + 1] < busy) continue;
    const tr = take(rule, i, s.side, s.stop, s.rr, spread, s.minStop);
    if (tr && tr !== "skip") { out.push(tr); busy = tr.end; }
  }
  return out;
}

// 1) EMA trend pullback
const D1_ = { rr: [1.5, 2], dAgree: ["no", "yes"], lb: [3, 6], minStop: [0.05, 0.1] };
const emaPull = (p: any, sp: number) => run("ema-pull", sp, (i) => {
  const dir = CTX.h1dir[i], b = CTX.m15[i], e = CTX.ema20[i], atr = CTX.atrD[i];
  if (!dir || !Number.isFinite(atr) || (p.dAgree === "yes" && sgn(CTX.daily[i]) !== dir)) return null;
  const touch = dir > 0 ? b.low <= e && b.close > e && b.close > b.open : b.high >= e && b.close < e && b.close < b.open;
  if (!touch) return null;
  return { side: dir, stop: dir > 0 ? lowest(i, p.lb) - 0.02 * atr : highest(i, p.lb) + 0.02 * atr, rr: p.rr, minStop: p.minStop };
});

// 2) Opening-range breakout London 07:00 / NY 13:30
const D2_ = { sess: ["LDN", "both", "NY"], len: [15, 30], stop: ["mid", "edge"], rr: [1.5, 2] };
function orb(p: any, sp: number) {
  const S = [{ k: "LDN", a: 7, until: 11 }, { k: "NY", a: 13.5, until: 17 }].filter((s) => p.sess === "both" || p.sess === s.k);
  let st = S.map(() => ({ hi: -Infinity, lo: Infinity, n: 0, done: false }));
  const need = p.len / 15;
  return run("orb", sp, (i, nd) => {
    if (nd) st = S.map(() => ({ hi: -Infinity, lo: Infinity, n: 0, done: false }));
    const h = hourOf(CTX.t[i]), b = CTX.m15[i];
    for (const [k, s] of S.entries()) {
      const z = st[k];
      if (h >= s.a && h < s.a + p.len / 60) { z.hi = Math.max(z.hi, b.high); z.lo = Math.min(z.lo, b.low); z.n++; continue; }
      if (z.done || h < s.a + p.len / 60 || h >= s.until || z.n !== need) continue;
      const side = b.close > z.hi ? 1 : b.close < z.lo ? -1 : 0;
      if (!side || sgn(CTX.four[i]) !== side) continue;
      z.done = true; // first 4h-trend-side close decides the session
      return { side, stop: p.stop === "mid" ? (z.hi + z.lo) / 2 : side > 0 ? z.lo : z.hi, rr: p.rr };
    }
    return null;
  });
}

// 3) Previous-day high/low break and retest
const D3_ = { trend: ["4h", "d1+4h"], tol: [0, 0.05], stop: ["bar", "level"], rr: [1.5, 2] };
function pdhl(p: any, sp: number) {
  let up = false, dn = false, usedUp = false, usedDn = false;
  return run("pdhl-retest", sp, (i, nd) => {
    if (nd) up = dn = usedUp = usedDn = false;
    const b = CTX.m15[i], H_ = CTX.pdh[i], L_ = CTX.pdl[i], atr = CTX.atrD[i];
    if (!Number.isFinite(H_) || !Number.isFinite(atr)) return null;
    const tr = (s: number) => sgn(CTX.four[i]) === s && (p.trend === "4h" || sgn(CTX.daily[i]) === s);
    let sig = null;
    if (up && !usedUp && b.low <= H_ + p.tol * atr && b.close > H_ && tr(1) && inWin(i)) { usedUp = true; sig = { side: 1, stop: p.stop === "bar" ? b.low - 0.02 * atr : H_ - 0.15 * atr, rr: p.rr }; }
    else if (dn && !usedDn && b.high >= L_ - p.tol * atr && b.close < L_ && tr(-1) && inWin(i)) { usedDn = true; sig = { side: -1, stop: p.stop === "bar" ? b.high + 0.02 * atr : L_ + 0.15 * atr, rr: p.rr }; }
    if (b.close > H_) up = true; // break bar: set after the retest check, so the retest comes on a later bar
    if (b.close < L_) dn = true;
    return sig;
  });
}

// 4) Session VWAP (TWAP) reclaim in the H1 trend direction
const D4_ = { sess: ["LDN", "both", "NY"], stop: ["swing", "vwap"], rr: [1.5, 2], minBars: [2, 4] };
function vwap(p: any, sp: number) {
  let sum = 0, n = 0, prev = NaN, sess = "";
  return run("vwap-reclaim", sp, (i) => {
    const h = hourOf(CTX.t[i]), b = CTX.m15[i], atr = CTX.atrD[i];
    const s = h >= 7 && h < 12 ? "LDN" : h >= 13.5 && h < 18 ? "NY" : "";
    if (s !== sess) { sess = s; sum = 0; n = 0; prev = NaN; }
    if (!s) return null;
    sum += (b.high + b.low + b.close) / 3; n++;
    const vw = sum / n, pc = CTX.m15[i - 1].close, pv = prev; prev = vw;
    if ((p.sess !== "both" && p.sess !== s) || n <= p.minBars || !Number.isFinite(pv) || !Number.isFinite(atr)) return null;
    const dir = CTX.h1dir[i];
    if (dir > 0 && pc < pv && b.close > vw) return { side: 1, stop: p.stop === "swing" ? lowest(i, 3) - 0.02 * atr : vw - 0.1 * atr, rr: p.rr };
    if (dir < 0 && pc > pv && b.close < vw) return { side: -1, stop: p.stop === "swing" ? highest(i, 3) + 0.02 * atr : vw + 0.1 * atr, rr: p.rr };
    return null;
  });
}

// 5) H1 inside bar / NR4 breakout in trend direction
const D5_ = { pat: ["IB", "any", "NR4"], stop: ["opp", "mid"], rr: [1.5, 2], trend: ["4h", "h1"] };
function h1pat(p: any, sp: number) {
  let last = -1, act: { hi: number; lo: number; until: number; used: boolean } | null = null;
  return run("h1-pattern", sp, (i) => {
    const c = CTX.h1c[i];
    if (c !== last) {
      last = c;
      const ok = c >= 0 && (p.pat === "IB" ? CTX.ib[c] : p.pat === "NR4" ? CTX.nr4[c] : CTX.ib[c] || CTX.nr4[c]);
      if (ok) act = { hi: CTX.h1[c].high, lo: CTX.h1[c].low, until: CTX.h1t[c] + 3 * H, used: false };
    }
    if (!act || act.used || CTX.t[i] >= act.until) return null;
    const b = CTX.m15[i], side = b.close > act.hi ? 1 : b.close < act.lo ? -1 : 0;
    const dir = p.trend === "4h" ? sgn(CTX.four[i]) : CTX.h1dir[i];
    if (!side || side !== dir) return null;
    act.used = true;
    return { side, stop: p.stop === "mid" ? (act.hi + act.lo) / 2 : side > 0 ? act.lo : act.hi, rr: p.rr };
  });
}

// 6) RSI(14) 40/60 pullback in a strong 4h trend
const D6_ = { thr: [35, 50, 65], stop: ["s6", "s12", "atr"], rr: [1.5, 2] };
const rsiPull = (p: any, sp: number) => run("rsi-pull", sp, (i) => {
  const f = CTX.four[i], r0 = CTX.rsi[i - 1], r1 = CTX.rsi[i], b = CTX.m15[i], atr = CTX.atrD[i];
  if (f === null || Math.abs(f) < p.thr || !Number.isFinite(atr)) return null;
  const side = f > 0 && r0 < 40 && r1 >= 40 ? 1 : f < 0 && r0 > 60 && r1 <= 60 ? -1 : 0;
  if (!side) return null;
  const n = p.stop === "s6" ? 6 : 12;
  const stop = p.stop === "atr" ? b.close - side * 0.2 * atr : side > 0 ? lowest(i, n) - 0.02 * atr : highest(i, n) + 0.02 * atr;
  return { side, stop, rr: p.rr };
});

// ───────────────────────────── metrics ─────────────────────────────
let WEEKS = { a: 1, b: 1, all: 1 }, YEARS = [1, 1, 1];
type St = { n: number; pd: number; win: number; avg: number; pf: number; dd: number; sum: number };
function stats(ts: Trade[], weeks: number): St {
  let w = 0, g = 0, l = 0, s = 0, pk = 0, dd = 0;
  for (const x of [...ts].sort((a, b) => a.end - b.end)) { if (x.r > 0) { w++; g += x.r; } else l -= x.r; s += x.r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s); }
  return { n: ts.length, pd: ts.length / (weeks * 5), win: ts.length ? (100 * w) / ts.length : 0, avg: ts.length ? s / ts.length : 0, pf: l > 0 ? g / l : Infinity, dd, sum: s };
}
const split = (ts: Trade[]) => ({ a: stats(ts.filter((x) => x.at < CUT), WEEKS.a), b: stats(ts.filter((x) => x.at >= CUT), WEEKS.b), all: stats(ts, WEEKS.all) });
const fx = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "inf");
const sR = (x: number) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(3) : "   -  ");
const good = (s: St) => s.avg > 0.05 && s.pf > 1.1 && s.n >= MIN_N && s.pd >= MIN_PD;
const cell = (s: St) => `${String(s.n).padStart(4)} ${fx(s.pd).padStart(4)} ${s.win.toFixed(0).padStart(3)}% ${sR(s.avg)} ${fx(s.pf).padStart(5)} ${s.dd.toFixed(1).padStart(5)}`;
const CELLH = "   n  /dy win%   avgR    PF  DD R";
function corr(a: number[], b: number[]) {
  const n = a.length; if (n < 3) return NaN;
  const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let c = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
  return c / Math.sqrt(va * vb);
}
function mulberry(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

// ───────────────────────────── grid / plateau / null ─────────────────────────────
type Var = { p: Record<string, number | string>; idx: number[]; name: string; per: (ReturnType<typeof split> & { ts: Trade[] })[]; robust: boolean; ret: boolean; minAvg: number; nb: number; nbN: number };
function grid(dims: Record<string, readonly (string | number)[]>, fn: (p: any, sp: number) => Trade[], label: string): Var[] {
  const keys = Object.keys(dims);
  let combos: number[][] = [[]];
  for (const k of keys) combos = combos.flatMap((c) => dims[k].map((_, j) => [...c, j]));
  const vars: Var[] = combos.map((idx) => {
    const p = Object.fromEntries(keys.map((k, d) => [k, dims[k][idx[d]]]));
    const per = SPREADS.map((sp) => { const ts = fn(p, sp); return { ...split(ts), ts }; });
    const robust = per.every((q) => good(q.a) && good(q.b));
    const ret = per.every((q) => q.a.avg > 0.05 && q.b.avg > 0.05 && q.a.pf > 1.1 && q.b.pf > 1.1 && q.a.n >= MIN_N && q.b.n >= MIN_N);
    return { p, idx, name: keys.map((k, d) => `${k}=${dims[k][idx[d]]}`).join(" "), per, robust, ret, minAvg: Math.min(...per.flatMap((q) => [q.a.avg, q.b.avg])), nb: 0, nbN: 0 };
  });
  for (const v of vars) {
    const nbs = vars.filter((u) => u !== v && u.idx.filter((x, d) => x !== v.idx[d]).length === 1 && u.idx.every((x, d) => Math.abs(x - v.idx[d]) <= 1));
    v.nb = nbs.filter((u) => u.robust).length; v.nbN = nbs.length;
  }
  console.log(`\n${label}\n  ${vars.length} cells · ** = avg R > +0.05, PF > 1.1, n ≥ ${MIN_N}, ≥ ${MIN_PD}/trading day in BOTH periods at BOTH spreads · nb = passing neighbours / neighbours`);
  console.log(`  ${"cell".padEnd(40)} | ${SPREADS.flatMap((s) => [`sp${s.toFixed(2)} · 2019–22`, `sp${s.toFixed(2)} · 2023→`]).map((x) => x.padEnd(CELLH.length)).join(" | ")} | nb`);
  console.log(`  ${"".padEnd(40)} | ${[CELLH, CELLH, CELLH, CELLH].join(" | ")} |`);
  for (const v of vars) console.log(`  ${((v.robust ? "** " : v.ret ? " r " : "   ") + v.name).padEnd(40)} | ${v.per.flatMap((q) => [cell(q.a), cell(q.b)]).join(" | ")} | ${v.nb}/${v.nbN}`);
  const nRob = vars.filter((v) => v.robust).length, nRet = vars.filter((v) => v.ret).length;
  console.log(`  cells passing: ${nRob} / ${vars.length} · passing on returns only (ignoring /day): ${nRet} / ${vars.length} (" r ") · IS→OOS corr of avg R across cells (sp0.30) ${fx(corr(vars.map((v) => v.per[0].a.avg), vars.map((v) => v.per[0].b.avg)))}`);
  return vars;
}
function pick(vars: Var[]) {
  const rob = vars.filter((v) => v.robust);
  const freq = vars.filter((v) => v.per.every((q) => q.a.pd >= MIN_PD && q.b.pd >= MIN_PD));
  const v = [...(rob.length ? rob : freq.length ? freq : vars)].sort((x, y) => y.nb - x.nb || y.minAvg - x.minAvg)[0];
  return { v, robust: v.robust, plateau: v.robust && v.nbN > 0 && v.nb >= Math.ceil(v.nbN / 2) };
}
const resim = (x: Trade, side: number, spread: number): Trade | null => {
  const entry = CTX.m15[x.j0].open + side * spread, res = walk(x.j0, side, entry, entry - side * x.risk, entry + side * x.tgtR * x.risk, x.risk, x.exitAt);
  return res ? { ...x, side, entry, r: res.r, end: res.end } : null;
};
function nullTest(ts: Trade[], spread: number) {
  const act = split(ts), av = { a: [] as number[], b: [] as number[], all: [] as number[] };
  for (let s = 1; s <= SEEDS; s++) {
    const rnd = mulberry(s * 7919);
    const q = split(ts.map((x) => resim(x, rnd() < 0.5 ? 1 : -1, spread)).filter((x): x is Trade => !!x));
    for (const k of ["a", "b", "all"] as const) av[k].push(q[k].avg);
  }
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length, p = (k: "a" | "b" | "all") => av[k].filter((y) => y >= act[k].avg).length / SEEDS;
  for (const k of ["a", "b", "all"] as const) console.log(`      ${(k === "a" ? "19–22" : k === "b" ? "23→" : "all").padEnd(5)} actual avg ${sR(act[k].avg)} PF ${fx(act[k].pf)} | random side mean ${sR(mean(av[k]))} · p = ${p(k).toFixed(3)}`);
  return { a: p("a"), b: p("b"), all: p("all") };
}
function dailyR(ts: Trade[], w: (x: Trade) => number = () => 1) { const m = new Map<string, number>(); for (const x of ts) m.set(dayKey(x.end), (m.get(dayKey(x.end)) ?? 0) + x.r * w(x)); return m; }
function dailyCorr(ref: Trade[], add: Trade[]) {
  const A = dailyR(ref, (x) => sizeFactor(x.d1, x.h4)), B = dailyR(add), days: string[] = [];
  for (let d = d0Of(T0); d <= T1; d += DAY) { const wd = new Date(d).getUTCDay(); if (wd >= 1 && wd <= 5) days.push(dayKey(d)); }
  const both = days.filter((k) => A.has(k) && B.has(k));
  return { all: corr(days.map((k) => A.get(k) ?? 0), days.map((k) => B.get(k) ?? 0)), shared: corr(both.map((k) => A.get(k)!), both.map((k) => B.get(k)!)), nShared: both.length };
}
function yearRow(label: string, ts: Trade[]) {
  const ys = Array.from({ length: 8 }, (_, i) => 2019 + i);
  return `      ${label.padEnd(14)} ${ys.map((y) => { const q = ts.filter((x) => new Date(x.at).getUTCFullYear() === y); const s = q.reduce((a, x) => a + x.r, 0); return `${(s >= 0 ? "+" : "") + s.toFixed(1)}/${q.length}`.padStart(11); }).join(" ")}`;
}

// ───────────────────────────── account ─────────────────────────────
type Acc = { wNew: number; conv: boolean; sameHalf: boolean };
const LIVE_ACC: Acc = { wNew: 1, conv: true, sameHalf: true };
function account(ts: Trade[], pct: number, a: Acc) {
  let bal = START, pk = START, dd = 0;
  const open: { end: number; usd: number; r: number; side: number; live: boolean }[] = [], events: [number, number][] = [];
  const closeUntil = (tm: number) => {
    open.sort((x, y) => x.end - y.end);
    while (open.length && open[0].end <= tm) { const q = open.shift()!; bal += q.usd * q.r; pk = Math.max(pk, bal); dd = Math.max(dd, (100 * (pk - bal)) / pk); events.push([q.end, bal]); }
  };
  for (const x of ts) {
    closeUntil(x.entryT);
    const w = x.live ? (a.conv ? sizeFactor(x.d1, x.h4) : 1) * (a.sameHalf && open.some((o) => o.live && o.side === x.side) ? SAME_DIR_MUL : 1) : a.wNew;
    if (w > 0) open.push({ end: x.end, usd: (pct / 100) * bal * w, r: x.r, side: x.side, live: x.live });
  }
  closeUntil(Infinity);
  return { ret: (100 * (bal - START)) / START, dd, bal, events };
}
function eqRisk(ts: Trade[], target: number, a: Acc) {
  let lo = 0.01, hi = 25;
  if (account(ts, hi, a).dd < target) return hi;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (account(ts, m, a).dd < target) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
let MONTHS: string[] = [];
function profMonths(events: [number, number][], from: number, to: number) {
  const ms = MONTHS.filter((m) => Date.parse(`${m}-01T00:00:00Z`) >= d0Of(from) - 31 * DAY && Date.parse(`${m}-01T00:00:00Z`) < to);
  let k = 0, bal = START, prev = START, pos = 0, n = 0;
  for (const m of ms) {
    while (k < events.length && monthKey(events[k][0]) <= m) bal = events[k++][1];
    if (Date.parse(`${m}-01T00:00:00Z`) >= d0Of(from) - 1) { n++; if (bal > prev + 1e-9) pos++; }
    prev = bal;
  }
  return { pos, n, share: n ? (100 * pos) / n : 0 };
}
const PERIODS: [string, (x: Trade) => boolean, () => [number, number]][] = [["all", () => true, () => [T0, T1 + 1]], ["IS 19–22", (x) => x.at < CUT, () => [T0, CUT]], ["OOS 23→", (x) => x.at >= CUT, () => [CUT, T1 + 1]]];
function evalAcc(ts: Trade[], a: Acc) {
  return PERIODS.map(([, f, rng], pi) => {
    const q = ts.filter(f), [fr, to] = rng();
    return DD_TARGETS.map((d) => { const pct = eqRisk(q, d, a), z = account(q, pct, a); return { pct, dd: z.dd, cagr: 100 * (Math.pow(z.bal / START, 1 / YEARS[pi]) - 1), months: profMonths(z.events, fr, to) }; });
  });
}
/** Share of covered months with a positive R sum (unit risk). */
const monthShareR = (ts: Trade[]) => { const m = new Map<string, number>(); for (const x of ts) m.set(monthKey(x.end), (m.get(monthKey(x.end)) ?? 0) + x.r); return (100 * MONTHS.filter((k) => (m.get(k) ?? 0) > 0).length) / MONTHS.length; };

// ───────────────────────────── self-check ─────────────────────────────
function selfCheck() {
  const r = rsiSeries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  console.assert(r[15] === 100 && Number.isNaN(r[5]), "rsi");
  const e = ema([10, 10, 10, 20], 3); console.assert(e[3] === 15, "ema");
}

// ───────────────────────────── main ─────────────────────────────
function main() {
  selfCheck();
  const m15 = load("m15", "EU").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = load("h4", "EU"), d1 = load("d1", "EU");
  const t = m15.map((c) => c.time.getTime()), dec = t.map((x) => x + M15);
  const days = new Map<number, { hi: number; lo: number; n: number }>();
  m15.forEach((c, i) => { const d = d0Of(t[i]), z = days.get(d) ?? { hi: -Infinity, lo: Infinity, n: 0 }; z.hi = Math.max(z.hi, c.high); z.lo = Math.min(z.lo, c.low); z.n++; days.set(d, z); });
  const full = [...days].filter(([, z]) => z.n >= 40).sort((a, b) => a[0] - b[0]);
  const pdh: number[] = [], pdl: number[] = [];
  { let k = -1; for (let i = 0; i < t.length; i++) { const d = d0Of(t[i]); while (k + 1 < full.length && full[k + 1][0] < d) k++; pdh.push(k >= 0 ? full[k][1].hi : NaN); pdl.push(k >= 0 ? full[k][1].lo : NaN); } }
  const h1: Candle[] = [], h1t: number[] = [];
  m15.forEach((c, i) => { const hs = Math.floor(t[i] / H) * H; if (h1t.at(-1) !== hs) { h1t.push(hs); h1.push({ time: new Date(hs), open: c.open, high: c.high, low: c.low, close: c.close }); } else { const z = h1.at(-1)!; z.high = Math.max(z.high, c.high); z.low = Math.min(z.low, c.low); z.close = c.close; } });
  const e50 = ema(h1.map((c) => c.close), 50);
  const dirH = h1.map((c, j) => (j < 53 ? 0 : c.close > e50[j] && e50[j] > e50[j - 3] ? 1 : c.close < e50[j] && e50[j] < e50[j - 3] ? -1 : 0));
  const ib = h1.map((c, j) => j > 0 && c.high < h1[j - 1].high && c.low > h1[j - 1].low);
  const nr4 = h1.map((c, j) => j >= 3 && [1, 2, 3].every((k) => c.high - c.low < h1[j - k].high - h1[j - k].low));
  // last H1 bar fully closed by the close of M15 bar i
  const h1c: number[] = []; { let j = -1; for (let i = 0; i < t.length; i++) { while (j + 1 < h1t.length && h1t[j + 1] + H <= dec[i]) j++; h1c.push(j); } }
  const closes = m15.map((c) => c.close);
  CTX = {
    m15, t, daily: alignClosed(dec, d1, scoreSeries(d1), "1day"), four: alignClosed(dec, h4, scoreSeries(h4), "4h"), atrD: alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN), pdh, pdl,
    ema20: ema(closes, 20), rsi: rsiSeries(closes), h1, h1t, h1c, h1dir: h1c.map((j) => (j >= 0 ? dirH[j] : 0)), ib, nr4,
  };
  T0 = t[0]; T1 = t.at(-1)!;
  const A0 = Date.UTC(2018, 11, 31), wk = new Map<number, number>();
  for (const x of t) { const k = Math.floor((x - A0) / WK); wk.set(k, (wk.get(k) ?? 0) + 1); }
  const coveredW = (a: number, b: number) => [...wk].filter(([k, n]) => n >= 300 && A0 + k * WK >= a && A0 + k * WK < b).length;
  WEEKS = { a: coveredW(T0, CUT), b: coveredW(CUT, T1 + 1), all: coveredW(T0, T1 + 1) };
  YEARS = [WEEKS.all, WEEKS.a, WEEKS.b].map((w) => (w * WK) / YR);
  for (let d = new Date(Date.UTC(new Date(T0).getUTCFullYear(), new Date(T0).getUTCMonth(), 1)); d.getTime() <= T1; d.setUTCMonth(d.getUTCMonth() + 1)) MONTHS.push(monthKey(d.getTime()));
  { const mc = new Map<string, number>(); t.forEach((x) => mc.set(monthKey(x), (mc.get(monthKey(x)) ?? 0) + 1)); MONTHS = MONTHS.filter((m) => (mc.get(m) ?? 0) >= 1200); }
  console.log(`DATA: JustMarkets M15 (no xau_m5 / xau_m1 export in MT5 Common\\Files) ${dayKey(T0)} → ${dayKey(T1)} (${m15.length} bars), H1 built from M15 ${h1.length}. Covered weeks IS ${WEEKS.a} / OOS ${WEEKS.b} → trading days ${WEEKS.a * 5} / ${WEEKS.b * 5}. Months with coverage ${MONTHS.length}.`);

  const LIVE = SPREADS.map(live);
  for (const [si, sp] of SPREADS.entries()) { const q = split(LIVE[si]); console.log(`LIVE sp ${sp.toFixed(2)}: IS ${cell(q.a)} | OOS ${cell(q.b)} | @1% ${account(LIVE[si], 1, LIVE_ACC).ret.toFixed(0)}% DD ${account(LIVE[si], 1, LIVE_ACC).dd.toFixed(1)}%`); }

  type Idea = { label: string; dims: Record<string, readonly (string | number)[]>; fn: (p: any, sp: number) => Trade[]; desc: string };
  const IDEAS: Idea[] = [
    { label: "ema-pull", dims: D1_, fn: emaPull, desc: "1) EMA TREND PULLBACK — H1 close vs EMA50 and EMA50 slope (3 h) agree → dir; M15 bar touches EMA20 and closes back beyond it as a trend-colour candle; stop beyond the lowest low / highest high of the last lb bars ± 0.02·dATR (risk ≥ minStop·dATR); dAgree = daily score sign must agree" },
    { label: "orb", dims: D2_, fn: orb, desc: "2) OPENING-RANGE BREAKOUT — range 07:00 (LDN, entries to 11:00) / 13:30 (NY, entries to 17:00) for len min; first M15 close beyond the range in the 4h-score direction; stop mid or far edge" },
    { label: "pdhl-retest", dims: D3_, fn: pdhl, desc: "3) PREVIOUS-DAY HIGH/LOW BREAK & RETEST — a M15 close beyond yesterday's high (low) today, a LATER bar trades back to within tol·dATR of the level and closes beyond it → with trend (4h, or daily+4h); stop retest bar extreme ± 0.02·dATR or level ∓ 0.15·dATR; 1 per side per day" },
    { label: "vwap-reclaim", dims: D4_, fn: vwap, desc: "4) SESSION VWAP RECLAIM — TWAP of typical price (no volume in the export) from 07:00 (LDN, to 12:00) / 13:30 (NY, to 18:00); previous close on the wrong side, this close back on the H1-trend side, ≥ minBars into the session; stop 3-bar swing ± 0.02·dATR or VWAP ∓ 0.1·dATR" },
    { label: "h1-pattern", dims: D5_, fn: h1pat, desc: "5) H1 INSIDE BAR / NR4 BREAKOUT — pattern H1 bar, first M15 close beyond it within 2 h after it closed, in the trend direction (4h score or H1 EMA50); stop opposite side or mid" },
    { label: "rsi-pull", dims: D6_, fn: rsiPull, desc: "6) RSI 40/60 PULLBACK — |4h score| ≥ thr; M15 RSI(14) crosses back above 40 (long) / below 60 (short); stop 6- or 12-bar swing ± 0.02·dATR or 0.2·dATR" },
  ];
  const res: { label: string; v: Var; ok: boolean; nPass: number; nCells: number; plateau: boolean; pOos: number[]; corr: string }[] = [];
  for (const idea of IDEAS) {
    const vars = grid(idea.dims, idea.fn, idea.desc);
    const { v, robust, plateau } = pick(vars);
    const nPass = vars.filter((u) => u.robust).length;
    console.log(`\n  ${idea.label.toUpperCase()} — ${robust ? "best passing cell" : "NO PASSING CELL; best by worst-column avg R among cells with ≥ 0.4/day (info)"}: ${v.name} · neighbours ${v.nb}/${v.nbN} → plateau ${plateau ? "yes" : "no"}`);
    const ps: { a: number; b: number; all: number }[] = [];
    let cs = "";
    for (const [si, sp] of SPREADS.entries()) {
      const ts = v.per[si].ts, c = dailyCorr(LIVE[si], ts);
      if (si === 0) { cs = fx(c.all); console.log(`      ${"R sum / trades".padEnd(14)} ${Array.from({ length: 8 }, (_, i) => String(2019 + i).padStart(11)).join(" ")}`); console.log(yearRow("live", LIVE[0])); console.log(yearRow(idea.label, ts)); }
      console.log(`    sp ${sp.toFixed(2)}: daily-R corr with live ${fx(c.all)} (shared days ${c.nShared}: ${fx(c.shared)}) · null test ${SEEDS} seeds:`);
      ps.push(nullTest(ts, sp));
    }
    const ok = robust && plateau && ps.every((p) => p.b < 0.05);
    console.log(`    → ${idea.label}: ${ok ? "PASS" : "FAIL"} (cells ${nPass}/${vars.length}, plateau ${plateau ? "yes" : "no"}, p OOS ${ps.map((p) => p.b.toFixed(3)).join("/")})`);
    res.push({ label: idea.label, v, ok, nPass, nCells: vars.length, plateau, pOos: ps.map((p) => p.b), corr: cs });
  }

  console.log("\nSUMMARY (best cell per setup; sp0.30 | sp0.50; p = random-side p-value OOS at sp0.30/0.50)");
  for (const r of res) {
    const q = r.v.per;
    console.log(`  ${r.label.padEnd(12)} ${r.ok ? "PASS" : "fail"} cells ${String(r.nPass).padStart(2)}/${r.nCells} | ${r.v.name} | IS ${sR(q[0].a.avg)} PF ${fx(q[0].a.pf)} · OOS ${sR(q[0].b.avg)} PF ${fx(q[0].b.pf)} | sp.50 IS ${sR(q[1].a.avg)} PF ${fx(q[1].a.pf)} · OOS ${sR(q[1].b.avg)} PF ${fx(q[1].b.pf)} | /day ${fx(q[0].all.pd)} win ${q[0].all.win.toFixed(0)}% | p ${r.pOos.map((p) => p.toFixed(3)).join("/")} | corr ${r.corr}`);
  }

  const passing = res.filter((r) => r.ok).sort((a, b) => b.v.minAvg - a.v.minAvg);
  const chosen = passing.length ? passing.slice(0, 2) : [...res].sort((a, b) => b.v.minAvg - a.v.minAvg).slice(0, 2);
  console.log(`\nTIER-2 PACKAGE — ${passing.length ? `passing: ${chosen.map((c) => c.label).join(" + ")}` : `NOTHING PASSED; for information, the two highest worst-column cells: ${chosen.map((c) => c.label).join(" + ")}`}`);
  for (const [si, sp] of SPREADS.entries()) {
    const ab = chosen.flatMap((c) => c.v.per[si].ts).sort((a, b) => a.entryT - b.entryT || a.at - b.at);
    const q = split(ab), c = dailyCorr(LIVE[si], ab);
    console.log(`  sp ${sp.toFixed(2)} A+B: IS ${cell(q.a)} | OOS ${cell(q.b)} | all /day ${fx(q.all.pd)} win ${q.all.win.toFixed(0)}% avg ${sR(q.all.avg)} PF ${fx(q.all.pf)} maxDD ${q.all.dd.toFixed(1)}R | profitable months (R) ${monthShareR(ab).toFixed(0)}% | daily-R corr with live ${fx(c.all)}`);
    const base = evalAcc(LIVE[si], LIVE_ACC), comb = evalAcc([...LIVE[si], ...ab].sort((a, b) => a.entryT - b.entryT || a.at - b.at), { ...LIVE_ACC, wNew: 0.5 });
    for (const [pi] of PERIODS.entries()) console.log(`    ${PERIODS[pi][0].padEnd(9)} ${DD_TARGETS.map((d, di) => `@DD ${d}%: live ${base[pi][di].pct.toFixed(2)}% risk CAGR ${base[pi][di].cagr.toFixed(1)} mo+ ${base[pi][di].months.share.toFixed(0)}% → +A+B×0.5 ${comb[pi][di].pct.toFixed(2)}% CAGR ${comb[pi][di].cagr.toFixed(1)} mo+ ${comb[pi][di].months.share.toFixed(0)}%`).join(" ; ")}`);
  }
}
main();
