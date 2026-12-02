/* eslint-disable @typescript-eslint/no-explicit-any -- research grid parameters are loosely typed */
/**
 * Named retail methods (SMC / ICT / Fibonacci / Volume Profile) next to the live 3-session system. Broker candles
 * (JustMarkets M15, no volume column, no M5/M1), 2019–2022 in-sample vs 2023 → out-of-sample, spreads $0.30 / $0.50.
 * Machinery copied from scripts/daytrade-research.ts: daily / 4h scoreSeries aligned to CLOSED bars, daily ATR, market
 * entry at the next bar's open ± spread, LIMIT entry fills only when price trades THROUGH the limit (at the limit, or at
 * the open on a gap) ± spread, stop first inside a bar (and on the fill bar), gaps fill at the open, trades crossing an
 * M15 hole > 4 days dropped, flat 20:00 UTC, max 1 open per setup, $1,500 account, base risk bisected to an equal max DD.
 *   0 prior        src/lib/analysis/smc.ts findSmcSetups (sweep → MSS → OB/FVG reaction), RR 2/3, ± 1h trend (H1 EMA50/200)
 *   1 smc-zone     same pattern (own causal detector) · trend none/H1/4h · reaction close vs limit at the zone
 *   2 silver-bullet 07–08 / 15–16 UTC: sweep of a nearby swing, first opposite FVG, limit at FVG, stop beyond sweep
 *   3 judas        Asian 00–07 range swept 07–10/12, MSS back inside → toward the other side, stop beyond sweep
 *   4 ote          MSS in the 4h direction, limit at 62/70.5/79% of the impulse, stop beyond 100%, −0.27/−0.62 ext or R
 *   5 fib618       H1 trend, last fractal leg (M15 k3 / H1 k2), M15 bar wicks the 61.8% and closes back with trend
 *   6 vp-reject / vp-80   prior-day TPO profile (time at price — the export has NO volume) VA 70% / POC
 *   npx tsx scripts/smc-ict-research.ts > smc-ict.txt
 */
import { load } from "./broker-data";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, sizeFactor, type SessionRule } from "../src/lib/setup/sessionRules";
import { findSmcSetups } from "../src/lib/analysis/smc";

const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, WK = 7 * DAY, YR = 365.25 * DAY, CUT = Date.UTC(2023, 0, 1), HOLE = 4 * DAY, SITE = Date.UTC(2023, 10, 10);
const START = 1500, SPREADS = [0.3, 0.5], SEEDS = 500, MIN_N = 30, MIN_PD = 0.25, DD_TARGETS = [7.5, 11.1], SAME_DIR_MUL = 0.5, MIN_RR_ABS = 1;

// ───────────────────────────── data ─────────────────────────────
type Bar = { o: number; h: number; l: number; c: number };
type Ctx = {
  m15: Candle[]; t: number[]; daily: (number | null)[]; four: (number | null)[]; atrD: number[];
  h1: Candle[]; h1c: number[]; h1dir: number[]; h1pr: number[]; up: Bar[]; dn: Bar[]; h1up: Bar[]; h1dn: Bar[];
  days: { d0: number; i0: number; i1: number }[];
};
let CTX: Ctx, T0 = 0, T1 = 0;
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const hourOf = (ms: number) => (ms % DAY) / H;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const monthKey = (ms: number) => new Date(ms).toISOString().slice(0, 7);
const d0Of = (ms: number) => Math.floor(ms / DAY) * DAY;
function ema(v: number[], n: number) { const k = 2 / (n + 1), o: number[] = []; v.forEach((x, i) => o.push(i ? o[i - 1] + k * (x - o[i - 1]) : x)); return o; }
/** Long-space bars: side −1 is the price series flipped, so every detector is written for longs only; real price = side × long-space price. */
const B = (sd: number) => (sd > 0 ? CTX.up : CTX.dn);
const toBars = (c: Candle[], sd: number): Bar[] => c.map((x) => (sd > 0 ? { o: x.open, h: x.high, l: x.low, c: x.close } : { o: -x.open, h: -x.low, l: -x.high, c: -x.close }));
const FRM = new Map<string, { lo: boolean[]; hi: boolean[] }>();
/** Fractal swing points (k bars each side, as smc.ts); a point at i is known only after bar i+k closes. */
function fractals(b: Bar[], k: number, key: string) {
  const hit = FRM.get(key); if (hit) return hit;
  const n = b.length, lo = new Array<boolean>(n).fill(false), hi = new Array<boolean>(n).fill(false);
  for (let i = k; i < n - k; i++) {
    let l = true, h = true;
    for (let j = 1; j <= k; j++) { if (!(b[i].l < b[i - j].l && b[i].l <= b[i + j].l)) l = false; if (!(b[i].h > b[i - j].h && b[i].h >= b[i + j].h)) h = false; }
    lo[i] = l; hi[i] = h;
  }
  const r = { lo, hi }; FRM.set(key, r); return r;
}
const FR = (k: number, sd: number) => fractals(B(sd), k, `m15:${k}:${sd}`);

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

/** A signal decided on bar i's close. Prices are real. No `limit` = market at bar i+1's open; `limit` = resting order from bar i+1 until `until`. */
type Cand = { i: number; side: number; stop: number; rr?: number; target?: number; limit?: number; until?: number; cancelAt?: number; minRR?: number };
function exec(rule: string, c: Cand, spread: number): Trade | null | "skip" {
  const { m15, t } = CTX, side = c.side, exitAt = d0Of(t[c.i]) + 20 * H;
  let j0 = c.i + 1, entry: number;
  if (c.limit === undefined) {
    if (j0 >= m15.length || t[j0] >= exitAt || t[j0] - t[c.i] > H) return "skip";
    entry = m15[j0].open + side * spread;
  } else {
    const until = Math.min(c.until ?? exitAt, exitAt);
    for (; ; j0++) {
      if (j0 >= m15.length || t[j0] >= until || t[j0] - t[j0 - 1] > HOLE) return "skip";
      const b = m15[j0];
      if (side > 0 ? b.low < c.limit : b.high > c.limit) break; // traded through: filled (a fill beats a cancel on the same bar)
      if (c.cancelAt !== undefined && (side > 0 ? b.high >= c.cancelAt : b.low <= c.cancelAt)) return "skip"; // ran to the target first
    }
    const b = m15[j0];
    entry = (side > 0 ? Math.min(c.limit, b.open) : Math.max(c.limit, b.open)) + side * spread;
  }
  const risk = side * (entry - c.stop);
  if (!(risk > 0.2) || !(risk >= 0.05 * CTX.atrD[c.i])) return "skip";
  const rr = c.target !== undefined ? (side * (c.target - entry)) / risk : c.rr!;
  if (!(rr >= (c.minRR ?? 0.5))) return "skip";
  const target = entry + side * rr * risk;
  let res: { r: number; end: number } | null;
  if (c.limit === undefined) res = walk(j0, side, entry, c.stop, target, risk, exitAt);
  else if (side > 0 ? m15[j0].low <= c.stop : m15[j0].high >= c.stop) res = { r: -1, end: t[j0] + M15 }; // stop first on the fill bar
  else if (j0 + 1 >= m15.length || t[j0 + 1] - t[j0] > HOLE) res = null;
  else res = walk(j0 + 1, side, entry, c.stop, target, risk, exitAt);
  if (!res) return null;
  return { r: res.r, at: t[c.i], entryT: t[j0], end: res.end, rule, side, entry, risk, j0, tgtR: rr, exitAt, d1: 0, h4: 0, live: false };
}
/** Max 1 open per setup. shortcut: no new order while a position is open, but two resting orders can overlap; an overlapping fill is dropped. */
function runC(rule: string, sp: number, cands: Cand[]) {
  const out: Trade[] = []; let busy = 0;
  for (const c of cands) {
    if (c.i + 1 >= CTX.t.length || CTX.t[c.i + 1] < busy) continue;
    const tr = exec(rule, c, sp);
    if (!tr || tr === "skip" || tr.entryT < busy) continue;
    out.push(tr); busy = tr.end;
  }
  return out;
}
const inH = (i: number, a: number, b: number) => { const h = hourOf(CTX.t[i]); return h >= a && h < b; };
const trendOk = (tr: string, i: number, sd: number) => tr === "none" || (tr === "h1" ? CTX.h1pr[i] === sd : tr === "4h" ? sgn(CTX.four[i]) === sd : tr === "h1dir" ? CTX.h1dir[i] === sd : CTX.h1dir[i] === sd && sgn(CTX.four[i]) === sd);
/** Nearest confirmed, untaken swing high above px in long space (resting liquidity), or NaN. */
function liqAbove(sd: number, k: number, i: number, px: number) {
  const b = B(sd), { hi } = FR(k, sd); let best = Infinity, run = -Infinity;
  for (let q = i; q >= Math.max(0, i - 96); q--) { // run = highest high after q up to i
    if (q <= i - k && hi[q] && b[q].h > px && b[q].h > run && b[q].h < best) best = b[q].h;
    run = Math.max(run, b[q].h);
  }
  return Number.isFinite(best) ? best : NaN;
}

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

// ───────────────────────────── 1) SMC sweep → MSS → OB/FVG ─────────────────────────────
type Zone = { s: number; shift: number; top: number; bot: number; low: number };
const ZM = new Map<string, Zone[]>();
/** Causal re-write of smc.ts steps 1–4 in long space (no "touch" look at the return bar, so the limit variant is unbiased). */
function smcZones(sd: number, k: number): Zone[] {
  const key = `${sd}:${k}`, hit = ZM.get(key); if (hit) return hit;
  const b = B(sd), { lo: L, hi: Hh } = FR(k, sd), n = b.length, out: Zone[] = [];
  for (let s = k + 2; s < n; s++) {
    let lv = -1;
    for (let i = s - k - 1; i >= Math.max(k, s - 96); i--) { if (!L[i]) continue; if (b[s].l < b[i].l && b[s - 1].l >= b[i].l) lv = i; break; }
    if (lv < 0) continue;
    const level = b[lv].l; let reclaim = -1, low = b[s].l;
    for (let r = s; r <= Math.min(n - 1, s + 2); r++) { low = Math.min(low, b[r].l); if (b[r].c > level) { reclaim = r; break; } }
    if (reclaim < 0) continue;
    let ref = -1; for (let i = s - k - 1; i >= Math.max(k, lv - 96); i--) if (Hh[i]) { ref = i; break; }
    if (ref < 0 || b[ref].h <= level) continue;
    let shift = -1; for (let m = reclaim; m <= Math.min(n - 1, s + 12); m++) { low = Math.min(low, b[m].l); if (b[m].c > b[ref].h) { shift = m; break; } }
    if (shift < 0) continue;
    let top = NaN, bot = NaN;
    for (let i = shift; i >= s + 2; i--) if (b[i].l > b[i - 2].h) { top = b[i].l; bot = b[i - 2].h; break; }
    if (!Number.isFinite(top)) for (let i = shift - 1; i >= s - 1; i--) if (b[i].c < b[i].o) { top = b[i].o; bot = b[i].l; break; }
    if (top > bot) out.push({ s, shift, top, bot, low });
    s = shift;
  }
  ZM.set(key, out); return out;
}
const D1_ = { trend: ["none", "h1", "4h"], entry: ["react", "limit"], rr: [1.5, 2, 3], k: [2, 3], from: [0, 7] };
function smc1(p: any): Cand[] {
  const out: Cand[] = [];
  for (const sd of [1, -1]) {
    const b = B(sd), n = b.length;
    for (const z of smcZones(sd, p.k)) {
      const ok = (i: number) => inH(i, p.from, 18) && trendOk(p.trend, i, sd), buf = 0.02 * CTX.atrD[z.shift];
      if (p.entry === "react") {
        for (let x = z.shift + 1; x <= Math.min(n - 1, z.shift + 16); x++) {
          if (b[x].l < z.low) break;
          if (b[x].l > z.top) continue;
          if (b[x].c > z.top && b[x].c > b[x].o) { if (ok(x)) out.push({ i: x, side: sd, stop: sd * (z.low - buf), rr: p.rr }); break; }
        }
      } else if (ok(z.shift)) {
        const st = z.low - buf;
        out.push({ i: z.shift, side: sd, limit: sd * z.top, stop: sd * st, rr: p.rr, until: CTX.t[z.shift] + 17 * M15, cancelAt: sd * (z.top + p.rr * (z.top - st)) });
      }
    }
  }
  return out.sort((a, b) => a.i - b.i);
}

// ───────────────────────────── 2) ICT Silver Bullet ─────────────────────────────
const D2_ = { win: ["LDN", "NY", "both"], entry: ["top", "ce"], tgt: ["liq", 1.5, 2, 3], k: [2, 3] };
function silver(p: any): Cand[] {
  const out: Cand[] = [], wins = p.win === "both" ? [7, 15] : p.win === "LDN" ? [7] : [15], { t } = CTX;
  for (const D of CTX.days) for (const w of wins) {
    const a = D.d0 + (w - 1) * H, w0 = D.d0 + w * H, w1 = w0 + H;
    let best: Cand | null = null;
    for (const sd of [1, -1]) {
      const b = B(sd), { lo: L } = FR(p.k, sd); let s = -1, ext = Infinity;
      for (let i = Math.max(D.i0, 1); i < D.i1 && t[i] < w1; i++) {
        if (t[i] < a) continue;
        if (s < 0) {
          let lv = NaN; for (let q = i - p.k - 1; q >= Math.max(0, i - 32); q--) if (L[q]) { lv = b[q].l; break; }
          if (b[i].l < lv && b[i - 1].l >= lv) { s = i; ext = b[i].l; }
          continue;
        }
        ext = Math.min(ext, b[i].l);
        if (t[i] < w0 || i - 2 < s || !(b[i].l > b[i - 2].h)) continue;
        const atr = CTX.atrD[i], lim = p.entry === "ce" ? (b[i].l + b[i - 2].h) / 2 : b[i].l, st = ext - 0.02 * atr;
        const c: Cand = { i, side: sd, limit: sd * lim, stop: sd * st, until: w1 + H };
        if (p.tgt === "liq") { const L2 = liqAbove(sd, p.k, i, lim); if (!Number.isFinite(L2)) break; Object.assign(c, { target: sd * Math.min(L2, lim + 5 * (lim - st)), minRR: MIN_RR_ABS, cancelAt: sd * L2 }); }
        else Object.assign(c, { rr: p.tgt, cancelAt: sd * (lim + p.tgt * (lim - st)) });
        if (!best || i < best.i) best = c;
        break;
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.i - b.i);
}

// ───────────────────────────── 3) ICT Judas swing / Asian range sweep ─────────────────────────────
const D3_ = { mss: ["inside", "swing"], tgt: ["opp", 1.5, 2, 3], trend: ["none", "4h"], end: [10, 12] };
function judas(p: any): Cand[] {
  const out: Cand[] = [], { t, m15 } = CTX;
  for (const D of CTX.days) {
    let n = 0, hi = -Infinity, lo = Infinity;
    for (let i = D.i0; i < D.i1 && t[i] < D.d0 + 7 * H; i++) { hi = Math.max(hi, m15[i].high); lo = Math.min(lo, m15[i].low); n++; }
    if (n < 24) continue;
    let best: Cand | null = null;
    for (const sd of [1, -1]) {
      const b = B(sd), { hi: Hh } = FR(2, sd), AL = sd > 0 ? lo : -hi, AH = sd > 0 ? hi : -lo;
      let s = -1, ext = Infinity;
      for (let i = D.i0; i < D.i1 && t[i] < D.d0 + p.end * H; i++) {
        if (t[i] < D.d0 + 7 * H) continue;
        if (s < 0) { if (b[i].l < AL) { s = i; ext = b[i].l; } else continue; }
        ext = Math.min(ext, b[i].l);
        if (!(b[i].c > AL)) continue;
        if (p.mss === "swing") { let ref = NaN; for (let q = i - 3; q >= Math.max(0, i - 96); q--) if (Hh[q]) { ref = b[q].h; break; } if (!(b[i].c > ref)) continue; }
        if (trendOk(p.trend, i, sd)) {
          const st = ext - 0.02 * CTX.atrD[i], c: Cand = { i, side: sd, stop: sd * st };
          if (p.tgt === "opp") Object.assign(c, { target: sd * AH, minRR: MIN_RR_ABS }); else c.rr = p.tgt;
          if (!best || i < best.i) best = c;
        }
        break;
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.i - b.i);
}

// ───────────────────────────── 4) ICT OTE ─────────────────────────────
const D4_ = { fib: [0.62, 0.705, 0.79], tgt: ["e27", "e62", 1.5, 2, 3], k: [2, 3] };
function ote(p: any): Cand[] {
  const out: Cand[] = [], k = p.k;
  for (const sd of [1, -1]) {
    const b = B(sd), { hi } = FR(k, sd), n = b.length;
    let ref = -1;
    for (let m = k + 2; m < n - k; m++) {
      if (hi[m - k - 1]) ref = m - k - 1;
      if (ref < 0 || !(b[m].c > b[ref].h && b[m - 1].c <= b[ref].h) || sgn(CTX.four[m]) !== sd) continue;
      let origin = Infinity; for (let j = ref; j <= m; j++) origin = Math.min(origin, b[j].l);
      let h0 = -1; for (let j = m; j <= Math.min(n - 1 - k, m + 24); j++) if (hi[j]) { h0 = j; break; }
      if (h0 < 0) continue;
      const dec = h0 + k;
      let dead = false; for (let j = m; j <= dec; j++) if (b[j].l < origin) dead = true;
      if (dead) continue;
      m = dec;
      if (!inH(dec, 7, 18)) continue;
      const legH = b[h0].h, leg = legH - origin, lim = legH - p.fib * leg, st = origin - 0.02 * CTX.atrD[dec];
      const c: Cand = { i: dec, side: sd, limit: sd * lim, stop: sd * st, until: CTX.t[dec] + 32 * M15, cancelAt: sd * legH };
      if (p.tgt === "e27" || p.tgt === "e62") Object.assign(c, { target: sd * (legH + (p.tgt === "e27" ? 0.27 : 0.62) * leg), minRR: MIN_RR_ABS }); else c.rr = p.tgt;
      out.push(c);
    }
  }
  return out.sort((a, b) => a.i - b.i);
}

// ───────────────────────────── 5) Fibonacci 61.8% pullback in the H1 trend ─────────────────────────────
const D5_ = { tf: ["m15k3", "h1k2"], stop: ["origin", "bar"], tgt: ["high", 1.5, 2, 3], trend: ["h1dir", "h1+4h"] };
function fib(p: any): Cand[] {
  const out: Cand[] = [], { t } = CTX, n = t.length;
  for (const sd of [1, -1]) {
    const b = B(sd);
    // confirmed swing points of the leg timeframe, with the M15 index at which each becomes known
    let pts: { conf: number; idx: number; px: number; hi: boolean }[] = [];
    if (p.tf === "m15k3") { const f = FR(3, sd); for (let i = 0; i < n - 3; i++) { if (f.hi[i]) pts.push({ conf: i + 3, idx: i, px: b[i].h, hi: true }); if (f.lo[i]) pts.push({ conf: i + 3, idx: i, px: b[i].l, hi: false }); } }
    else {
      const hb = sd > 0 ? CTX.h1up : CTX.h1dn, f = fractals(hb, 2, `h1:2:${sd}`), first = new Map<number, number>();
      CTX.h1c.forEach((j, i) => { if (!first.has(j)) first.set(j, i); });
      for (let j = 0; j < hb.length - 2; j++) { const c = first.get(j + 2); if (c === undefined) continue; if (f.hi[j]) pts.push({ conf: c, idx: j, px: hb[j].h, hi: true }); if (f.lo[j]) pts.push({ conf: c, idx: j, px: hb[j].l, hi: false }); }
    }
    pts = pts.sort((a, c) => a.conf - c.conf || a.idx - c.idx);
    let k = 0, lastH: (typeof pts)[0] | null = null, legL = NaN, legKey = -1, used = -1;
    const lows: (typeof pts)[0][] = [];
    for (let i = 0; i < n; i++) {
      while (k < pts.length && pts[k].conf <= i) {
        const q = pts[k++];
        if (!q.hi) { lows.push(q); continue; }
        lastH = q; legL = NaN;
        for (let z = lows.length - 1; z >= 0; z--) if (lows[z].idx < q.idx) { legL = lows[z].px; break; }
        legKey = q.idx;
      }
      if (!lastH || !(lastH.px > legL) || used === legKey) continue;
      if (b[i].l < legL) { used = legKey; continue; } // origin broken: leg dead
      const lvl = lastH.px - 0.618 * (lastH.px - legL);
      if (!(b[i].l <= lvl && b[i].c > lvl && b[i].c > b[i].o) || !inH(i, 7, 18) || !trendOk(p.trend, i, sd)) continue;
      used = legKey;
      const atr = CTX.atrD[i], st = p.stop === "origin" ? legL - 0.02 * atr : b[i].l - 0.02 * atr, c: Cand = { i, side: sd, stop: sd * st };
      if (p.tgt === "high") Object.assign(c, { target: sd * lastH.px, minRR: MIN_RR_ABS }); else c.rr = p.tgt;
      out.push(c);
    }
  }
  return out.sort((a, b) => a.i - b.i);
}

// ───────────────────────────── 6) Volume Profile — TPO (time at price) approximation ─────────────────────────────
/** Value area from per-bin TPO counts: POC = most time (tie → nearest the middle), expand to the busier neighbour until ≥ 70%. */
function valueArea(cnt: number[]) {
  const tot = cnt.reduce((s, x) => s + x, 0), mid = (cnt.length - 1) / 2;
  let poc = 0; cnt.forEach((x, j) => { if (x > cnt[poc] || (x === cnt[poc] && Math.abs(j - mid) < Math.abs(poc - mid))) poc = j; });
  let lo = poc, hi = poc, sum = cnt[poc];
  while (sum < 0.7 * tot) { const up = hi + 1 < cnt.length ? cnt[hi + 1] : -1, dn = lo > 0 ? cnt[lo - 1] : -1; if (up >= dn) sum += cnt[++hi]; else sum += cnt[--lo]; }
  return { poc, lo, hi };
}
const VAM = new Map<number, { vah: number; val: number; poc: number } | null>();
function vaFor(di: number) {
  if (VAM.has(di)) return VAM.get(di)!;
  const D = CTX.days[di], P = CTX.days[di - 1], { m15 } = CTX, bs = CTX.atrD[D.i0] / 40;
  let v: { vah: number; val: number; poc: number } | null = null;
  if (P && P.i1 - P.i0 >= 40 && bs > 0 && D.d0 - P.d0 <= 4 * DAY) {
    let lo = Infinity; for (let i = P.i0; i < P.i1; i++) lo = Math.min(lo, m15[i].low);
    const b0 = Math.floor(lo / bs), cnt: number[] = [];
    for (let i = P.i0; i < P.i1; i++) for (let q = Math.floor(m15[i].low / bs); q <= Math.floor(m15[i].high / bs); q++) cnt[q - b0] = (cnt[q - b0] ?? 0) + 1;
    for (let q = 0; q < cnt.length; q++) cnt[q] ??= 0;
    const z = valueArea(cnt);
    v = { vah: (b0 + z.hi + 1) * bs, val: (b0 + z.lo) * bs, poc: (b0 + z.poc + 0.5) * bs };
  }
  VAM.set(di, v); return v;
}
const D6A = { ref: [0, 7], stop: ["bar", "wide"], tgt: ["poc", 1.5, 2, 3] };
function vpReject(p: any): Cand[] {
  const out: Cand[] = [], { t, m15 } = CTX;
  CTX.days.forEach((D, di) => {
    const v = vaFor(di); if (!v) return;
    let r = D.i0; while (r < D.i1 && t[r] < D.d0 + p.ref * H) r++;
    if (r >= D.i1 || !(m15[r].open > v.val && m15[r].open < v.vah)) return;
    const done = { 1: false, [-1]: false } as Record<number, boolean>;
    for (let i = r; i < D.i1 && t[i] < D.d0 + 18 * H; i++) {
      const b = m15[i], atr = CTX.atrD[i];
      for (const sd of [1, -1]) {
        const edge = sd > 0 ? v.val : v.vah;
        if (done[sd] || !(sd > 0 ? b.low <= edge && b.close > edge && b.close > b.open : b.high >= edge && b.close < edge && b.close < b.open)) continue;
        done[sd] = true;
        const ext = sd > 0 ? b.low : b.high, c: Cand = { i, side: sd, stop: ext - sd * (p.stop === "bar" ? 0.02 : 0.1) * atr };
        if (p.tgt === "poc") Object.assign(c, { target: v.poc, minRR: MIN_RR_ABS }); else c.rr = p.tgt;
        out.push(c);
      }
    }
  });
  return out.sort((a, b) => a.i - b.i);
}
const D6B = { ref: [0, 7], stop: ["edge", "ext"], tgt: ["opp", 1.5, 2, 3] };
function vp80(p: any): Cand[] {
  const out: Cand[] = [], { t, m15 } = CTX;
  CTX.days.forEach((D, di) => {
    const v = vaFor(di); if (!v) return;
    let r = D.i0; while (r < D.i1 && t[r] < D.d0 + p.ref * H) r++;
    if (r >= D.i1) return;
    const o = m15[r].open, sd = o > v.vah ? -1 : o < v.val ? 1 : 0;
    if (!sd) return;
    let run = 0, ext = sd < 0 ? -Infinity : Infinity;
    for (let i = r; i < D.i1 && t[i] < D.d0 + 18 * H; i++) {
      const b = m15[i], atr = CTX.atrD[i];
      ext = sd < 0 ? Math.max(ext, b.high) : Math.min(ext, b.low);
      run = b.close > v.val && b.close < v.vah ? run + 1 : 0;
      if (run < 2) continue;
      const c: Cand = { i, side: sd, stop: p.stop === "edge" ? (sd < 0 ? v.vah + 0.1 * atr : v.val - 0.1 * atr) : ext - sd * 0.02 * atr };
      if (p.tgt === "opp") Object.assign(c, { target: sd < 0 ? v.val : v.vah, minRR: MIN_RR_ABS }); else c.rr = p.tgt;
      out.push(c);
      break;
    }
  });
  return out.sort((a, b) => a.i - b.i);
}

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
function grid(dims: Record<string, readonly (string | number)[]>, gen: (p: any) => Cand[], rule: string, label: string): Var[] {
  const keys = Object.keys(dims);
  let combos: number[][] = [[]];
  for (const k of keys) combos = combos.flatMap((c) => dims[k].map((_, j) => [...c, j]));
  const vars: Var[] = combos.map((idx) => {
    const p = Object.fromEntries(keys.map((k, d) => [k, dims[k][idx[d]]])), cands = gen(p);
    const per = SPREADS.map((sp) => { const ts = runC(rule, sp, cands); return { ...split(ts), ts }; });
    const robust = per.every((q) => good(q.a) && good(q.b));
    const ret = per.every((q) => q.a.avg > 0.05 && q.b.avg > 0.05 && q.a.pf > 1.1 && q.b.pf > 1.1 && q.a.n >= MIN_N && q.b.n >= MIN_N);
    return { p, idx, name: keys.map((k, d) => `${k}=${dims[k][idx[d]]}`).join(" "), per, robust, ret, minAvg: Math.min(...per.flatMap((q) => [q.a.avg, q.b.avg])), nb: 0, nbN: 0 };
  });
  for (const v of vars) {
    const nbs = vars.filter((u) => u !== v && u.idx.filter((x, d) => x !== v.idx[d]).length === 1 && u.idx.every((x, d) => Math.abs(x - v.idx[d]) <= 1));
    v.nb = nbs.filter((u) => u.robust).length; v.nbN = nbs.length;
  }
  console.log(`\n${label}\n  ${vars.length} cells · ** = avg R > +0.05, PF > 1.1, n ≥ ${MIN_N}, ≥ ${MIN_PD}/trading day in BOTH periods at BOTH spreads · nb = passing neighbours / neighbours`);
  console.log(`  ${"cell".padEnd(44)} | ${SPREADS.flatMap((s) => [`sp${s.toFixed(2)} · 2019–22`, `sp${s.toFixed(2)} · 2023→`]).map((x) => x.padEnd(CELLH.length)).join(" | ")} | nb`);
  console.log(`  ${"".padEnd(44)} | ${[CELLH, CELLH, CELLH, CELLH].join(" | ")} |`);
  for (const v of vars) console.log(`  ${((v.robust ? "** " : v.ret ? " r " : "   ") + v.name).padEnd(44)} | ${v.per.flatMap((q) => [cell(q.a), cell(q.b)]).join(" | ")} | ${v.nb}/${v.nbN}`);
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
/** Random side from the same entry bar (fill bar for limits), same risk and R target. */
const resim = (x: Trade, side: number, spread: number): Trade | null => {
  const entry = CTX.m15[x.j0].open + side * spread, res = walk(x.j0, side, entry, entry - side * x.risk, entry + side * x.tgtR * x.risk, x.risk, x.exitAt);
  return res ? { ...x, side, entry, r: res.r, end: res.end } : null;
};
function nullTest(ts: Trade[], spread: number, quiet = false) {
  const act = split(ts), av = { a: [] as number[], b: [] as number[], all: [] as number[] };
  for (let s = 1; s <= SEEDS; s++) {
    const rnd = mulberry(s * 7919);
    const q = split(ts.map((x) => resim(x, rnd() < 0.5 ? 1 : -1, spread)).filter((x): x is Trade => !!x));
    for (const k of ["a", "b", "all"] as const) av[k].push(q[k].avg);
  }
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length, p = (k: "a" | "b" | "all") => av[k].filter((y) => y >= act[k].avg).length / SEEDS;
  if (!quiet) for (const k of ["a", "b", "all"] as const) console.log(`      ${(k === "a" ? "19–22" : k === "b" ? "23→" : "all").padEnd(5)} actual avg ${sR(act[k].avg)} PF ${fx(act[k].pf)} | random side mean ${sR(mean(av[k]))} · p = ${p(k).toFixed(3)}`);
  return { a: p("a"), b: p("b"), all: p("all") };
}
function dailyR(ts: Trade[], w: (x: Trade) => number = () => 1) { const m = new Map<string, number>(); for (const x of ts) m.set(dayKey(x.end), (m.get(dayKey(x.end)) ?? 0) + x.r * w(x)); return m; }
function dailyCorr(ref: Trade[], add: Trade[]) {
  const A = dailyR(ref, (x) => sizeFactor(x.d1, x.h4)), Bm = dailyR(add), days: string[] = [];
  for (let d = d0Of(T0); d <= T1; d += DAY) { const wd = new Date(d).getUTCDay(); if (wd >= 1 && wd <= 5) days.push(dayKey(d)); }
  return corr(days.map((k) => A.get(k) ?? 0), days.map((k) => Bm.get(k) ?? 0));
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
const PERIODS: [string, (x: Trade) => boolean][] = [["IS 19–22", (x) => x.at < CUT], ["OOS 23→", (x) => x.at >= CUT]];
function evalAcc(ts: Trade[], a: Acc) {
  return PERIODS.map(([, f], pi) => {
    const q = ts.filter(f);
    return DD_TARGETS.map((d) => { const pct = eqRisk(q, d, a), z = account(q, pct, a); return { pct, cagr: 100 * (Math.pow(z.bal / START, 1 / YEARS[pi + 1]) - 1) }; });
  });
}
const monthShareR = (ts: Trade[]) => { const m = new Map<string, number>(); for (const x of ts) m.set(monthKey(x.end), (m.get(monthKey(x.end)) ?? 0) + x.r); return (100 * MONTHS.filter((k) => (m.get(k) ?? 0) > 0).length) / MONTHS.length; };

// ───────────────────────────── self-check ─────────────────────────────
function selfCheck() {
  const z = valueArea([1, 2, 8, 3, 1, 1]); // total 16, POC bin 2; 70% = 11.2 → 8+3 = 11, +2 = 13
  console.assert(z.poc === 2 && z.lo === 1 && z.hi === 3, "value area");
  const e = ema([10, 10, 10, 20], 3); console.assert(e[3] === 15, "ema");
}

// ───────────────────────────── main ─────────────────────────────
function main() {
  const m15 = load("m15", "EU").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = load("h4", "EU"), d1 = load("d1", "EU");
  const t = m15.map((c) => c.time.getTime()), dec = t.map((x) => x + M15);
  const h1: Candle[] = [], h1t: number[] = [];
  m15.forEach((c, i) => { const hs = Math.floor(t[i] / H) * H; if (h1t.at(-1) !== hs) { h1t.push(hs); h1.push({ time: new Date(hs), open: c.open, high: c.high, low: c.low, close: c.close }); } else { const z = h1.at(-1)!; z.high = Math.max(z.high, c.high); z.low = Math.min(z.low, c.low); z.close = c.close; } });
  const hc = h1.map((c) => c.close), e50 = ema(hc, 50), e200 = ema(hc, 200);
  const dirH = h1.map((c, j) => (j < 53 ? 0 : c.close > e50[j] && e50[j] > e50[j - 3] ? 1 : c.close < e50[j] && e50[j] < e50[j - 3] ? -1 : 0));
  const prH = h1.map((c, j) => (j < 200 ? 0 : e50[j] > e200[j] && c.close > e50[j] ? 1 : e50[j] < e200[j] && c.close < e50[j] ? -1 : 0)); // the 2026-11-24 "1h trend"
  const h1c: number[] = []; { let j = -1; for (let i = 0; i < t.length; i++) { while (j + 1 < h1t.length && h1t[j + 1] + H <= dec[i]) j++; h1c.push(j); } }
  const days: Ctx["days"] = [];
  t.forEach((x, i) => { const d = d0Of(x); if (days.at(-1)?.d0 !== d) days.push({ d0: d, i0: i, i1: i + 1 }); else days.at(-1)!.i1 = i + 1; });
  CTX = {
    m15, t, daily: alignClosed(dec, d1, scoreSeries(d1), "1day"), four: alignClosed(dec, h4, scoreSeries(h4), "4h"), atrD: alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN),
    h1, h1c, h1dir: h1c.map((j) => (j >= 0 ? dirH[j] : 0)), h1pr: h1c.map((j) => (j >= 0 ? prH[j] : 0)), up: toBars(m15, 1), dn: toBars(m15, -1), h1up: toBars(h1, 1), h1dn: toBars(h1, -1), days,
  };
  selfCheck();
  T0 = t[0]; T1 = t.at(-1)!;
  const A0 = Date.UTC(2018, 11, 31), wk = new Map<number, number>();
  for (const x of t) { const k = Math.floor((x - A0) / WK); wk.set(k, (wk.get(k) ?? 0) + 1); }
  const coveredW = (a: number, b: number) => [...wk].filter(([k, n]) => n >= 300 && A0 + k * WK >= a && A0 + k * WK < b).length;
  WEEKS = { a: coveredW(T0, CUT), b: coveredW(CUT, T1 + 1), all: coveredW(T0, T1 + 1) };
  YEARS = [WEEKS.all, WEEKS.a, WEEKS.b].map((w) => (w * WK) / YR);
  for (let d = new Date(Date.UTC(new Date(T0).getUTCFullYear(), new Date(T0).getUTCMonth(), 1)); d.getTime() <= T1; d.setUTCMonth(d.getUTCMonth() + 1)) MONTHS.push(monthKey(d.getTime()));
  { const mc = new Map<string, number>(); t.forEach((x) => mc.set(monthKey(x), (mc.get(monthKey(x)) ?? 0) + 1)); MONTHS = MONTHS.filter((m) => (mc.get(m) ?? 0) >= 1200); }
  console.log(`DATA: JustMarkets M15 ${dayKey(T0)} → ${dayKey(T1)} (${m15.length} bars; no volume column → Volume Profile = TPO time-at-price; M15 is coarse for Silver Bullet, ICT uses 1–5m). Trading days IS ${WEEKS.a * 5} / OOS ${WEEKS.b * 5}.`);

  const LIVE = SPREADS.map(live);
  for (const [si, sp] of SPREADS.entries()) { const q = split(LIVE[si]); console.log(`LIVE sp ${sp.toFixed(2)}: IS ${cell(q.a)} | OOS ${cell(q.b)}`); }

  // 0) the 2026-11-24 result, re-run on broker candles with this machinery (next-open entry, spread, flat 20:00)
  console.log(`\n0) PRIOR RE-TEST — src/lib/analysis/smc.ts findSmcSetups on broker M15, signals any hour, entry next open ± spread, flat 20:00 UTC (prior: site candles, 96-bar hold, $0.30 cost)`);
  console.log(`  ${"variant".padEnd(34)} | ${SPREADS.flatMap((s) => [`sp${s.toFixed(2)} · 2019–22`, `sp${s.toFixed(2)} · 2023→`, `sp${s.toFixed(2)} · 2023-11→ (prior window)`]).map((x) => x.padEnd(CELLH.length)).join(" | ")}`);
  for (const [lab, o] of [["reaction RR2", { reaction: true, rr: 2 }], ["reaction RR3", { reaction: true, rr: 3 }], ["reaction RR2 swing3", { reaction: true, rr: 2, swing: 3 }]] as const) {
    const S = findSmcSetups(m15, o);
    for (const [fl, f] of [["no filter", () => true], ["with 1h trend", (s: (typeof S)[0]) => CTX.h1pr[s.at] === (s.side === "BUY" ? 1 : -1)]] as const) {
      const cands: Cand[] = S.filter(f).map((s) => ({ i: s.at, side: s.side === "BUY" ? 1 : -1, stop: s.stop, rr: o.rr }));
      const cols = SPREADS.flatMap((sp) => { const ts = runC("prior", sp, cands), q = split(ts); return [cell(q.a), cell(q.b), cell(stats(ts.filter((x) => x.at >= SITE), (T1 - SITE) / WK))]; });
      console.log(`  ${(lab + " · " + fl).padEnd(34)} | ${cols.join(" | ")}`);
    }
  }

  type Idea = { label: string; dims: Record<string, readonly (string | number)[]>; gen: (p: any) => Cand[]; desc: string };
  const IDEAS: Idea[] = [
    { label: "smc-zone", dims: D1_, gen: smc1, desc: "1) SMC SWEEP → MSS → OB/FVG RETEST — swing low (k) swept & reclaimed ≤ 2 bars, close above the prior swing high ≤ 12 bars, nearest FVG else last opposite candle; react = close back out of the zone (≤ 16 bars, entry next open), limit = at the zone edge from the MSS close (16 bars, cancel at target); stop sweep extreme ∓ 0.02·dATR; trend none / H1 EMA50-200 / 4h score; signals from `from`h to 18h" },
    { label: "silver-bullet", dims: D2_, gen: silver, desc: "2) ICT SILVER BULLET — window 07–08 (LDN) / 15–16 (NY) UTC; first fresh sweep of the most recent confirmed swing (≤ 8 h back) from 1 h before the window, then the first opposite FVG completed inside the window; limit at FVG top or CE, valid to window end + 1 h; stop beyond sweep extreme; target R or nearest untaken opposing swing (≥ 1R, cap 5R)" },
    { label: "judas", dims: D3_, gen: judas, desc: "3) ICT JUDAS / ASIAN RANGE SWEEP — Asian 00–07 UTC range; 07–end a bar takes one side, then a close back inside (mss=inside) or back inside AND beyond the last confirmed M15 swing (mss=swing) → toward the other side; stop beyond sweep extreme; target other side of the range (≥ 1R) or R; first trigger of the day" },
    { label: "ote", dims: D4_, gen: ote, desc: "4) ICT OTE — close through the last swing high (k) in the 4h-score direction = MSS; impulse leg = lowest low since that swing → first fractal high after the MSS (confirmed, decision 07–18); limit at fib retracement, stop beyond 100%, cancel on a new leg high or after 8 h; target −0.27 / −0.62 extension or R" },
    { label: "fib618", dims: D5_, gen: fib, desc: "5) FIB 61.8% PULLBACK — last confirmed fractal leg (M15 k3 or H1 k2) low→high in the H1 EMA50 trend (± 4h score); M15 bar wicks through 61.8% and closes back above as a trend candle (07–18); stop beyond leg origin or the bar; target the leg high (≥ 1R) or R; one per leg" },
    { label: "vp-reject", dims: D6A, gen: vpReject, desc: "6a) TPO VALUE-AREA REJECTION — prior UTC day's time-at-price profile (bin = dATR/40, VA 70%, POC); day opens (ref h) inside VA; bar tests VAH/VAL and closes back inside as a rejection candle → target POC (≥ 1R) or R; stop bar extreme ± 0.02/0.1·dATR; one per side per day, to 18h" },
    { label: "vp-80", dims: D6B, gen: vp80, desc: "6b) TPO 80% RULE — open (ref h) outside the prior VA; 2 consecutive M15 closes back inside → toward the opposite VA edge (≥ 1R) or R; stop VA edge ± 0.1·dATR or day extreme ± 0.02·dATR; one per day, to 18h" },
  ];
  const res: { label: string; v: Var; med: Var; ok: boolean; nPass: number; nCells: number; plateau: boolean; pB: number[]; pM: number[]; corr: string }[] = [];
  for (const idea of IDEAS) {
    const vars = grid(idea.dims, idea.gen, idea.label, idea.desc);
    const { v, robust, plateau } = pick(vars), med = [...vars].sort((a, b) => a.minAvg - b.minAvg)[vars.length >> 1];
    const nPass = vars.filter((u) => u.robust).length;
    console.log(`\n  ${idea.label.toUpperCase()} — ${robust ? "best passing cell" : "NO PASSING CELL; best by worst-column avg R (info)"}: ${v.name} · neighbours ${v.nb}/${v.nbN} → plateau ${plateau ? "yes" : "no"} · median cell: ${med.name}`);
    const pB: number[] = [], pM: number[] = [];
    for (const [si, sp] of SPREADS.entries()) {
      console.log(`    sp ${sp.toFixed(2)} best cell · daily-R corr with live ${fx(dailyCorr(LIVE[si], v.per[si].ts))} · null ${SEEDS} seeds:`);
      pB.push(nullTest(v.per[si].ts, sp).b);
      pM.push(nullTest(med.per[si].ts, sp, true).b);
    }
    const ok = robust && plateau && pB.every((p) => p < 0.05);
    console.log(`    → ${idea.label}: ${ok ? "PASS" : "FAIL"} (cells ${nPass}/${vars.length}, plateau ${plateau ? "yes" : "no"}, p OOS best ${pB.map((p) => p.toFixed(3)).join("/")}, median cell ${pM.map((p) => p.toFixed(3)).join("/")})`);
    res.push({ label: idea.label, v, med, ok, nPass, nCells: vars.length, plateau, pB, pM, corr: fx(dailyCorr(LIVE[0], v.per[0].ts)) });
  }

  console.log("\nSUMMARY (best cell; avgR/PF IS · OOS at sp0.30 | sp0.50; p = random-side OOS p at sp0.30/0.50 for best | median cell)");
  for (const r of res) {
    const q = r.v.per;
    console.log(`  ${r.label.padEnd(13)} ${r.ok ? "PASS" : "fail"} cells ${String(r.nPass).padStart(2)}/${r.nCells} | ${r.v.name} | ${sR(q[0].a.avg)}/${fx(q[0].a.pf)} · ${sR(q[0].b.avg)}/${fx(q[0].b.pf)} | ${sR(q[1].a.avg)}/${fx(q[1].a.pf)} · ${sR(q[1].b.avg)}/${fx(q[1].b.pf)} | /day ${fx(q[0].a.pd)}·${fx(q[0].b.pd)} | p ${r.pB.map((p) => p.toFixed(3)).join("/")} | med ${r.pM.map((p) => p.toFixed(3)).join("/")} | corr ${r.corr}`);
  }
  for (const r of res.filter((x) => x.ok)) {
    console.log(`\nPASS DETAIL — ${r.label}: ${r.v.name}`);
    for (const [si, sp] of SPREADS.entries()) {
      const ts = r.v.per[si].ts, q = split(ts);
      console.log(`  sp ${sp.toFixed(2)}: /day ${fx(q.all.pd)} win ${q.all.win.toFixed(0)}% avg ${sR(q.all.avg)} PF ${fx(q.all.pf)} maxDD ${q.all.dd.toFixed(1)}R | profitable months (R) ${monthShareR(ts).toFixed(0)}% | daily-R corr with live ${fx(dailyCorr(LIVE[si], ts))}`);
      const base = evalAcc(LIVE[si], LIVE_ACC), comb = evalAcc([...LIVE[si], ...ts].sort((a, b) => a.entryT - b.entryT || a.at - b.at), { ...LIVE_ACC, wNew: 0.5 });
      for (const [pi] of PERIODS.entries()) console.log(`    ${PERIODS[pi][0].padEnd(9)} ${DD_TARGETS.map((d, di) => `@DD ${d}%: live CAGR ${base[pi][di].cagr.toFixed(1)}% → +new×0.5 ${comb[pi][di].cagr.toFixed(1)}%`).join(" ; ")}`);
    }
  }
}
main();
