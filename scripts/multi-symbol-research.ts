/**
 * The LIVE gold session breakouts (src/lib/setup/sessionRules.ts, unchanged) applied to other JustMarkets symbols,
 * chart-only, results in R. Engine = scripts/asia-killzone-research.ts liveTrades/walk (reproduces the live gold
 * reference): D1/4H scoreSeries on CLOSED bars must agree with the side, NY rules |D1| ≥ 35, |close − mid| ≥ 0.25 ×
 * daily ATR, stop at range mid, first agreeing breakout decides the day, entry next 15m open ± spread, stop checked
 * first inside a bar, gaps fill at the open, trades crossing an M15 hole > 4 days dropped, Friday flat 20:00 UTC,
 * bars wholly inside Fri 22:00 → Sun 22:00 UTC dropped (as src/lib/ingest/prices.ts inWeekendGap does live).
 * Sanity floor risk > $0.20 on gold is scaled per symbol as (0.20 / 0.30) × base spread.
 * IS = start–2022, OOS = 2023 →. Pass: PF > 1.1 and avg R > +0.05 in both periods at 1× and 2× spread, random-side
 * p < 0.10 (all years, 1× spread, 500 seeds). Only variant: Asian rr 2 instead of 3, when the unchanged rules fail.
 *   npx tsx --env-file=.env scripts/multi-symbol-research.ts
 */
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, type SessionRule } from "../src/lib/setup/sessionRules";

const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, WK = 7 * DAY, YR = 365.25 * DAY, CUT = Date.UTC(2023, 0, 1);
const START = 1500, SEEDS = 500, HOLE = 4 * DAY;
const SYMS = [
  { name: "XAUUSD", file: "xau", sp: 0.3 },
  { name: "EURUSD", file: "sym_EURUSD.m", sp: 0.00008 },
  { name: "GBPUSD", file: "sym_GBPUSD.m", sp: 0.00012 },
  { name: "USDJPY", file: "sym_USDJPY.m", sp: 0.012 },
  { name: "AUDUSD", file: "sym_AUDUSD.m", sp: 0.0001 },
  { name: "XAGUSD", file: "sym_XAGUSD.m", sp: 0.025 },
  { name: "US30", file: "sym_US30.std", sp: 2.5 },
  { name: "BTCUSD", file: "sym_BTCUSD.m", sp: 20 },
];

// ───────────────────────────── data (broker-data.ts, generalised to any file prefix) ─────────────────────────────
const FILES = path.join(homedir(), "AppData", "Roaming", "MetaQuotes", "Terminal", "Common", "Files");
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
const offsetH = (serverMs: number) => { const y = new Date(serverMs).getUTCFullYear(), a = serverMs - 2 * H; return a >= lastSunday(y, 2) && a < lastSunday(y, 9) ? 3 : 2; };
const STEP: Record<string, number> = { m15: M15, h4: 4 * H, d1: DAY };
/** Live inWeekendGap: bar wholly inside Friday 22:00 → Sunday 22:00 UTC. */
function inWeekendGap(time: Date, stepMs: number) {
  const t = time.getTime(), fri = Math.floor(t / DAY) * DAY - ((time.getUTCDay() + 2) % 7) * DAY + 22 * H;
  return t >= fri && t + stepMs <= fri + 2 * DAY;
}
function load(file: string, tf: string): Candle[] {
  const rows = readFileSync(path.join(FILES, `${file}_${tf}.csv`), "latin1").trim().split(/\r?\n/).slice(1);
  return rows.map((l) => { const [t, o, h, lo, c] = l.split(",").map(Number), s = t * 1000; return { time: new Date(s - offsetH(s) * H), open: o, high: h, low: lo, close: c }; })
    .filter((c) => !inWeekendGap(c.time, STEP[tf]));
}

type Ctx = { m15: Candle[]; t: number[]; daily: (number | null)[]; four: (number | null)[]; atrD: number[] };
let CTX: Ctx;
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const hourOf = (d: Date) => d.getUTCHours() + d.getUTCMinutes() / 60;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

type Trade = { sym: string; r: number; at: number; entryT: number; end: number; rule: string; side: number; risk: number; j0: number; tgtR: number; exitAt: number };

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

function liveTrades(sym: string, rule: SessionRule, spread: number, floor: number): Trade[] {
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
    if (!(risk > floor)) continue;
    const res = walk(i + 1, side, entry, mid, entry + side * rule.rr * risk, risk, exitAt);
    if (res) out.push({ sym, r: res.r, at: t[i], entryT: t[i + 1], end: res.end, rule: rule.id, side, risk, j0: i + 1, tgtR: rule.rr, exitAt });
  }
  return out;
}

// ───────────────────────────── metrics ─────────────────────────────
type St = { n: number; pw: number; win: number; avgW: number; avgL: number; avg: number; pf: number; dd: number; streak: number };
function stats(ts: Trade[], years: number): St {
  let w = 0, g = 0, l = 0, s = 0, pk = 0, dd = 0, run = 0, streak = 0;
  for (const x of [...ts].sort((a, b) => a.at - b.at)) {
    if (x.r > 0) { w++; g += x.r; run = 0; } else { l -= x.r; run++; streak = Math.max(streak, run); }
    s += x.r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s);
  }
  const n = ts.length;
  return { n, pw: years > 0 ? n / ((years * YR) / WK) : 0, win: n ? (100 * w) / n : 0, avgW: w ? g / w : NaN, avgL: n - w ? -l / (n - w) : NaN, avg: n ? s / n : 0, pf: l > 0 ? g / l : Infinity, dd, streak };
}
let YEARS = [1, 1, 1];
const split = (ts: Trade[]) => ({ a: stats(ts.filter((x) => x.at < CUT), YEARS[1]), b: stats(ts.filter((x) => x.at >= CUT), YEARS[2]), all: stats(ts, YEARS[0]) });
const good = (s: St) => s.pf > 1.1 && s.avg > 0.05;
const fx = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "  -  ");
const sR = (x: number) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(3) : "  -  ");
const HEAD = "    n   /wk  win%   avgW    avgL    avgR     PF   DD R  strk";
const cell = (s: St) => `${String(s.n).padStart(5)} ${fx(s.pw).padStart(5)} ${s.win.toFixed(0).padStart(4)}% ${sR(s.avgW).padStart(7)} ${sR(s.avgL).padStart(7)} ${sR(s.avg).padStart(7)} ${fx(s.pf).padStart(6)} ${s.dd.toFixed(1).padStart(6)} ${String(s.streak).padStart(5)}`;
function corr(a: number[], b: number[]) {
  const n = a.length; if (n < 3) return NaN;
  const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
  let c = 0, va = 0, vb = 0;
  for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
  return c / Math.sqrt(va * vb);
}

// ───────────────────────────── random-side null ─────────────────────────────
function mulberry(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
/** Same entry bar, same price risk, target multiple and time exit; side drawn at random. p = share of seeds with avg R ≥ actual. */
function nullP(ts: Trade[], spread: number) {
  if (!ts.length) return NaN;
  const act = ts.reduce((s, x) => s + x.r, 0) / ts.length;
  let ge = 0;
  for (let s = 1; s <= SEEDS; s++) {
    const rnd = mulberry(s * 7919); let sum = 0, n = 0;
    for (const x of ts) {
      const side = rnd() < 0.5 ? 1 : -1, entry = CTX.m15[x.j0].open + side * spread, stop = entry - side * x.risk;
      const res = walk(x.j0, side, entry, stop, entry + side * x.tgtR * x.risk, x.risk, x.exitAt);
      if (res) { sum += res.r; n++; }
    }
    if (n && sum / n >= act) ge++;
  }
  return ge / SEEDS;
}

// ───────────────────────────── account ─────────────────────────────
/** 1% of the closed balance per trade; ×0.5 when a same-symbol same-direction trade is already open. Closed-trade DD. */
function account(ts: Trade[], years: number) {
  const ev = [...ts].sort((a, b) => a.entryT - b.entryT || a.at - b.at), open: { sym: string; side: number; end: number; usd: number; r: number }[] = [];
  let bal = START, pk = START, dd = 0;
  const closeUntil = (tm: number) => {
    open.sort((a, b) => a.end - b.end);
    while (open.length && open[0].end <= tm) { const q = open.shift()!; bal += q.usd * q.r; pk = Math.max(pk, bal); dd = Math.max(dd, (100 * (pk - bal)) / pk); }
  };
  for (const x of ev) {
    closeUntil(x.entryT);
    const f = open.some((o) => o.sym === x.sym && o.side === x.side) ? 0.5 : 1;
    open.push({ sym: x.sym, side: x.side, end: x.end, usd: 0.01 * bal * f, r: x.r });
  }
  closeUntil(Infinity);
  return { cagr: 100 * (Math.pow(bal / START, 1 / years) - 1), dd, bal };
}

// ───────────────────────────── main ─────────────────────────────
type Res = { sym: string; rule: string; variant: boolean; ts: Trade[][]; per: ReturnType<typeof split>[]; p: number; pass: boolean };
function main() {
  // self-check: the weekend filter keeps a Friday 21:45 and a Sunday 22:00 bar, drops Saturday noon
  console.assert(!inWeekendGap(new Date(Date.UTC(2024, 0, 5, 21, 45)), M15) && inWeekendGap(new Date(Date.UTC(2024, 0, 6, 12)), M15) && !inWeekendGap(new Date(Date.UTC(2024, 0, 7, 22)), M15), "inWeekendGap");
  const results: Res[] = [];
  const goldYears: number[] = [];
  const allDays = new Set<string>();
  for (const S of SYMS) {
    const m15 = load(S.file, "m15").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = load(S.file, "h4"), d1 = load(S.file, "d1");
    const dec = m15.map((c) => c.time.getTime() + M15);
    CTX = { m15, t: m15.map((c) => c.time.getTime()), daily: alignClosed(dec, d1, scoreSeries(d1), "1day"), four: alignClosed(dec, h4, scoreSeries(h4), "4h"), atrD: alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN) };
    const T0 = CTX.t[0], T1 = CTX.t.at(-1)!;
    const A0 = Date.UTC(2018, 11, 31), wk = new Map<number, number>();
    for (const x of CTX.t) { const k = Math.floor((x - A0) / WK); wk.set(k, (wk.get(k) ?? 0) + 1); }
    const covered = (a: number, b: number) => ([...wk].filter(([k, n]) => n >= 300 && A0 + k * WK >= a && A0 + k * WK < b).length * WK) / YR;
    YEARS = [covered(T0, T1 + 1), covered(T0, CUT), covered(CUT, T1 + 1)];
    if (S.name === "XAUUSD") goldYears.push(...YEARS);
    const floor = (0.2 / 0.3) * S.sp, SP = [S.sp, 2 * S.sp];
    console.log(`\n════ ${S.name}  spread ${S.sp} / ${2 * S.sp} (price units) · M15 ${dayKey(T0)} → ${dayKey(T1)} · covered years (weeks ≥ 300 bars) all ${YEARS[0].toFixed(2)} IS ${YEARS[1].toFixed(2)} OOS ${YEARS[2].toFixed(2)} · risk floor ${floor.toPrecision(2)}`);
    console.log(`  ${"setup".padEnd(22)} sp  per  ${HEAD}`);
    const run = (rule: SessionRule, variant: boolean) => {
      const ts = SP.map((sp) => liveTrades(S.name, rule, sp, floor)), per = ts.map(split), p = nullP(ts[0], SP[0]);
      const pass = per.every((q) => good(q.a) && good(q.b)) && p < 0.1;
      const lab = rule.id + (variant ? " rr2 VARIANT" : "");
      per.forEach((q, si) => { console.log(`  ${lab.padEnd(22)} ${si + 1}×  IS  ${cell(q.a)}`); console.log(`  ${"".padEnd(22)} ${si + 1}×  OOS ${cell(q.b)}`); });
      console.log(`  ${"".padEnd(22)} random-side p (all, 1×, ${SEEDS} seeds) = ${fx(p, 3)} → ${pass ? "PASS" : "fail"}${per.every((q) => good(q.a) && good(q.b)) ? "" : ` (fails PF/avgR in: ${per.flatMap((q, si) => [good(q.a) ? "" : `IS ${si + 1}×`, good(q.b) ? "" : `OOS ${si + 1}×`]).filter(Boolean).join(", ")})`}`);
      const r: Res = { sym: S.name, rule: rule.id, variant, ts, per, p, pass };
      results.push(r);
      return r;
    };
    const base = SESSION_RULES.map((rule) => run(rule, false));
    const all3 = SP.map((_, si) => base.flatMap((r) => r.ts[si])).map(split);
    all3.forEach((q, si) => { console.log(`  ${"ALL 3 (info)".padEnd(22)} ${si + 1}×  IS  ${cell(q.a)}`); console.log(`  ${"".padEnd(22)} ${si + 1}×  OOS ${cell(q.b)}`); });
    if (!base[0].pass) run({ ...SESSION_RULES[0], rr: 2 }, true);
    const ys = Array.from({ length: 8 }, (_, i) => 2019 + i);
    for (const r of base) console.log(`  R by year ${r.rule.padEnd(17)} 1×: ${ys.map((y) => { const q = r.ts[0].filter((x) => new Date(x.at).getUTCFullYear() === y); const s = q.reduce((a, x) => a + x.r, 0); return `${y} ${(s >= 0 ? "+" : "") + s.toFixed(1)}/${q.length}`; }).join(" · ")}`);
    for (const x of CTX.t) allDays.add(dayKey(x));
  }

  // ── summary ──
  console.log("\n════ PASS TABLE (PF > 1.1 & avg R > +0.05 in IS and OOS at 1× and 2× spread, random-side p < 0.10)");
  for (const r of results) console.log(`  ${(r.sym + " " + r.rule + (r.variant ? " rr2 VARIANT" : "")).padEnd(38)} IS1× ${sR(r.per[0].a.avg)} PF ${fx(r.per[0].a.pf)} | OOS1× ${sR(r.per[0].b.avg)} PF ${fx(r.per[0].b.pf)} | IS2× ${sR(r.per[1].a.avg)} PF ${fx(r.per[1].a.pf)} | OOS2× ${sR(r.per[1].b.avg)} PF ${fx(r.per[1].b.pf)} | p ${fx(r.p, 3)} | ${r.pass ? "PASS" : "fail"}`);

  // ── portfolio ──
  YEARS = goldYears;
  const weekdays = [...allDays].filter((k) => { const d = new Date(k).getUTCDay(); return d >= 1 && d <= 5; }).sort();
  const books: [string, Res[]][] = [
    ["UNCHANGED RULES: passing symbol-setups + all 3 gold", results.filter((r) => !r.variant && (r.pass || r.sym === "XAUUSD"))],
    ["SAME + passing rr2 VARIANTS (flagged, chosen after seeing the rr3 fail)", results.filter((r) => (r.pass && (r.variant || r.sym !== "XAUUSD")) || (!r.variant && r.sym === "XAUUSD"))],
  ];
  for (const [label, book] of books) {
    console.log(`\n════ PORTFOLIO — ${label}`);
    console.log(`  members: ${book.map((r) => `${r.sym}:${r.rule}${r.variant ? "(rr2)" : ""}`).join(", ")}`);
    console.log(`  (per-week and CAGR use gold's covered years: all ${YEARS[0].toFixed(2)} IS ${YEARS[1].toFixed(2)} OOS ${YEARS[2].toFixed(2)}; US30 real M15 from 2021-03, BTC from 2020-04)`);
    for (const si of [0, 1]) {
      const ts = book.flatMap((r) => r.ts[si]), q = split(ts);
      console.log(`  ${si + 1}× spread  ${"per".padEnd(4)} ${HEAD}   /day`);
      for (const [k, s] of [["IS", q.a], ["OOS", q.b], ["all", q.all]] as const) console.log(`             ${k.padEnd(4)} ${cell(s)}  ${(s.pw / 5).toFixed(2)}`);
      if (si === 1) continue;
      // monthly R
      const mo = new Map<string, number>();
      for (const x of ts) { const k = dayKey(x.at).slice(0, 7); mo.set(k, (mo.get(k) ?? 0) + x.r); }
      const ks = [...mo.keys()].sort(), pos = (f: (k: string) => boolean) => { const z = ks.filter(f); return `${z.filter((k) => mo.get(k)! > 0).length}/${z.length} (${((100 * z.filter((k) => mo.get(k)! > 0).length) / Math.max(1, z.length)).toFixed(0)}%)`; };
      const mv = ks.map((k) => mo.get(k)!);
      console.log(`  monthly R (1×): positive months all ${pos(() => true)} · IS ${pos((k) => k < "2023")} · OOS ${pos((k) => k >= "2023")} · worst month ${Math.min(...mv).toFixed(1)}R · best ${Math.max(...mv).toFixed(1)}R · median ${[...mv].sort((a, b) => a - b)[mv.length >> 1].toFixed(1)}R`);
      console.log(`      year   ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m) => m.padStart(6)).join("")}   total`);
      for (const y of [...new Set(ks.map((k) => k.slice(0, 4)))]) {
        const row = Array.from({ length: 12 }, (_, m) => mo.get(`${y}-${String(m + 1).padStart(2, "0")}`));
        console.log(`      ${y}   ${row.map((v) => (v === undefined ? "     ." : ((v >= 0 ? "+" : "") + v.toFixed(1)).padStart(6))).join("")}   ${((s) => (s >= 0 ? "+" : "") + s.toFixed(1))(row.reduce((s: number, v) => s + (v ?? 0), 0)).padStart(6)}`);
      }
      // daily R correlation between symbols
      const syms = [...new Set(book.map((r) => r.sym))];
      const daily = syms.map((s) => { const m = new Map<string, number>(); for (const x of ts.filter((x) => x.sym === s)) m.set(dayKey(x.at), (m.get(dayKey(x.at)) ?? 0) + x.r); return m; });
      console.log(`  daily-R correlation (1×, weekdays incl. zero days, ${weekdays.length} days):`);
      console.log(`      ${"".padEnd(7)}${syms.map((s) => s.padStart(8)).join("")}`);
      syms.forEach((s, i) => console.log(`      ${s.padEnd(7)}${syms.map((_, j) => corr(weekdays.map((k) => daily[i].get(k) ?? 0), weekdays.map((k) => daily[j].get(k) ?? 0)).toFixed(2).padStart(8)).join("")}`));
      // account
      const per = [["all", () => true], ["IS", (x: Trade) => x.at < CUT], ["OOS", (x: Trade) => x.at >= CUT]] as const;
      for (const s2 of [0, 1]) {
        const t2 = book.flatMap((r) => r.ts[s2]);
        console.log(`  $1,500 @ 1% risk, ×0.5 for a 2nd+ concurrent same-symbol same-direction trade, ${s2 + 1}× spread: ${per.map(([k, f], pi) => { const a = account(t2.filter(f), YEARS[pi]); return `${k} CAGR ${a.cagr.toFixed(1)}% maxDD ${a.dd.toFixed(1)}% (end $${a.bal.toFixed(0)})`; }).join(" · ")}`);
      }
    }
  }
}
main();
