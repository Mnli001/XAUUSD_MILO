/**
 * The LIVE gold system, unchanged, on other broker markets (research only; nothing here changes the live system).
 * Broker exports in MT5 Common/Files: xau_*.csv (gold) and sym_<SYMBOL>_{m15,h4,d1}.csv (same format, server time,
 * shifted to UTC on the EU clock like scripts/broker-data.ts). Machinery copied from scripts/exposure-cap-research.ts
 * / scripts/export-equity-curves.ts: 3 session breakouts of src/lib/setup/sessionRules.ts, daily + 4h scoreSeries
 * aligned to CLOSED bars, sign agreement, NY |D1| ≥ 35, stop = range mid, min stop 0.25 × daily ATR, first
 * trend-agreeing breakout decides the day, entry next bar open ± spread, stop checked first in a bar, gaps fill at
 * the open, Friday flat 20:00, trades crossing an M15 hole > 4 days dropped. The gold-only "risk > $0.20" guard is
 * scaled to 1e-4 × price on the other markets (it never binds next to the ATR floor).
 * Per market × setup: IS (< 2023) / OOS (≥ 2023), base spread and 2×, plus a 500-seed random-side test on OOS.
 * PASS = avg R > +0.05 and PF > 1.10 in IS and OOS at both spreads and OOS random-side p < 0.05.
 * Exploratory (labelled): one variant per market = the setups that pass IS alone at both spreads.
 * Portfolio: gold + passing market-setups, same % risk, conviction ×1.25/×0.75, same-direction ×0.5 per market.
 *   npx tsx scripts/multi-market-research.ts [outFile]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, sizeFactor, type SessionRule } from "../src/lib/setup/sessionRules";

const FILES = path.join(homedir(), "AppData", "Roaming", "MetaQuotes", "Terminal", "Common", "Files");
const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, WK = 7 * DAY, YR = 365.25 * DAY, HOLE = 4 * DAY, CUT = Date.UTC(2023, 0, 1);
const START = 1500, SEEDS = 500, DD_TARGETS = [7.5, 11.1];
const OUT_FILE = process.argv[2];
const LINES: string[] = [];
const log = (s = "") => { console.log(s); LINES.push(s); };

// ───────────────────────────── loader (generalised scripts/broker-data.ts) ─────────────────────────────
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
const offsetH = (serverMs: number) => { const y = new Date(serverMs).getUTCFullYear(), a = serverMs - 2 * H; return a >= lastSunday(y, 2) && a < lastSunday(y, 9) ? 3 : 2; };
function loadFile(prefix: string, tf: string): Candle[] {
  const rows = readFileSync(path.join(FILES, `${prefix}_${tf}.csv`), "latin1").trim().split(/\r?\n/).slice(1);
  return rows.map((l) => { const [t, o, h, lo, c] = l.split(",").map(Number), s = t * 1000; return { time: new Date(s - offsetH(s) * H), open: o, high: h, low: lo, close: c }; });
}

type Mkt = { id: string; prefix: string; spread: number; minRisk: (px: number) => number };
const MARKETS: Mkt[] = [
  { id: "XAUUSD", prefix: "xau", spread: 0.3, minRisk: () => 0.2 },
  { id: "XAGUSD", prefix: "sym_XAGUSD.m", spread: 0.03, minRisk: (p) => 1e-4 * p },
  { id: "EURUSD", prefix: "sym_EURUSD.m", spread: 0.00012, minRisk: (p) => 1e-4 * p },
  { id: "GBPUSD", prefix: "sym_GBPUSD.m", spread: 0.00018, minRisk: (p) => 1e-4 * p },
  { id: "USDJPY", prefix: "sym_USDJPY.m", spread: 0.015, minRisk: (p) => 1e-4 * p },
  { id: "AUDUSD", prefix: "sym_AUDUSD.m", spread: 0.00014, minRisk: (p) => 1e-4 * p },
  { id: "US30", prefix: "sym_US30.std", spread: 2.5, minRisk: (p) => 1e-4 * p },
  { id: "BTCUSD", prefix: "sym_BTCUSD.m", spread: 25, minRisk: (p) => 1e-4 * p },
];

type Ctx = { m15: Candle[]; t: number[]; daily: (number | null)[]; four: (number | null)[]; atrD: number[]; activeFrom: number; weeksIS: number; weeksOOS: number; daysIS: number; daysOOS: number; holes: string[] };
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const hourOf = (d: Date) => d.getUTCHours() + d.getUTCMinutes() / 60;
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const monthKey = (ms: number) => new Date(ms).toISOString().slice(0, 7);

function buildCtx(m: Mkt): Ctx {
  const m15 = loadFile(m.prefix, "m15").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = loadFile(m.prefix, "h4"), d1 = loadFile(m.prefix, "d1");
  const t = m15.map((c) => c.time.getTime()), dec = t.map((x) => x + M15);
  const daily = alignClosed(dec, d1, scoreSeries(d1), "1day"), four = alignClosed(dec, h4, scoreSeries(h4), "4h");
  const atrD = alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN);
  const a0 = daily.findIndex((d, i) => d !== null && four[i] !== null && Number.isFinite(atrD[i]));
  const activeFrom = t[a0];
  // covered weeks = weeks with ≥ 300 M15 bars, from the first bar the daily score exists (scoreSeries needs 210 D1 bars)
  const A0 = Date.UTC(2018, 11, 31), wk = new Map<number, number>(), dd = new Set<string>();
  for (let i = a0; i < t.length; i++) { const k = Math.floor((t[i] - A0) / WK); wk.set(k, (wk.get(k) ?? 0) + 1); }
  const full = [...wk].filter(([, n]) => n >= 300).map(([k]) => A0 + k * WK);
  for (let i = a0; i < t.length; i++) { const d = new Date(t[i]).getUTCDay(); if (d >= 1 && d <= 5) dd.add(dayKey(t[i])); }
  const days = [...dd];
  const holes: string[] = [];
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] > HOLE) holes.push(`${dayKey(t[i - 1])}→${dayKey(t[i])}`);
  return {
    m15, t, daily, four, atrD, activeFrom, holes,
    weeksIS: full.filter((w) => w < CUT).length, weeksOOS: full.filter((w) => w >= CUT).length,
    daysIS: days.filter((d) => Date.parse(d) < CUT).length, daysOOS: days.filter((d) => Date.parse(d) >= CUT).length,
  };
}

// ───────────────────────────── trades ─────────────────────────────
/** rAlt = R of the same signal taken in the OTHER direction (stop/target mirrored), for the random-side test. */
type Trade = { mkt: string; rule: string; r: number; rAlt: number; at: number; entryT: number; end: number; side: number; d1: number; h4: number; risk: number };

function walk(c: Ctx, j0: number, side: number, entry: number, stop: number, target: number, risk: number, exitAt: number) {
  const { m15, t } = c, R = (px: number) => (side * (px - entry)) / risk;
  for (let j = j0; j < m15.length; j++) {
    const b = m15[j];
    if (j > j0 && t[j] - t[j - 1] > HOLE) return null;
    if (t[j] >= exitAt) return { r: R(b.open), end: t[j] };
    if (side > 0 ? b.low <= stop : b.high >= stop) return { r: R(side > 0 ? Math.min(stop, b.open) : Math.max(stop, b.open)), end: t[j] + M15 };
    if (side > 0 ? b.high >= target : b.low <= target) return { r: R(target), end: t[j] + M15 };
  }
  return null;
}
function ruleTrades(c: Ctx, m: Mkt, rule: SessionRule, spread: number): Trade[] {
  const { m15, t } = c, out: Trade[] = [];
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  for (let i = 0; i < m15.length - 1; i++) {
    const b = m15[i], k = dayKey(t[i]);
    if (k !== day) { day = k; hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = hourOf(b.time);
    if (h >= rule.rangeFrom && h < rule.rangeTo) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; continue; }
    if (done || h < rule.rangeTo || h >= rule.entryTo || n < rule.minBars) continue;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side) continue;
    const d = c.daily[i], f = c.four[i];
    if (sgn(d) !== side || sgn(f) !== side) continue;
    done = true;
    const mid = (hi + lo) / 2, R0 = Math.abs(b.close - mid);
    if (!(R0 >= rule.minStopAtr * c.atrD[i])) continue;
    if (rule.minDailyScore && Math.abs(d!) < rule.minDailyScore) continue;
    const nx = m15[i + 1];
    if (side * (nx.open - mid) <= 0) continue;
    const d0 = Date.parse(`${k}T00:00:00Z`), fri = new Date(d0).getUTCDay() === 5;
    const exitAt = rule.exit === "same20" || fri ? d0 + 20 * H : d0 + 31 * H;
    const entry = nx.open + side * spread, risk = side * (entry - mid);
    if (!(risk > m.minRisk(entry))) continue;
    const res = walk(c, i + 1, side, entry, mid, entry + side * rule.rr * risk, risk, exitAt);
    if (!res) continue;
    // mirrored: same entry bar, same stop distance, other side
    const e2 = nx.open - side * spread, alt = walk(c, i + 1, -side, e2, e2 + side * risk, e2 - side * rule.rr * risk, risk, exitAt);
    out.push({ mkt: m.id, rule: rule.id, r: res.r, rAlt: alt ? alt.r : 0, at: t[i], entryT: t[i + 1], end: res.end, side, d1: d!, h4: f!, risk });
  }
  return out;
}

// ───────────────────────────── stats ─────────────────────────────
type St = { n: number; pw: number; win: number; avg: number; pf: number; ddR: number };
function stats(q: Trade[], weeks: number): St {
  const n = q.length;
  if (!n) return { n: 0, pw: 0, win: NaN, avg: NaN, pf: NaN, ddR: 0 };
  let g = 0, l = 0, s = 0, w = 0;
  for (const x of q) { if (x.r > 0) { g += x.r; w++; } else l -= x.r; s += x.r; }
  let cum = 0, pk = 0, dd = 0;
  for (const x of [...q].sort((a, b) => a.end - b.end)) { cum += x.r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum); }
  return { n, pw: n / weeks, win: (100 * w) / n, avg: s / n, pf: l > 0 ? g / l : Infinity, ddR: dd };
}
const okSt = (s: St) => s.n > 0 && s.avg > 0.05 && s.pf > 1.1;
function mulberry(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
/** One-sided p: share of random-side seeds whose avg R ≥ the actual. */
function randSideP(q: Trade[], seed: number) {
  if (!q.length) return NaN;
  const act = q.reduce((s, x) => s + x.r, 0) / q.length, rnd = mulberry(seed);
  let ge = 0;
  for (let k = 0; k < SEEDS; k++) { let s = 0; for (const x of q) s += rnd() < 0.5 ? x.r : x.rAlt; if (s / q.length >= act - 1e-12) ge++; }
  return ge / SEEDS;
}

const f2 = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : x === Infinity ? "inf" : "-");
const sR = (x: number) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(3) : "  -   ");
const SHORT: Record<string, string> = { "asian-breakout": "asian", "ny-open-breakout": "ny-open", "ny-late-breakout": "ny-late" };

// ───────────────────────────── portfolio account ─────────────────────────────
function account(ts: Trade[], pct: number) {
  let bal = START, pk = START, dd = 0;
  const open: { mkt: string; side: number; usd: number; end: number }[] = [], mon = new Map<string, number>();
  const closeUntil = (tm: number) => {
    open.sort((a, b) => a.end - b.end);
    while (open.length && open[0].end <= tm) {
      const q = open.shift()!; bal += q.usd; pk = Math.max(pk, bal); dd = Math.max(dd, (100 * (pk - bal)) / pk);
      const mk = monthKey(q.end); mon.set(mk, (mon.get(mk) ?? 0) + q.usd);
    }
  };
  for (const x of ts) {
    closeUntil(x.entryT);
    const w = sizeFactor(x.d1, x.h4) * (open.some((o) => o.mkt === x.mkt && o.side === x.side) ? 0.5 : 1);
    open.push({ mkt: x.mkt, side: x.side, end: x.end, usd: (pct / 100) * bal * w * x.r });
  }
  closeUntil(Infinity);
  const months = [...mon.values()];
  return { bal, dd, ret: (100 * (bal - START)) / START, profMonths: (100 * months.filter((v) => v > 0).length) / months.length };
}
function eqRisk(ts: Trade[], target: number) {
  let lo = 0.01, hi = 25;
  if (account(ts, hi).dd < target) return hi;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (account(ts, m).dd < target) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

function main() {
  const C = new Map<string, Ctx>(), TR = new Map<string, Trade[][]>(); // [base, 2×]
  log("MULTI-MARKET TEST of the live gold system (3 session breakouts, exact live rules). IS < 2023-01-01 ≤ OOS.");
  log("Broker M15/H4/D1 exports, EU-clock server time → UTC. Trades crossing an M15 hole > 4 days dropped.");
  log("NOTE: scoreSeries needs 210 D1 bars, so a market's first trade is ~210 daily bars after its D1 export starts (gold has D1 from 2012).\n");
  log("DATA");
  for (const m of MARKETS) {
    const c = buildCtx(m);
    C.set(m.id, c);
    const ts = [m.spread, 2 * m.spread].map((sp) => SESSION_RULES.flatMap((r) => ruleTrades(c, m, r, sp)).sort((a, b) => a.entryT - b.entryT || a.at - b.at));
    TR.set(m.id, ts);
    const risks = ts[0].map((x) => x.risk).sort((a, b) => a - b), med = risks[risks.length >> 1] ?? NaN;
    const px = c.m15.at(-1)!.close;
    log(`  ${m.id.padEnd(7)} M15 ${dayKey(c.t[0])}→${dayKey(c.t.at(-1)!)} (${c.m15.length}) · active from ${dayKey(c.activeFrom)} · weeks IS ${c.weeksIS} OOS ${c.weeksOOS} · spread ${m.spread} (2× ${+(2 * m.spread).toFixed(6)}) = ${(100 * m.spread / med).toFixed(1)}% of median stop ${med.toPrecision(4)} (last px ${px}) · holes>4d: ${c.holes.join(", ") || "none"}`);
  }

  // ── main test ──
  type Row = { mkt: string; set: string; st: St[][]; p: number; pass: boolean }; // st[spread][period]
  const per = (q: Trade[], c: Ctx) => [stats(q.filter((x) => x.at < CUT), c.weeksIS), stats(q.filter((x) => x.at >= CUT), c.weeksOOS)];
  const evalSet = (m: Mkt, rules: string[], seed: number): Row => {
    const c = C.get(m.id)!, ts = TR.get(m.id)!, f = (q: Trade[]) => q.filter((x) => rules.includes(x.rule));
    const st = ts.map((q) => per(f(q), c)), p = randSideP(f(ts[0]).filter((x) => x.at >= CUT), seed);
    return { mkt: m.id, set: rules.length === 3 ? "ALL 3" : rules.map((r) => SHORT[r]).join("+"), st, p, pass: st.every((s) => s.every(okSt)) && p < 0.05 };
  };
  const ALL = SESSION_RULES.map((r) => r.id);
  const rows: Row[] = [];
  MARKETS.forEach((m, mi) => {
    for (const [ri, r] of SESSION_RULES.entries()) rows.push(evalSet(m, [r.id], 1000 + 10 * mi + ri));
    rows.push(evalSet(m, ALL, 1000 + 10 * mi + 9));
  });
  const hdr = "  market  setup    | spr |  IS:  n   /wk  win%   avgR    PF  ddR  | OOS:  n   /wk  win%   avgR    PF  ddR  | p(OOS) | pass";
  const line = (r: Row, si: number, label: string) => {
    const [a, b] = r.st[si];
    const cell = (s: St) => `${String(s.n).padStart(4)} ${f2(s.pw).padStart(5)} ${f2(s.win, 1).padStart(5)} ${sR(s.avg)} ${f2(s.pf).padStart(5)} ${f2(s.ddR, 1).padStart(5)}`;
    return `  ${r.mkt.padEnd(7)} ${r.set.padEnd(8)} | ${label} | ${cell(a)} |      ${cell(b)} | ${si === 0 ? f2(r.p, 3).padStart(6) : "      "} | ${si === 0 ? (r.pass ? "PASS" : "fail") : ""}`;
  };
  log("\nMAIN TEST — exact live rules, no per-market tuning (avg R / PF / win% unweighted; ddR = max drawdown of cumulative R; /wk = trades per covered week; p = 500-seed random-side test on OOS at base spread)");
  log("PASS = avgR > +0.05 and PF > 1.10 in IS and OOS at 1× and 2× spread, and OOS p < 0.05. XAUUSD = live reference (0.30 / 0.60).");
  log(hdr);
  for (const r of rows) { log(line(r, 0, " 1×")); log(line(r, 1, " 2×")); }

  // ── exploratory: setups that pass IS alone at both spreads ──
  log("\nEXPLORATORY (not the main test) — one variant per market: keep only the setups whose IS (2019–22) avgR > +0.05 and PF > 1.10 at both spreads; judged by the same pass rule");
  log(hdr);
  const expl: Row[] = [];
  MARKETS.forEach((m, mi) => {
    if (m.id === "XAUUSD") return;
    const keep = ALL.filter((id) => rows.find((r) => r.mkt === m.id && r.set === SHORT[id])!.st.every((s) => okSt(s[0])));
    if (!keep.length) { log(`  ${m.id.padEnd(7)} no setup passes IS → no variant`); return; }
    if (keep.length === 3) { log(`  ${m.id.padEnd(7)} all 3 pass IS → variant = main test`); return; }
    const r = evalSet(m, keep, 2000 + mi);
    expl.push(r); log(line(r, 0, " 1×")); log(line(r, 1, " 2×"));
  });

  // ── passing set ──
  const pass = new Map<string, string[]>(); // market → rules (main test only)
  for (const m of MARKETS) {
    if (m.id === "XAUUSD") continue;
    const tot = rows.find((r) => r.mkt === m.id && r.set === "ALL 3")!;
    const rules = tot.pass ? ALL : ALL.filter((id) => rows.find((r) => r.mkt === m.id && r.set === SHORT[id])!.pass);
    if (rules.length) pass.set(m.id, rules);
  }
  log(`\nPASSING SET (main test; a market that passes in total contributes all 3 setups, otherwise only its individually passing setups): ${[...pass].map(([k, v]) => `${k}[${v.map((r) => SHORT[r]).join(",")}]`).join(" ") || "none"}`);
  const explPass = expl.filter((r) => r.pass);
  log(`EXPLORATORY passes (not included in the portfolio below): ${explPass.map((r) => `${r.mkt}[${r.set}]`).join(" ") || "none"}`);

  // ── portfolio ──
  const g = C.get("XAUUSD")!;
  const yrs = [(g.weeksIS * WK) / YR, (g.weeksOOS * WK) / YR];
  const portfolio = (label: string, sets: Map<string, string[]>, si: number) => {
    const ts = [...sets].flatMap(([mk, rules]) => TR.get(mk)![si].filter((x) => rules.includes(x.rule))).sort((a, b) => a.entryT - b.entryT || a.at - b.at);
    const out: string[] = [];
    [0, 1].forEach((pi) => {
      const q = ts.filter((x) => (pi ? x.at >= CUT : x.at < CUT)), s = stats(q, pi ? g.weeksOOS : g.weeksIS);
      const a1 = account(q, 1), eq = DD_TARGETS.map((d) => { const pct = eqRisk(q, d), a = account(q, pct); return { pct, cagr: 100 * (Math.pow(a.bal / START, 1 / yrs[pi]) - 1) }; });
      out.push(`  ${label.padEnd(26)} ${pi ? "OOS" : "IS "} | ${String(s.n).padStart(4)} ${f2(s.pw).padStart(5)} ${f2(s.n / (pi ? g.daysOOS : g.daysIS)).padStart(5)} | ${f2(s.win, 1).padStart(5)} ${sR(s.avg)} ${f2(s.pf).padStart(5)} | ${f2(a1.profMonths, 0).padStart(4)}% | ${f2(a1.dd, 1).padStart(5)}% | ${eq.map((e) => `${f2(e.pct).padStart(5)}% ${f2(e.cagr, 1).padStart(6)}%`).join(" | ")}`);
    });
    return out;
  };
  const GOLD = new Map([["XAUUSD", ALL]]);
  const COMB = new Map([["XAUUSD", ALL], ...pass]);
  log("\nPORTFOLIO — each trade at the same % risk × conviction (1.25/0.75), ×0.5 if a same-direction position is open on the SAME market; concurrent positions allowed, no cap; closed-balance $1,500; CAGR over gold's covered years (IS " + f2(yrs[0]) + ", OOS " + f2(yrs[1]) + ")");
  log("  (IS for markets other than gold starts at their 'active from' date above; /day = per Mon–Fri trading day; prof.months = months with ≥1 closed trade that were positive)");
  log("  portfolio                  per |    n   /wk  /day |  win%   avgR    PF | prof.m |  DD@1% | risk@DD7.5  CAGR | risk@DD11.1 CAGR");
  for (const [si, lab] of [[0, "1× spread"], [1, "2× spread"]] as const) {
    for (const l of portfolio(`gold alone ${lab}`, GOLD, si)) log(l);
    if (pass.size) for (const l of portfolio(`combined ${lab}`, COMB, si)) log(l);
    if (!pass.size) for (const l of portfolio(`INFO gold+BTC(fails) ${lab}`, new Map([["XAUUSD", ALL], ["BTCUSD", ALL]]), si)) log(l);
  }

  // ── correlation ──
  const cm = ["XAUUSD", ...pass.keys()];
  const all = new Map([["XAUUSD", ALL], ...pass, ...explPass.map((r) => [r.mkt, ALL.filter((id) => r.set.split("+").includes(SHORT[id]))] as [string, string[]])]);
  const corrMk = [...new Set([...cm, ...explPass.map((r) => r.mkt)])];
  const t0 = Math.max(...corrMk.map((k) => C.get(k)!.activeFrom)), t1 = Math.min(...corrMk.map((k) => C.get(k)!.t.at(-1)!));
  const days: string[] = [];
  for (let d = Date.parse(`${dayKey(t0)}T00:00:00Z`); d <= t1; d += DAY) days.push(dayKey(d));
  const di = new Map(days.map((d, i) => [d, i]));
  const ser = corrMk.map((k) => { const v = new Array(days.length).fill(0); for (const x of TR.get(k)![0]) if (all.get(k)!.includes(x.rule)) { const i = di.get(dayKey(x.at)); if (i !== undefined) v[i] += x.r; } return v; });
  const corr = (a: number[], b: number[]) => { const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return c / Math.sqrt(va * vb); };
  log(`\nDAILY-R CORRELATION (sum of R per UTC signal day, base spread, all calendar days ${days[0]}→${days.at(-1)}, zero-filled; passing setups only${explPass.length ? "; exploratory passes marked *" : ""})`);
  const lab = (k: string) => (cm.includes(k) ? k : k + "*");
  log("  " + "".padEnd(8) + corrMk.map((k) => lab(k).padStart(8)).join(""));
  ser.forEach((a, i) => log("  " + lab(corrMk[i]).padEnd(8) + ser.map((b) => f2(corr(a, b)).padStart(8)).join("")));

  {
    // informational: every market's 3-setup daily R vs gold (passing or not), common window
    const mk = MARKETS.map((m) => m.id), u0 = Math.max(...mk.map((k) => C.get(k)!.activeFrom)), u1 = Math.min(...mk.map((k) => C.get(k)!.t.at(-1)!));
    const dd: string[] = [];
    for (let d = Date.parse(`${dayKey(u0)}T00:00:00Z`); d <= u1; d += DAY) dd.push(dayKey(d));
    const ix = new Map(dd.map((d, i) => [d, i]));
    const ss = mk.map((k) => { const v = new Array(dd.length).fill(0); for (const x of TR.get(k)![0]) { const i = ix.get(dayKey(x.at)); if (i !== undefined) v[i] += x.r; } return v; });
    log(`
INFORMATIONAL — daily-R correlation, all markets, ALL 3 setups (none pass), ${dd[0]}→${dd.at(-1)}`);
    log("  " + "".padEnd(8) + mk.map((k) => k.padStart(8)).join(""));
    ss.forEach((a, i) => log("  " + mk[i].padEnd(8) + ss.map((b) => f2(corr(a, b)).padStart(8)).join("")));
  }
  if (OUT_FILE) { writeFileSync(OUT_FILE, LINES.join("\n") + "\n"); console.log(`\nwrote ${OUT_FILE}`); }
}
main();
