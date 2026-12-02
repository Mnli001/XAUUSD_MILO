/**
 * "ICT Asia killzone" breakout on the broker's candles (JustMarkets, 2019 →; 2019–2022 in-sample, 2023 → out-of-sample),
 * spreads $0.30 and $0.50. Machinery as in scripts/exposure-cap-research.ts / daytime-setups-research.ts: daily / 4h
 * scoreSeries aligned to CLOSED bars, daily ATR, entry at the next bar's open ± spread, stop checked first inside a bar,
 * gaps fill at the open, trades crossing an M15 hole > 4 days dropped, $1,500 account with overlapping positions,
 * closed-balance DD, base risk bisected to an equal max DD, CAGR over covered years.
 *   range  = high / low of 20:00–00:00 America/New_York (US DST: 01–05 UTC in winter, 00–04 UTC in summer), ≥ 12 bars
 *   signal = first 15m close outside it after 00:00 NY, before the entry window ends; entry next bar open ± spread
 *   grid   = window until 02:00 / 05:00 / 09:30 NY × filter none / D1&4H agree / agree + |D1| ≥ 35
 *            × stop range mid / opposite edge / breakout bar extreme × target 1.5 / 2 / 3 R; time exit 12:00 NY
 *   fixed  = risk ≥ 0.10 × daily ATR and > $0.20 (sanity floor, not tuned)
 * Live reference = 3 session breakouts (NY |D1| ≥ 35) + conviction sizing ×1.25/×0.75 + 2nd/3rd concurrent
 * same-direction position ×0.5 (exposure-cap variant c1); a killzone trade is sized by the same policy.
 *   npx tsx --env-file=.env scripts/asia-killzone-research.ts
 */
import { load } from "./broker-data";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, sizeFactor, type SessionRule } from "../src/lib/setup/sessionRules";

const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, WK = 7 * DAY, YR = 365.25 * DAY, CUT = Date.UTC(2023, 0, 1);
const START = 1500, DD = 11.1, SPREADS = [0.3, 0.5], MIN_N = 30, SEEDS = 500, HOLE = 4 * DAY, MIN_STOP_ATR = 0.1;

// ───────────────────────────── data / time ─────────────────────────────
type Ctx = { m15: Candle[]; t: number[]; daily: (number | null)[]; four: (number | null)[]; atrD: number[] };
let CTX: Ctx, T0 = 0, T1 = 0, YEARS = [1, 1, 1];
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const hourOf = (d: Date) => d.getUTCHours() + d.getUTCMinutes() / 60;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** US DST: 2nd Sunday of March 07:00 UTC → 1st Sunday of November 06:00 UTC. */
const usStart = (y: number) => { const d = new Date(Date.UTC(y, 2, 1, 7)); d.setUTCDate(1 + ((7 - d.getUTCDay()) % 7) + 7); return d.getTime(); };
const usEnd = (y: number) => { const d = new Date(Date.UTC(y, 10, 1, 6)); d.setUTCDate(1 + ((7 - d.getUTCDay()) % 7)); return d.getTime(); };
/** Hours UTC is ahead of New York at this instant (4 in summer, 5 in winter). */
const nyOff = (ms: number) => { const y = new Date(ms).getUTCFullYear(); return ms >= usStart(y) && ms < usEnd(y) ? 4 : 5; };
// self-check against the platform's tz database
for (const ms of [Date.UTC(2024, 2, 11, 12), Date.UTC(2024, 2, 8, 12), Date.UTC(2025, 10, 3, 12), Date.UTC(2025, 9, 31, 12), Date.UTC(2026, 6, 1, 12)]) {
  const ny = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(ms));
  console.assert((12 - ny + 24) % 24 === nyOff(ms), `nyOff wrong at ${new Date(ms).toISOString()}`);
}

type Trade = { r: number; at: number; entryT: number; end: number; rule: string; side: number; risk: number; j0: number; tgtR: number; exitAt: number; d1: number; h4: number };

function walk(j0: number, side: number, entry: number, stop: number, target: number, risk: number, exitAt: number) {
  const { m15, t } = CTX, R = (px: number) => (side * (px - entry)) / risk;
  for (let j = j0; j < m15.length; j++) {
    const c = m15[j];
    if (j > j0 && t[j] - t[j - 1] > HOLE) return null; // outcome unknown across a data hole
    if (t[j] >= exitAt) return { r: R(c.open), end: t[j] };
    if (side > 0 ? c.low <= stop : c.high >= stop) return { r: R(side > 0 ? Math.min(stop, c.open) : Math.max(stop, c.open)), end: t[j] + M15 };
    if (side > 0 ? c.high >= target : c.low <= target) return { r: R(target), end: t[j] + M15 };
  }
  return null;
}

// ───────────────────────────── live reference ─────────────────────────────
function liveTrades(rule: SessionRule, spread: number): Trade[] {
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
    const mid = (hi + lo) / 2;
    if (!(Math.abs(b.close - mid) >= rule.minStopAtr * CTX.atrD[i])) continue;
    if (rule.minDailyScore && Math.abs(d!) < rule.minDailyScore) continue;
    const nx = m15[i + 1];
    if (side * (nx.open - mid) <= 0) continue;
    const d0 = Date.parse(`${k}T00:00:00Z`), fri = new Date(d0).getUTCDay() === 5;
    const exitAt = rule.exit === "same20" || fri ? d0 + 20 * H : d0 + 31 * H;
    const entry = nx.open + side * spread, risk = side * (entry - mid);
    if (!(risk > 0.2)) continue;
    const res = walk(i + 1, side, entry, mid, entry + side * rule.rr * risk, risk, exitAt);
    if (res) out.push({ r: res.r, at: t[i], entryT: t[i + 1], end: res.end, rule: rule.id, side, risk, j0: i + 1, tgtR: rule.rr, exitAt, d1: d!, h4: f! });
  }
  return out;
}
const live = (spread: number) => SESSION_RULES.flatMap((r) => liveTrades(r, spread)).sort((a, b) => a.entryT - b.entryT || a.at - b.at);

// ───────────────────────────── killzone ─────────────────────────────
type KP = { win: number; filt: "none" | "agree" | "agree35"; stop: "mid" | "edge" | "bar"; rr: number };
const DIMS = { win: [2, 5, 9.5], filt: ["none", "agree", "agree35"], stop: ["mid", "edge", "bar"], rr: [1.5, 2, 3] } as const;
const EXIT_NY = 12;
type Dbg = { day: string; hi: number; lo: number; kz0: number; kz1: number } | undefined;
function killzone(p: KP, spread: number, dbg?: (d: NonNullable<Dbg>, x: Trade | null, why: string) => void): Trade[] {
  const { m15, t } = CTX, out: Trade[] = [];
  for (let s = 0; s < m15.length; ) {
    const k = dayKey(t[s]); let e = s; while (e < m15.length && dayKey(t[e]) === k) e++;
    const d0 = Date.parse(`${k}T00:00:00Z`), off = nyOff(d0 + 12 * H);
    const kz0 = d0 + (off - 4) * H, kz1 = kz0 + 4 * H, winEnd = d0 + (p.win + off) * H, exitAt = d0 + (EXIT_NY + off) * H;
    let hi = -Infinity, lo = Infinity, n = 0;
    for (let i = s; i < e; i++) if (t[i] >= kz0 && t[i] < kz1) { hi = Math.max(hi, m15[i].high); lo = Math.min(lo, m15[i].low); n++; }
    const info = { day: k, hi, lo, kz0, kz1 };
    if (n >= 12) for (let i = s; i < e && i + 1 < m15.length; i++) {
      if (t[i] < kz1 || t[i] >= winEnd) continue;
      const b = m15[i], side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
      if (!side) continue;
      const d = CTX.daily[i], f = CTX.four[i];
      if (p.filt !== "none" && (sgn(d) !== side || sgn(f) !== side)) continue;
      // the first qualifying breakout decides the day
      if (p.filt === "agree35" && Math.abs(d ?? 0) < 35) { dbg?.(info, null, "|D1| < 35"); break; }
      const stop = p.stop === "mid" ? (hi + lo) / 2 : p.stop === "edge" ? (side > 0 ? lo : hi) : side > 0 ? b.low : b.high;
      const nx = m15[i + 1];
      if (side * (nx.open - stop) <= 0 || t[i + 1] >= exitAt) { dbg?.(info, null, "next open beyond stop"); break; }
      const entry = nx.open + side * spread, risk = side * (entry - stop);
      if (!(risk > 0.2 && risk >= MIN_STOP_ATR * CTX.atrD[i])) { dbg?.(info, null, `risk ${risk.toFixed(2)} < floor`); break; }
      const res = walk(i + 1, side, entry, stop, entry + side * p.rr * risk, risk, exitAt);
      const x = res ? { r: res.r, at: t[i], entryT: t[i + 1], end: res.end, rule: "asia-killzone", side, risk, j0: i + 1, tgtR: p.rr, exitAt, d1: d ?? 0, h4: f ?? 0 } : null;
      if (x) out.push(x);
      dbg?.(info, x, res ? "traded" : "crosses data hole");
      break;
    }
    s = e;
  }
  return out;
}

// ───────────────────────────── metrics ─────────────────────────────
type St = { n: number; pw: number; win: number; avg: number; pf: number; dd: number };
function stats(ts: Trade[], weeks: number): St {
  let w = 0, g = 0, l = 0, s = 0, pk = 0, dd = 0;
  for (const x of [...ts].sort((a, b) => a.at - b.at)) { if (x.r > 0) { w++; g += x.r; } else l -= x.r; s += x.r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s); }
  return { n: ts.length, pw: ts.length / weeks, win: ts.length ? (100 * w) / ts.length : 0, avg: ts.length ? s / ts.length : 0, pf: l > 0 ? g / l : Infinity, dd };
}
const split = (ts: Trade[]) => ({ a: stats(ts.filter((x) => x.at < CUT), (YEARS[1] * YR) / WK), b: stats(ts.filter((x) => x.at >= CUT), (YEARS[2] * YR) / WK), all: stats(ts, (YEARS[0] * YR) / WK) });
const good = (s: St) => s.pf > 1.1 && s.avg > 0.05;
const fx = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "inf");
const sR = (x: number) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(3) : "  -  ");
const cell = (s: St) => `${String(s.n).padStart(4)} ${fx(s.pw).padStart(4)} ${s.win.toFixed(0).padStart(3)}% ${sR(s.avg)} ${fx(s.pf).padStart(5)} ${s.dd.toFixed(1).padStart(5)}`;
const CELLH = "   n  /wk win%   avgR    PF  DD R";
function corr(a: number[], b: number[]) {
  const n = a.length; if (n < 3) return NaN;
  const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let c = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
  return c / Math.sqrt(va * vb);
}

// ───────────────────────────── account (live policy) ─────────────────────────────
type Open = { side: number; end: number; usd: number; r: number };
/** Conviction ×1.25/×0.75 from D1/4H; a 2nd or 3rd concurrent same-direction position ×0.5. */
const sizeOf = (x: Trade, open: Open[]) => sizeFactor(x.d1, x.h4) * (open.some((o) => o.side === x.side) ? 0.5 : 1);
function account(ts: Trade[], pct: number) {
  const ev = [...ts].sort((a, b) => a.entryT - b.entryT || a.at - b.at);
  let bal = START, pk = START, dd = 0;
  const open: Open[] = [];
  const closeUntil = (tm: number) => {
    open.sort((a, b) => a.end - b.end);
    while (open.length && open[0].end <= tm) { const q = open.shift()!; bal += q.usd * q.r; pk = Math.max(pk, bal); dd = Math.max(dd, (100 * (pk - bal)) / pk); }
  };
  for (const x of ev) { closeUntil(x.entryT); open.push({ side: x.side, end: x.end, usd: (pct / 100) * bal * sizeOf(x, open), r: x.r }); }
  closeUntil(Infinity);
  return { ret: (100 * (bal - START)) / START, dd, bal };
}
function eqRisk(ts: Trade[], target: number) {
  let lo = 0.01, hi = 25;
  if (account(ts, hi).dd < target) return hi;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (account(ts, m).dd < target) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const PERIODS: [string, (x: Trade) => boolean][] = [["all", () => true], ["IS 19–22", (x) => x.at < CUT], ["OOS 23→", (x) => x.at >= CUT]];
function eqCagr(ts: Trade[]) {
  return PERIODS.map(([, f], pi) => { const q = ts.filter(f), pct = eqRisk(q, DD), a = account(q, pct), a1 = account(q, 1); return { pct, cagr: 100 * (Math.pow(a.bal / START, 1 / YEARS[pi]) - 1), r1: a1.ret, dd1: a1.dd }; });
}

// ───────────────────────────── null ─────────────────────────────
function mulberry(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
/** Same entry bar, same $ risk, same target multiple and time exit, side drawn at random (or flipped). */
function resim(ts: Trade[], spread: number, sideOf: (x: Trade) => number): Trade[] {
  const out: Trade[] = [];
  for (const x of ts) {
    const side = sideOf(x), entry = CTX.m15[x.j0].open + side * spread, stop = entry - side * x.risk;
    const res = walk(x.j0, side, entry, stop, entry + side * x.tgtR * x.risk, x.risk, x.exitAt);
    if (res) out.push({ ...x, side, r: res.r, end: res.end });
  }
  return out;
}
function nullP(ts: Trade[], spread: number, seeds: number) {
  const act = split(ts), av = { a: [] as number[], b: [] as number[], all: [] as number[] };
  for (let s = 1; s <= seeds; s++) { const rnd = mulberry(s * 7919), q = split(resim(ts, spread, () => (rnd() < 0.5 ? 1 : -1))); for (const k of ["a", "b", "all"] as const) av[k].push(q[k].avg); }
  const p = (k: "a" | "b" | "all") => av[k].filter((y) => y >= act[k].avg).length / seeds;
  const mean = (k: "a" | "b" | "all") => av[k].reduce((s, x) => s + x, 0) / seeds;
  return { act, p: { a: p("a"), b: p("b"), all: p("all") }, mean: { a: mean("a"), b: mean("b"), all: mean("all") }, flip: split(resim(ts, spread, (x) => -x.side)) };
}
function nullLine(ts: Trade[], spread: number) {
  const r = nullP(ts, spread, SEEDS);
  for (const [k, lab] of [["a", "19–22"], ["b", "23→  "], ["all", "all  "]] as const)
    console.log(`      ${lab} actual avg ${sR(r.act[k].avg)} PF ${fx(r.act[k].pf)} | random side mean avg ${sR(r.mean[k])}, p(random ≥ actual) = ${r.p[k].toFixed(3)} | flipped side avg ${sR(r.flip[k].avg)} PF ${fx(r.flip[k].pf)}`);
  return r.p;
}

// ───────────────────────────── main ─────────────────────────────
function main() {
  const m15 = load("m15", "EU").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = load("h4", "EU"), d1 = load("d1", "EU");
  const dec = m15.map((c) => c.time.getTime() + M15);
  CTX = { m15, t: m15.map((c) => c.time.getTime()), daily: alignClosed(dec, d1, scoreSeries(d1), "1day"), four: alignClosed(dec, h4, scoreSeries(h4), "4h"), atrD: alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN) };
  T0 = CTX.t[0]; T1 = CTX.t.at(-1)!;
  const A0 = Date.UTC(2018, 11, 31), wk = new Map<number, number>();
  for (const x of CTX.t) { const k = Math.floor((x - A0) / WK); wk.set(k, (wk.get(k) ?? 0) + 1); }
  const covered = (a: number, b: number) => ([...wk].filter(([k, n]) => n >= 300 && A0 + k * WK >= a && A0 + k * WK < b).length * WK) / YR;
  YEARS = [covered(T0, T1 + 1), covered(T0, CUT), covered(CUT, T1 + 1)];
  console.log(`DATA: JustMarkets broker M15 ${dayKey(T0)} → ${dayKey(T1)} (${m15.length} bars). IS < 2023-01-01 ≤ OOS. Covered years all ${YEARS[0].toFixed(2)} / IS ${YEARS[1].toFixed(2)} / OOS ${YEARS[2].toFixed(2)} (trades/week and CAGR use these). Trades crossing an M15 hole > 4 days dropped.`);
  console.log(`RULE: range 20:00–00:00 New York (US DST aware), ≥ 12 of 16 bars; first 15m close outside after 00:00 NY and before the window end; entry next open ± spread; time exit ${EXIT_NY}:00 NY (16/17 UTC); risk ≥ ${MIN_STOP_ATR} × daily ATR and > $0.20 else the day is skipped.`);

  // ── reference ──
  const REF = SPREADS.map(live), REFC = REF.map(eqCagr);
  console.log("\nREFERENCE — live 3 setups (conviction ×1.25/×0.75, 2nd same-direction ×0.5)");
  for (const [si, sp] of SPREADS.entries()) { const q = split(REF[si]), e = REFC[si]; console.log(`  sp ${sp.toFixed(2)} | IS ${cell(q.a)} | OOS ${cell(q.b)} | @1% all ${fx(e[0].r1, 0)}% DD ${e[0].dd1.toFixed(1)}% | CAGR @DD ${DD}%: IS ${e[1].cagr.toFixed(1)}% (risk ${e[1].pct.toFixed(2)}%) · OOS ${e[2].cagr.toFixed(1)}% (risk ${e[2].pct.toFixed(2)}%)`); }

  // ── owner's example ──
  console.log("\nOWNER'S EXAMPLE 2026-11-30 and the last 5 killzone days in the data (win 05:00 NY, no filter, stop mid, 2R, sp 0.30):");
  {
    const lines: string[] = [];
    killzone({ win: 5, filt: "none", stop: "mid", rr: 2 }, 0.3, (d, x, why) => lines.push(`  ${d.day} range ${new Date(d.kz0).toISOString().slice(11, 16)}–${new Date(d.kz1).toISOString().slice(11, 16)} UTC ${d.lo.toFixed(2)}–${d.hi.toFixed(2)} → ${x ? `${x.side > 0 ? "LONG" : "SHORT"} signal ${new Date(x.at).toISOString().slice(11, 16)} UTC, ${sR(x.r)}R` : why}`));
    console.log(lines.slice(-5).join("\n"));
    if (!lines.some((l) => l.includes("2026-11-30"))) console.log(`  (2026-11-30 is not in the exported M15 history, which ends ${dayKey(T1)})`);
  }

  // ── grid ──
  const keys = Object.keys(DIMS) as (keyof typeof DIMS)[];
  let combos: number[][] = [[]];
  for (const k of keys) combos = combos.flatMap((c) => DIMS[k].map((_, j) => [...c, j]));
  type V = { p: KP; idx: number[]; name: string; per: { a: St; b: St; all: St; ts: Trade[] }[]; robust: boolean; anyN: boolean; nb: number; nbN: number; minAvg: number };
  const vars: V[] = combos.map((idx) => {
    const p = Object.fromEntries(keys.map((k, d) => [k, DIMS[k][idx[d]]])) as unknown as KP;
    const per = SPREADS.map((s) => { const ts = killzone(p, s); return { ...split(ts), ts }; });
    const anyN = per.every((q) => good(q.a) && good(q.b));
    return { p, idx, name: `win<${p.win} ${p.filt} stop=${p.stop} rr=${p.rr}`, per, anyN, robust: anyN && per.every((q) => q.a.n >= MIN_N && q.b.n >= MIN_N), nb: 0, nbN: 0, minAvg: Math.min(...per.flatMap((q) => [q.a.avg, q.b.avg])) };
  });
  for (const v of vars) {
    const nbs = vars.filter((u) => u !== v && u.idx.filter((x, d) => x !== v.idx[d]).length === 1 && u.idx.every((x, d) => Math.abs(x - v.idx[d]) <= 1));
    v.nb = nbs.filter((u) => u.robust).length; v.nbN = nbs.length;
  }
  // random-side p (all years, sp 0.30, 200 seeds) for every cell: how many would look "significant" by chance
  const P200 = vars.map((v) => nullP(v.per[0].ts, 0.3, 200).p);
  console.log(`\nGRID — ${vars.length} cells · ** = PF > 1.1 & avg R > +0.05 in BOTH periods at BOTH spreads with n ≥ ${MIN_N} per period · nb = passing neighbours / neighbours · p = random-side p (all years, sp 0.30, 200 seeds)`);
  console.log(`${"cell".padEnd(36)} | ${["sp 0.30 · 2019–22", "sp 0.30 · 2023→", "sp 0.50 · 2019–22", "sp 0.50 · 2023→"].map((x) => x.padEnd(CELLH.length)).join(" | ")} | nb  |   p`);
  console.log(`${"".padEnd(36)} | ${CELLH} | ${CELLH} | ${CELLH} | ${CELLH} |`);
  vars.forEach((v, i) => console.log(`${((v.robust ? "** " : "   ") + v.name).padEnd(36)} | ${cell(v.per[0].a)} | ${cell(v.per[0].b)} | ${cell(v.per[1].a)} | ${cell(v.per[1].b)} | ${v.nb}/${v.nbN} | ${P200[i].all.toFixed(3)}`));
  const nRob = vars.filter((v) => v.robust).length;
  console.log(`  cells passing (both periods, both spreads, n ≥ ${MIN_N}): ${nRob} / ${vars.length} · ignoring n: ${vars.filter((v) => v.anyN).length} · avg R > 0 in all four: ${vars.filter((v) => v.per.every((q) => q.a.avg > 0 && q.b.avg > 0)).length}`);
  console.log(`  random-side p < 0.05 (all years, sp 0.30): ${P200.filter((p) => p.all < 0.05).length} / ${vars.length} (≈ ${(0.05 * vars.length).toFixed(0)} expected by chance if no edge) · p < 0.05 in IS AND OOS: ${P200.filter((p) => p.a < 0.05 && p.b < 0.05).length}`);
  console.log(`  IS→OOS consistency (sp 0.30): corr of avg R across cells = ${corr(vars.map((v) => v.per[0].a.avg), vars.map((v) => v.per[0].b.avg)).toFixed(2)}`);
  for (const k of keys) {
    console.log(`  marginal by ${k} (mean avg R over cells, sp 0.30, IS / OOS): ${DIMS[k].map((val, j) => { const q = vars.filter((v) => v.idx[keys.indexOf(k)] === j); const m = (f: (v: V) => number) => q.reduce((s, v) => s + f(v), 0) / q.length; return `${val}: ${sR(m((v) => v.per[0].a.avg))} / ${sR(m((v) => v.per[0].b.avg))}`; }).join(" · ")}`);
  }

  // ── chosen cells ──
  const rob = vars.filter((v) => v.robust);
  const pool = rob.length ? rob : vars.filter((v) => v.per.every((q) => q.a.n >= MIN_N && q.b.n >= MIN_N));
  const best = [...pool].sort((x, y) => y.nb - x.nb || y.minAvg - x.minAvg)[0];
  const find = (n: string) => vars.find((v) => v.name === n)!;
  const shows: [string, V][] = [
    [rob.length ? "BEST ROBUST CELL" : "NO CELL PASSES — best by worst-cell avg R (information only)", best],
    ["OWNER'S RULE as stated (win<5 agree stop=mid rr=2)", find("win<5 agree stop=mid rr=2")],
    ["BASELINE: first breakout either way, no trend (win<5 none stop=mid rr=2)", find("win<5 none stop=mid rr=2")],
  ];
  const asian = (si: number) => REF[si].filter((x) => x.rule === "asian-breakout");
  for (const [label, v] of shows) {
    console.log(`\n${label}: ${v.name} (passing neighbours ${v.nb}/${v.nbN})`);
    for (const [si, sp] of SPREADS.entries()) {
      const kz = v.per[si].ts, ref = REF[si];
      console.log(`  spread ${sp.toFixed(2)}: IS ${cell(v.per[si].a)} | OOS ${cell(v.per[si].b)}`);
      console.log("    null (same entries, random side, 500 seeds):");
      nullLine(kz, sp);
      // daily-R correlation
      const sum = (ts: Trade[]) => { const m = new Map<string, number>(); for (const x of ts) m.set(dayKey(x.at), (m.get(dayKey(x.at)) ?? 0) + x.r); return m; };
      const A = sum(ref), B = sum(kz), both = [...B.keys()].filter((k) => A.has(k)), days: string[] = [];
      for (let d = Date.parse(dayKey(T0)); d <= T1; d += DAY) { const wd = new Date(d).getUTCDay(); if (wd >= 1 && wd <= 5) days.push(dayKey(d)); }
      console.log(`    daily-R corr with live 3: all ${days.length} weekdays (zeros incl.) r = ${corr(days.map((k) => A.get(k) ?? 0), days.map((k) => B.get(k) ?? 0)).toFixed(2)} · on ${both.length} shared days r = ${corr(both.map((k) => A.get(k)!), both.map((k) => B.get(k)!)).toFixed(2)}`);
      // overlap with the live Asian rule
      const as = asian(si), asMap = new Map(as.map((x) => [dayKey(x.at), x]));
      const sameDay = kz.filter((x) => asMap.has(dayKey(x.at))), sameDir = sameDay.filter((x) => asMap.get(dayKey(x.at))!.side === x.side);
      const openAtAsian = sameDir.filter((x) => x.end > asMap.get(dayKey(x.at))!.entryT).length;
      const rAs = (q: Trade[]) => sR(q.reduce((s, x) => s + x.r, 0) / Math.max(1, q.length));
      console.log(`    overlap with live asian-breakout (range 00–07 UTC): KZ ${kz.length} trades, Asian ${as.length}; same day ${sameDay.length}, same day AND direction ${sameDir.length} (${(100 * sameDir.length / Math.max(1, kz.length)).toFixed(0)}% of KZ trades; KZ still open at the Asian entry in ${openAtAsian}); KZ avg R on those days ${rAs(sameDir)}, on other days ${rAs(kz.filter((x) => !sameDir.includes(x)))}`);
      // equal-DD
      const comb = eqCagr([...ref, ...kz]), e0 = REFC[si], ka = eqCagr(kz);
      const up = comb[1].cagr > e0[1].cagr && comb[2].cagr > e0[2].cagr;
      console.log(`    CAGR @ max DD ${DD}%: live 3 IS ${e0[1].cagr.toFixed(1)}% / OOS ${e0[2].cagr.toFixed(1)}% → live 3 + KZ IS ${comb[1].cagr.toFixed(1)}% (risk ${comb[1].pct.toFixed(2)}%) / OOS ${comb[2].cagr.toFixed(1)}% (risk ${comb[2].pct.toFixed(2)}%) → ${up ? "RAISES CAGR in BOTH" : "does NOT raise CAGR in both"} · KZ alone IS ${ka[1].cagr.toFixed(1)}% / OOS ${ka[2].cagr.toFixed(1)}%`);
      const ys = Array.from({ length: 8 }, (_, i) => 2019 + i);
      console.log(`    R sum / trades by year: ${ys.map((y) => { const q = kz.filter((x) => new Date(x.at).getUTCFullYear() === y); const s = q.reduce((a, x) => a + x.r, 0); return `${y} ${(s >= 0 ? "+" : "") + s.toFixed(1)}/${q.length}`; }).join(" · ")}`);
    }
  }
}
main();
