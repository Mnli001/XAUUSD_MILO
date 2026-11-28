/**
 * Robustness of the live system (research only): anchored walk-forward on 3 params, Monte Carlo trade resampling,
 * deflated Sharpe. Trade/account machinery copied from scripts/export-equity-curves.ts (its main() writes the site
 * JSON on import, so it cannot be imported): news skip, 3-position cap, swap, 0.01-lot rounding, sizeFactor, ×0.5 same-dir.
 *   npx tsx --env-file=.env scripts/robustness-check.ts
 */
import { eq } from "drizzle-orm";
import { load } from "./broker-data";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries, DEFAULT_PARAMS } from "../src/lib/bot/strategy";
import { SESSION_RULES, sizeFactor, type SessionRule } from "../src/lib/setup/sessionRules";
import { db, schema, closeDb } from "../src/lib/db";

const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, HOLE = 4 * DAY;
const START = 1500, SPREAD = 0.3, SAME_DIR_MUL = 0.5, POSITION_CAP = 3, SWAP_PER_OZ_NIGHT = 0.25, SMALL_ACCOUNT_X = 1.2, LOT_STEP = 0.01, OZ_PER_LOT = 100;
const NEWS_BEFORE = DEFAULT_PARAMS.newsBeforeMin * 6e4, NEWS_AFTER = DEFAULT_PARAMS.newsAfterMin * 6e4;
const GRID = { minStopAtr: [0.15, 0.2, 0.25, 0.3, 0.35], asianRR: [2.5, 3, 3.5], nyScore: [25, 35, 45] };
const LIVE = { minStopAtr: 0.25, asianRR: 3, nyScore: 35 };
const N_SIMS = 5000, TRADES_PER_MONTH = 6.5, N_TRIALS = 150;

// ───────── machinery (verbatim from export-equity-curves.ts) ─────────
type Ctx = { m15: Candle[]; t: number[]; daily: (number | null)[]; four: (number | null)[]; atrD: number[]; news: number[]; newsFrom: number };
let CTX: Ctx;
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const hourOf = (d: Date) => d.getUTCHours() + d.getUTCMinutes() / 60;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const yearOf = (ms: number) => new Date(ms).getUTCFullYear();
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
const rolloverOf = (d0: number) => { const y = new Date(d0).getUTCFullYear(), noon = d0 + 12 * H; return d0 + (noon >= lastSunday(y, 2) && noon < lastSunday(y, 9) ? 21 : 22) * H; };
function swapNights(entryT: number, end: number) {
  let n = 0;
  for (let d0 = Date.parse(`${dayKey(entryT)}T00:00:00Z`); d0 < end; d0 += DAY) { const r = rolloverOf(d0); if (r > entryT && r < end) n += new Date(d0).getUTCDay() === 3 ? 3 : 1; }
  return n;
}
const inNews = (at: number) => { for (const n of CTX.news) { if (n - NEWS_BEFORE > at) break; if (at <= n + NEWS_AFTER) return true; } return false; };
type Trade = { r: number; at: number; entryT: number; end: number; rule: string; side: number; d1: number; h4: number; riskPx: number; nights: number; news: boolean };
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
function ruleTrades(rule: SessionRule): Trade[] {
  const { m15, t } = CTX, out: Trade[] = [];
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  for (let i = 0; i < m15.length - 1; i++) {
    const b = m15[i], k = dayKey(t[i]);
    if (k !== day) { day = k; hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = hourOf(b.time);
    if (h >= rule.rangeFrom && h < rule.rangeTo) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; continue; }
    if (done || h < rule.rangeTo || h >= rule.entryTo || n < rule.minBars) continue;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side) continue;
    const d = CTX.daily[i], f = CTX.four[i];
    if (sgn(d) !== side || sgn(f) !== side) continue;
    done = true;
    const news = inNews(t[i] + M15), mid = (hi + lo) / 2, R0 = Math.abs(b.close - mid);
    if (!(R0 >= rule.minStopAtr * CTX.atrD[i])) continue;
    if (rule.minDailyScore && Math.abs(d!) < rule.minDailyScore) continue;
    const nx = m15[i + 1];
    if (side * (nx.open - mid) <= 0) continue;
    const d0 = Date.parse(`${k}T00:00:00Z`), fri = new Date(d0).getUTCDay() === 5;
    const exitAt = rule.exit === "same20" || fri ? d0 + 20 * H : d0 + 31 * H;
    const entry = nx.open + side * SPREAD, risk = side * (entry - mid);
    if (!(risk > 0.2)) continue;
    const res = walk(i + 1, side, entry, mid, entry + side * rule.rr * risk, risk, exitAt);
    if (res) out.push({ r: res.r, at: t[i], entryT: t[i + 1], end: res.end, rule: rule.id, side, d1: d!, h4: f!, riskPx: risk, nights: swapNights(t[i + 1], res.end), news });
  }
  return out;
}
const netR = (x: Trade) => x.r - (SWAP_PER_OZ_NIGHT * x.nights) / x.riskPx;
const floorLots = (v: number) => Math.floor(v / LOT_STEP + 1e-9) * LOT_STEP;
/** NEW model account (cap, lots, swap, 1.2× small-account skip); pct < 0 = R-only cap pass. Also returns each taken trade's return on balance. */
function account(ts: Trade[], pct: number) {
  let bal = START, pk = START, dd = 0;
  const open: { side: number; usd: number; end: number }[] = [], taken: Trade[] = [], frac: number[] = [];
  const closeUntil = (tm: number) => {
    open.sort((a, b) => a.end - b.end);
    while (open.length && open[0].end <= tm) { const q = open.shift()!; bal += q.usd; pk = Math.max(pk, bal); dd = Math.max(dd, (100 * (pk - bal)) / pk); }
  };
  for (const x of ts) {
    closeUntil(x.entryT);
    if (open.length >= POSITION_CAP) continue;
    const mul = sizeFactor(x.d1, x.h4) * (open.some((o) => o.side === x.side) ? SAME_DIR_MUL : 1);
    const riskUsd = (Math.max(pct, 0) / 100) * bal;
    const minRisk = LOT_STEP * OZ_PER_LOT * x.riskPx, want = riskUsd * Math.max(0.25, Math.min(2, mul));
    if (pct > 0 && minRisk > SMALL_ACCOUNT_X * want + 1e-9) continue;
    let lots = floorLots(riskUsd / (x.riskPx * OZ_PER_LOT));
    if (lots < LOT_STEP - 1e-9) lots = LOT_STEP;
    const l2 = floorLots(lots * mul);
    lots = l2 >= LOT_STEP - 1e-9 ? l2 : lots;
    const usd = pct < 0 ? 0 : lots * OZ_PER_LOT * x.riskPx * netR(x);
    taken.push(x); frac.push(usd / bal);
    open.push({ end: x.end, usd, side: x.side });
  }
  closeUntil(Infinity);
  return { bal, dd, ret: (100 * (bal - START)) / START, taken, frac };
}

// ───────── helpers ─────────
type P = typeof LIVE;
const rulesOf = (p: P) => SESSION_RULES.map((r) => ({ ...r, minStopAtr: p.minStopAtr, rr: r.id === "asian-breakout" ? p.asianRR : r.rr, minDailyScore: r.id.startsWith("ny-") ? p.nyScore : r.minDailyScore }));
/** Live trade list for params p: news-window signals dropped, then the 3-position cap. */
const tradesOf = (p: P) => account(rulesOf(p).flatMap(ruleTrades).sort((a, b) => a.entryT - b.entryT || a.at - b.at).filter((x) => !x.news), -1).taken;
const key = (p: P) => `${p.minStopAtr}/${p.asianRR}/${p.nyScore}`;
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const pct = (a: number[], q: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const sumR = (q: Trade[]) => q.reduce((s, x) => s + netR(x), 0);
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
// Φ via Abramowitz-Stegun erf (7.1.26), Φ⁻¹ by bisection on it
const Phi = (z: number) => { const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x); const e = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x); return 0.5 * (1 + Math.sign(z) * e); };
const PhiInv = (p: number) => { let lo = -10, hi = 10; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
console.assert(Math.abs(Phi(1.959964) - 0.975) < 1e-6 && Math.abs(PhiInv(0.975) - 1.959964) < 1e-4, "normal cdf self-check");

async function main() {
  // shortcut: with the DB down the news "skip" filter is off (≈ 2.6% of signals since 2023-11), start Postgres for the exact live model
  let news: number[] = [];
  try {
    const rows = await db.select({ time: schema.economicEvents.time }).from(schema.economicEvents).where(eq(schema.economicEvents.impact, "HIGH"));
    news = rows.map((e) => e.time.getTime()).sort((a, b) => a - b);
  } catch { console.log("WARNING: database unreachable — news skip filter OFF (all signals kept)"); }
  await closeDb().catch(() => {});
  const m15 = load("m15", "EU").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = load("h4", "EU"), d1 = load("d1", "EU");
  const dec = m15.map((c) => c.time.getTime() + M15);
  CTX = { m15, t: m15.map((c) => c.time.getTime()), daily: alignClosed(dec, d1, scoreSeries(d1), "1day"), four: alignClosed(dec, h4, scoreSeries(h4), "4h"), atrD: alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN), news, newsFrom: news.length ? Date.parse(`${dayKey(news[0])}T00:00:00Z`) : Infinity };
  console.log(`DATA ${dayKey(CTX.t[0])} → ${dayKey(CTX.t.at(-1)!)} · ${m15.length} M15 bars`);

  // ── sanity: live params reproduce export-equity-curves (≈ +171%, DD ≈ 7.5% at 1%) ──
  const liveTs = tradesOf(LIVE), live1 = account(liveTs, 1), live2 = account(liveTs, 2);
  console.log(`LIVE ${key(LIVE)}: ${liveTs.length} trades · avg ${(sumR(liveTs) / liveTs.length).toFixed(3)}R · 1%: ${live1.ret.toFixed(1)}% DD ${live1.dd.toFixed(2)}% · 2%: ${live2.ret.toFixed(1)}% DD ${live2.dd.toFixed(2)}%`);

  // ── 1. anchored walk-forward ──
  const combos: P[] = [];
  for (const minStopAtr of GRID.minStopAtr) for (const asianRR of GRID.asianRR) for (const nyScore of GRID.nyScore) combos.push({ minStopAtr, asianRR, nyScore });
  const all = new Map(combos.map((p) => [key(p), tradesOf(p)]));
  console.log("\n1. ANCHORED WALK-FORWARD (train 2019→Y by avg net R/trade, trade Y+1)");
  console.log("  OOS yr | chosen ms/rr/ny | train avgR | OOS n  OOS R  avgR | live n  live R  avgR");
  const picks: P[] = [], wfOos: Trade[] = [], liveOos: Trade[] = [];
  for (let Y = 2021; Y <= 2025; Y++) {
    let best = combos[0], bestAvg = -Infinity;
    for (const p of combos) { const q = all.get(key(p))!.filter((x) => yearOf(x.at) <= Y); const a = sumR(q) / q.length; if (a > bestAvg) { bestAvg = a; best = p; } }
    picks.push(best);
    const o = all.get(key(best))!.filter((x) => yearOf(x.at) === Y + 1), l = liveTs.filter((x) => yearOf(x.at) === Y + 1);
    wfOos.push(...o); liveOos.push(...l);
    console.log(`  ${Y + 1}   | ${key(best).padEnd(15)} | ${bestAvg.toFixed(3).padStart(6)}     | ${String(o.length).padStart(4)} ${sumR(o).toFixed(2).padStart(6)} ${(sumR(o) / o.length).toFixed(3).padStart(6)} | ${String(l.length).padStart(4)} ${sumR(l).toFixed(2).padStart(7)} ${(sumR(l) / l.length).toFixed(3).padStart(6)}`);
  }
  // chained OOS account: each year's trades from its chosen params, sorted, through the live 1% account
  wfOos.sort((a, b) => a.entryT - b.entryT || a.at - b.at);
  const wfA = account(wfOos, 1), lvA = account(liveOos, 1);
  console.log(`  CHAINED 2022→: WF ${wfOos.length} trades ${sumR(wfOos).toFixed(2)}R avg ${(sumR(wfOos) / wfOos.length).toFixed(3)} · 1% ${wfA.ret.toFixed(1)}% DD ${wfA.dd.toFixed(2)}%  |  LIVE ${liveOos.length} trades ${sumR(liveOos).toFixed(2)}R avg ${(sumR(liveOos) / liveOos.length).toFixed(3)} · 1% ${lvA.ret.toFixed(1)}% DD ${lvA.dd.toFixed(2)}%`);
  { const q = all.get("0.25/3/45")!.filter((x) => yearOf(x.at) >= 2022); console.log(`  (ref) fixed 0.25/3/45 2022→: ${q.length} trades ${sumR(q).toFixed(2)}R avg ${(sumR(q) / q.length).toFixed(3)} · 1% ${account(q, 1).ret.toFixed(1)}%`); }
  const wfBeats = sumR(wfOos) > sumR(liveOos) && wfA.ret > lvA.ret;
  const verdicts: string[] = [];
  for (const k of Object.keys(GRID) as (keyof P)[]) {
    const counts = GRID[k].map((v) => [v, picks.filter((p) => p[k] === v).length] as const);
    const [topV, topN] = [...counts].sort((a, b) => b[1] - a[1])[0];
    console.log(`  picks ${k}: ${counts.map(([v, n]) => `${v}×${n}`).join(" ")}`);
    const change = wfBeats && topN >= 3 && topV !== LIVE[k];
    verdicts.push(`${k}: ${change ? `CHANGE ${LIVE[k]} → ${topV}` : `KEEP ${LIVE[k]}`} (WF ${wfBeats ? "beats" : "does not beat"} live OOS; mode ${topV} picked ${topN}/5)`);
  }

  // ── 2. Monte Carlo bootstrap of the live per-trade returns (sized R: conviction ×1.25/×0.75, ×0.5 same-dir, lots) ──
  const unit = live1.frac.map((f) => f / 0.01); // return per trade in units of 1% risk
  const nT = unit.length, nMonth = (m: number) => Math.round(m * TRADES_PER_MONTH);
  console.log(`\n2. MONTE CARLO (${N_SIMS} iid bootstrap paths of ${nT} trades; sequential compounding, overlap ignored)`);
  for (const risk of [1, 2]) {
    const dds: number[] = [], streaks: number[] = [];
    let ruin = 0;
    for (let s = 0; s < N_SIMS; s++) {
      let eq = 1, pk = 1, dd = 0, run = 0, maxRun = 0;
      for (let i = 0; i < nT; i++) {
        const u = unit[Math.floor(rnd() * nT)];
        eq *= 1 + (risk / 100) * u; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk);
        run = u < 0 ? run + 1 : 0; maxRun = Math.max(maxRun, run);
      }
      dds.push(100 * dd); streaks.push(maxRun); if (dd >= 0.5) ruin++;
    }
    const pLose = (m: number) => { let k = 0; for (let s = 0; s < N_SIMS; s++) { let eq = 1; for (let i = 0; i < nMonth(m); i++) eq *= 1 + (risk / 100) * unit[Math.floor(rnd() * nT)]; if (eq < 1) k++; } return (100 * k) / N_SIMS; };
    console.log(`  ${risk}% risk: maxDD median ${pct(dds, 0.5).toFixed(1)}% · 95th ${pct(dds, 0.95).toFixed(1)}% · 99th ${pct(dds, 0.99).toFixed(1)}% · P(losing 1m/3m/12m) ${pLose(1).toFixed(0)}%/${pLose(3).toFixed(0)}%/${pLose(12).toFixed(0)}% · worst losing streak 95th ${pct(streaks, 0.95)} · P(−50% from peak) ${((100 * ruin) / N_SIMS).toFixed(2)}%`);
  }

  // ── 3. Deflated Sharpe (Bailey & López de Prado 2014), per-trade net R of the live system ──
  const r = liveTs.map(netR), T = r.length, m = mean(r), s = sd(r), SR = m / s;
  const skew = r.reduce((a, x) => a + ((x - m) / s) ** 3, 0) / T, kurt = r.reduce((a, x) => a + ((x - m) / s) ** 4, 0) / T;
  const denom = Math.sqrt(1 - skew * SR + ((kurt - 1) / 4) * SR * SR);
  const psr = (sr0: number) => Phi(((SR - sr0) * Math.sqrt(T - 1)) / denom);
  const g = 0.5772156649, sr0Of = (v: number) => Math.sqrt(v) * ((1 - g) * PhiInv(1 - 1 / N_TRIALS) + g * PhiInv(1 - 1 / (N_TRIALS * Math.E)));
  const gridSR = combos.map((p) => { const q = all.get(key(p))!.map(netR); return mean(q) / sd(q); });
  const vGrid = sd(gridSR) ** 2, vNull = 1 / (T - 1);
  const tStat = SR * Math.sqrt(T);
  console.log(`\n3. SIGNIFICANCE (${T} trades, per-trade SR ${SR.toFixed(3)}, ≈ ann. ${(SR * Math.sqrt(T / ((CTX.t.at(-1)! - CTX.t[0]) / (365.25 * DAY)))).toFixed(2)} · skew ${skew.toFixed(2)} kurt ${kurt.toFixed(2)})`);
  console.log(`  t ${tStat.toFixed(2)} · p(one-sided) ${(1 - Phi(tStat)).toExponential(2)} · PSR(SR>0) ${psr(0).toFixed(4)}`);
  console.log(`  DSR N=${N_TRIALS}, V[SR] from 45-combo grid (${vGrid.toExponential(2)}, conservative): SR0 ${sr0Of(vGrid).toFixed(3)} → DSR ${psr(sr0Of(vGrid)).toFixed(4)}`);
  console.log(`  DSR N=${N_TRIALS}, V[SR] = null 1/(T-1) (${vNull.toExponential(2)}): SR0 ${sr0Of(vNull).toFixed(3)} → DSR ${psr(sr0Of(vNull)).toFixed(4)}`);

  console.log("\nVERDICT (change only if WF OOS beats live AND the value is picked in ≥ 3/5 folds)");
  for (const v of verdicts) console.log(`  ${v}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
