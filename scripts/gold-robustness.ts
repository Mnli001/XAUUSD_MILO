/**
 * Robustness report for the LIVE gold session breakouts (src/lib/setup/sessionRules.ts), breakout entry, live exits.
 * Loader and engine copied from scripts/gold-entry-modes.ts (it runs on import, so it cannot be imported), then
 * parameterised for costs and stop placement. Nothing is re-tuned: every run uses SESSION_RULES as deployed.
 * Writes docs/robustness-2026-12.md and prints a short summary.
 *   npx tsx scripts/gold-robustness.ts
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { alignClosed } from "../src/lib/bot/backtest";
import { atrSeries, type Candle } from "../src/lib/analysis/indicators";
import { scoreSeries } from "../src/lib/bot/strategy";
import { SESSION_RULES, type SessionRule } from "../src/lib/setup/sessionRules";

// ───────── loader + data (verbatim from gold-entry-modes.ts) ─────────
const M15 = 15 * 6e4, H = 36e5, DAY = 864e5, HOLE = 4 * DAY, FLOOR = 0.2, SWAP = 0.25, CUT = 2023;
const FILES = path.join(homedir(), "AppData", "Roaming", "MetaQuotes", "Terminal", "Common", "Files");
const lastSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m + 1, 0, 1)); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.getTime(); };
const offsetH = (s: number) => { const y = new Date(s).getUTCFullYear(), a = s - 2 * H; return a >= lastSunday(y, 2) && a < lastSunday(y, 9) ? 3 : 2; };
const STEP: Record<string, number> = { m15: M15, h4: 4 * H, d1: DAY };
function inWeekendGap(time: Date, stepMs: number) {
  const t = time.getTime(), fri = Math.floor(t / DAY) * DAY - ((time.getUTCDay() + 2) % 7) * DAY + 22 * H;
  return t >= fri && t + stepMs <= fri + 2 * DAY;
}
function load(tf: string): Candle[] {
  const rows = readFileSync(path.join(FILES, `xau_${tf}.csv`), "latin1").trim().split(/\r?\n/).slice(1);
  return rows.map((l) => { const [t, o, h, lo, c] = l.split(",").map(Number), s = t * 1000; return { time: new Date(s - offsetH(s) * H), open: o, high: h, low: lo, close: c }; })
    .filter((c) => !inWeekendGap(c.time, STEP[tf]));
}
const m15 = load("m15").filter((b) => b.time.getUTCFullYear() >= 2019), h4 = load("h4"), d1 = load("d1");
const t = m15.map((c) => c.time.getTime()), dec = t.map((x) => x + M15);
const daily = alignClosed(dec, d1, scoreSeries(d1), "1day"), four = alignClosed(dec, h4, scoreSeries(h4), "4h");
const atrD = alignClosed(dec, d1, atrSeries(d1), "1day").map((x) => x ?? NaN);
const sgn = (x: number | null) => (x === null ? 0 : Math.sign(x));
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const rolloverOf = (d0: number) => { const y = new Date(d0).getUTCFullYear(), noon = d0 + 12 * H; return d0 + (noon >= lastSunday(y, 2) && noon < lastSunday(y, 9) ? 21 : 22) * H; };
function swapNights(a: number, b: number) {
  let n = 0;
  for (let d0 = Math.floor(a / DAY) * DAY; d0 < b; d0 += DAY) { const r = rolloverOf(d0); if (r > a && r < b) n += new Date(d0).getUTCDay() === 3 ? 3 : 1; }
  return n;
}
function walk(j0: number, side: number, stop: number, target: number, exitAt: number) {
  for (let j = j0; j < m15.length; j++) {
    const c = m15[j];
    if (j > j0 && t[j] - t[j - 1] > HOLE) return null;
    if (j > j0 && t[j] >= exitAt) return { px: c.open, end: t[j], why: "TIME" };
    if (side > 0 ? c.low <= stop : c.high >= stop) return { px: j === j0 ? stop : side > 0 ? Math.min(stop, c.open) : Math.max(stop, c.open), end: t[j] + M15, why: "SL" };
    if (j > j0 && (side > 0 ? c.high >= target : c.low <= target)) return { px: target, end: t[j] + M15, why: "TP" };
  }
  return null;
}

// ───────── parameterised engine ─────────
type StopKind = "mid" | "edge" | "candle" | "atrFloor";
type Cfg = { spread: number; commission: number; slipR: number; stop: StopKind; news?: { from: number; to: number; spread: number } };
const LIVE: Cfg = { spread: 0.3, commission: 0, slipR: 0, stop: "mid" };
type Trade = { rule: string; side: number; at: number; fillAt: number; end: number; r: number; year: number; why: string; dow: number; atr: number; atrPct: number; dScore: number };

function run(rule: SessionRule, cfg: Cfg): Trade[] {
  const out: Trade[] = [];
  let day = "", hi = -Infinity, lo = Infinity, n = 0, done = false;
  for (let i = 0; i < m15.length - 1; i++) {
    const b = m15[i], k = dayKey(t[i]);
    if (k !== day) { day = k; hi = -Infinity; lo = Infinity; n = 0; done = false; }
    const h = b.time.getUTCHours() + b.time.getUTCMinutes() / 60;
    if (h >= rule.rangeFrom && h < rule.rangeTo) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); n++; continue; }
    if (done || h < rule.rangeTo || h >= rule.entryTo || n < rule.minBars) continue;
    const side = b.close > hi ? 1 : b.close < lo ? -1 : 0;
    if (!side) continue;
    const d = daily[i], f = four[i];
    if (sgn(d) !== side || sgn(f) !== side) continue;
    done = true;
    const mid = (hi + lo) / 2;
    // signal filters stay the live ones for every stop variant, so variants differ only in where the stop sits
    if (!(Math.abs(b.close - mid) >= rule.minStopAtr * atrD[i])) continue;
    if (rule.minDailyScore && Math.abs(d!) < rule.minDailyScore) continue;
    const d0 = Date.parse(`${k}T00:00:00Z`), fri = new Date(d0).getUTCDay() === 5;
    const exitAt = rule.exit === "same20" || fri ? d0 + 20 * H : d0 + 31 * H;
    const j = i + 1, px = m15[j].open;
    if (side * (px - mid) <= 0) continue;
    const fh = (t[j] - d0) / H;
    const spread = cfg.news && fh >= cfg.news.from && fh < cfg.news.to ? cfg.news.spread : cfg.spread;
    const entry = px + side * spread;
    const stop = cfg.stop === "mid" ? mid
      : cfg.stop === "edge" ? (side > 0 ? lo : hi)
      : cfg.stop === "candle" ? (side > 0 ? b.low : b.high)
      : entry - side * Math.max(side * (entry - mid), 0.5 * atrD[i]);
    const risk = side * (entry - stop);
    if (!(risk > FLOOR)) continue;
    const ex = walk(j, side, stop, entry + side * rule.rr * risk, exitAt);
    if (!ex) continue;
    const r = (side * (ex.px - entry) - SWAP * swapNights(t[j], ex.end) - cfg.commission) / risk - cfg.slipR;
    out.push({ rule: rule.id, side, at: t[i], fillAt: t[j], end: ex.end, r, year: new Date(t[i]).getUTCFullYear(), why: ex.why,
      dow: new Date(t[i]).getUTCDay(), atr: atrD[i], atrPct: atrD[i] / b.close, dScore: Math.abs(d!) });
  }
  return out;
}
const runAll = (cfg: Cfg) => SESSION_RULES.flatMap((r) => run(r, cfg)).sort((a, b) => a.end - b.end);

// ───────── stats ─────────
function stats(tr: Trade[]) {
  let g = 0, l = 0, w = 0, cum = 0, pk = 0, dd = 0, run = 0, streak = 0;
  for (const x of [...tr].sort((a, b) => a.end - b.end)) {
    if (x.r > 0) { g += x.r; w++; } else l -= x.r;
    cum += x.r; pk = Math.max(pk, cum); dd = Math.max(dd, pk - cum);
    run = x.r < 0 ? run + 1 : 0; streak = Math.max(streak, run);
  }
  return { n: tr.length, win: tr.length ? w / tr.length : 0, avg: tr.length ? cum / tr.length : 0, pf: l ? g / l : Infinity, tot: cum, dd, streak };
}
/** $100k, fixed % of the CLOSED balance at entry; a leg's P&L lands at its close (overlapping legs size off the same balance). */
function account(tr: Trade[], pct: number) {
  const open: { end: number; pnl: number }[] = [];
  let bal = 100_000, pk = bal, dd = 0;
  const settle = (tm: number) => { open.sort((a, b) => a.end - b.end); while (open.length && open[0].end <= tm) { bal += open.shift()!.pnl; pk = Math.max(pk, bal); dd = Math.max(dd, (pk - bal) / pk); } };
  for (const x of [...tr].sort((a, b) => a.fillAt - b.fillAt)) { settle(x.fillAt); open.push({ end: x.end, pnl: bal * (pct / 100) * x.r }); }
  settle(Infinity);
  const yrs = tr.length ? (Math.max(...tr.map((x) => x.end)) - Math.min(...tr.map((x) => x.fillAt))) / (365.25 * DAY) : 1;
  return { final: bal, ret: bal / 1e5 - 1, cagr: Math.pow(bal / 1e5, 1 / yrs) - 1, dd };
}

// ───────── formatting ─────────
const f1 = (x: number) => (x >= 0 ? "+" : "") + x.toFixed(1), f2 = (x: number) => (x >= 0 ? "+" : "") + x.toFixed(2);
const pct = (x: number, d = 1) => `${(100 * x).toFixed(d)}%`, pf = (x: number) => (isFinite(x) ? x.toFixed(2) : "∞");
const usd = (x: number) => "$" + Math.round(x).toLocaleString("en-US");
const table = (head: string[], rows: (string | number)[][]) =>
  [`| ${head.join(" | ")} |`, `|${head.map((_, i) => (i ? "---:" : "---")).join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
const SHEAD = ["", "n", "win%", "avg R", "PF", "total R"];
const srow = (label: string, tr: Trade[]) => { const s = stats(tr); return [label, s.n, pct(s.win, 0), f2(s.avg), pf(s.pf), f1(s.tot)]; };
function breakdown(title: string, tr: Trade[], key: (x: Trade) => string, order?: string[]) {
  const groups = new Map<string, Trade[]>();
  for (const x of tr) { const k = key(x); groups.set(k, [...(groups.get(k) ?? []), x]); }
  const keys = order ?? [...groups.keys()].sort();
  return `### ${title}\n\n${table(SHEAD, keys.filter((k) => groups.has(k)).map((k) => srow(k, groups.get(k)!)))}\n`;
}
const tercileCuts = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return [s[Math.floor(s.length / 3)], s[Math.floor((2 * s.length) / 3)]]; };

// ───────── Monte Carlo ─────────
function mulberry32(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const quant = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
/** shortcut: trades compound one after another (no overlap), slightly harsher on DD than the overlap-aware account(); fine for sizing. */
function monteCarlo(rs: number[], pctRisk: number, mode: "shuffle" | "boot", sims = 10_000, seed = 20261201) {
  const rnd = mulberry32(seed), n = rs.length, fin: number[] = [], dds: number[] = [], sts: number[] = [], seq = new Array<number>(n);
  let below = 0;
  for (let s = 0; s < sims; s++) {
    if (mode === "boot") for (let i = 0; i < n; i++) seq[i] = rs[Math.floor(rnd() * n)];
    else { for (let i = 0; i < n; i++) seq[i] = rs[i]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [seq[i], seq[j]] = [seq[j], seq[i]]; } }
    let bal = 1, pk = 1, dd = 0, run = 0, st = 0;
    for (const r of seq) { bal *= 1 + (pctRisk / 100) * r; pk = Math.max(pk, bal); dd = Math.max(dd, 1 - bal / pk); run = r < 0 ? run + 1 : 0; st = Math.max(st, run); }
    fin.push(bal - 1); dds.push(dd); sts.push(st); if (bal < 1) below++;
  }
  return { medRet: quant(fin, 0.5), p5Ret: quant(fin, 0.05), medDD: quant(dds, 0.5), p95DD: quant(dds, 0.95), p95Streak: quant(sts, 0.95), pBelow: below / sims };
}

// ═════════ build the report ═════════
const base = runAll(LIVE), S = stats(base);
// self-check: must reproduce gold-entry-modes.ts breakout mode (+103.9R, PF 1.49)
assert.ok(Math.abs(S.tot - 103.9) < 0.5, `baseline total ${S.tot.toFixed(2)}R drifted from gold-entry-modes +103.9R`);
// gold-entry-modes merges same-bar NY open + NY late legs into one row (PF 1.49); per trade it is ~1.48
assert.ok(Math.abs(S.pf - 1.49) < 0.02, `baseline PF ${S.pf.toFixed(3)} drifted from 1.49`);

const md: string[] = [];
const first = new Date(Math.min(...base.map((x) => x.at))).toISOString().slice(0, 10), last = new Date(Math.max(...base.map((x) => x.end))).toISOString().slice(0, 10);
const a05 = account(base, 0.5), a1 = account(base, 1);
md.push(`# Gold session breakouts: robustness report (2026-12)

Research only, generated by \`scripts/gold-robustness.ts\`. Live rules from \`src/lib/setup/sessionRules.ts\`, breakout entry
(next bar's open), live exits, broker M15/H4/D1 candles converted to UTC. Costs unless stated: $0.30 spread on entry,
$0.25/oz/night swap (Wednesday ×3). All R are net and per trade (one trade = one rule's leg; a NY open and a NY late
signal on the same bar are two trades). Account: $100,000, fixed % of the closed balance at entry, legs settle at close.

**Baseline** ${first} → ${last}: ${S.n} trades, ${f1(S.tot)}R, PF ${pf(S.pf)}, win ${pct(S.win, 0)}, avg ${f2(S.avg)}R,
max drawdown ${S.dd.toFixed(1)}R (close order), longest losing streak ${S.streak}.
$100k at 0.5%: ${usd(a05.final)} (CAGR ${pct(a05.cagr)}, max DD ${pct(a05.dd)}) · at 1%: ${usd(a1.final)} (CAGR ${pct(a1.cagr)}, max DD ${pct(a1.dd)}).
Self-check passed: total within 0.5R of the gold-entry-modes baseline (+103.9R; its PF 1.49 counts same-bar NY open + NY late
legs as one row, per trade it is ${pf(S.pf)}). The M15 history starts ${first.slice(0, 7)}, so 2019 holds only a few trades.
`);

// 1. breakdowns
const NAMES: Record<string, string> = { "asian-breakout": "Asian", "ny-open-breakout": "NY open", "ny-late-breakout": "NY late" };
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const [pc1, pc2] = tercileCuts(base.map((x) => x.atrPct)), [ac1, ac2] = tercileCuts(base.map((x) => x.atr));
md.push(`## 1. Breakdowns (live rules, all ${S.n} trades)\n`);
md.push(breakdown("Per setup", base, (x) => NAMES[x.rule], ["Asian", "NY open", "NY late"]));
md.push(breakdown("Side", base, (x) => (x.side > 0 ? "BUY" : "SELL"), ["BUY", "SELL"]));
md.push(breakdown("Day of week (signal day, UTC)", base, (x) => DOW[x.dow], DOW));
md.push(breakdown("Year", base, (x) => String(x.year)));
md.push(breakdown(`Volatility: daily ATR as % of price, terciles (cuts ${pct(pc1, 2)} / ${pct(pc2, 2)})`, base,
  (x) => (x.atrPct < pc1 ? "low" : x.atrPct < pc2 ? "mid" : "high"), ["low", "mid", "high"]));
md.push(breakdown(`Volatility: absolute daily ATR terciles (cuts $${ac1.toFixed(1)} / $${ac2.toFixed(1)}; mostly a proxy for year since gold's price roughly doubled)`, base,
  (x) => (x.atr < ac1 ? "low" : x.atr < ac2 ? "mid" : "high"), ["low", "mid", "high"]));
md.push(breakdown("Trend strength |daily score|", base, (x) => (x.dScore < 35 ? "<35" : x.dScore < 65 ? "35–65" : "≥65"), ["<35", "35–65", "≥65"]));
md.push(breakdown("Exit type", base, (x) => x.why, ["TP", "SL", "TIME"]));
md.push(`Tercile cut points are taken over the whole sample (hindsight); they describe, they are not a filter.
"<35" trades are Asian only, since both NY rules require |daily| ≥ 35.\n`);

// 2. walk-forward
const folds = [[2022, 2023], [2023, 2024], [2024, 2025], [2025, 2026]];
const wf = folds.map(([trainTo, test]) => ({ trainTo, test, tr: stats(base.filter((x) => x.year <= trainTo)), te: base.filter((x) => x.year === test) }));
md.push(`## 2. Walk-forward, fixed rules\n
Nothing is re-fitted per fold: the same live rules run on every window. **Caveat:** the session settings were chosen on
2019–2022 broker history (and the NY |daily| ≥ 35 filter was checked on both periods, see sessionRules.ts), so only 2023 →
is genuinely out-of-sample; the later "train" windows include data the rules were not tuned on, which makes this a
stability check, not an optimiser walk-forward.\n
${table(["train → test", "train total R", "train avg R", "test n", "test win%", "test avg R", "test PF", "test total R", "test $100k @1%"],
  wf.map((w) => { const s = stats(w.te), a = account(w.te, 1); return [`2019–${w.trainTo} → ${w.test}`, f1(w.tr.tot), f2(w.tr.avg), s.n, pct(s.win, 0), f2(s.avg), pf(s.pf), f1(s.tot), pct(a.ret)]; }))}\n`);
const oos = base.filter((x) => x.year >= CUT), is = base.filter((x) => x.year < CUT), so = stats(oos), si = stats(is);
md.push(`2019–22 (in-sample): ${si.n} trades, ${f1(si.tot)}R, avg ${f2(si.avg)}R, PF ${pf(si.pf)} · 2023 → (out-of-sample): ${so.n} trades, ${f1(so.tot)}R, avg ${f2(so.avg)}R, PF ${pf(so.pf)}. ${new Date(Math.max(...base.map((x) => x.end))).getUTCFullYear() === 2026 ? "2026 is a partial year (data to " + last + ")." : ""}\n`);

// 3. cost sensitivity
const costCases: [string, Cfg][] = [
  ["Live: spread $0.30", LIVE],
  ["Spread $0.50", { ...LIVE, spread: 0.5 }],
  ["Slippage +0.1R / trade", { ...LIVE, slipR: 0.1 }],
  ["Slippage +0.2R / trade", { ...LIVE, slipR: 0.2 }],
  ["Commission $7/lot RT ($0.07/oz)", { ...LIVE, commission: 0.07 }],
  ["News: $1.00 spread, entry 12:30–13:30 UTC (literal)", { ...LIVE, news: { from: 12.5, to: 13.5, spread: 1 } }],
  ["News: $1.00 spread, entry 13:30–14:30 UTC (first hour of NY entries)", { ...LIVE, news: { from: 13.5, to: 14.5, spread: 1 } }],
  ["Combined: $0.50 spread + $0.07 comm + 0.1R slip + news 13:30–14:30", { spread: 0.5, commission: 0.07, slipR: 0.1, stop: "mid", news: { from: 13.5, to: 14.5, spread: 1 } }],
];
const newsHit = (from: number, to: number) => base.filter((x) => { const h = (x.fillAt - Date.parse(`${dayKey(x.fillAt)}T00:00:00Z`)) / H; return h >= from && h < to; }).length;
const costRows = costCases.map(([label, cfg]) => { const tr = runAll(cfg), s = stats(tr); return { label, s, a: account(tr, 1), ins: stats(tr.filter((x) => x.year < CUT)), oos: stats(tr.filter((x) => x.year >= CUT)) }; });
md.push(`## 3. Cost sensitivity\n
Spread is paid on entry (as in the engine), and changes the risk, the target and, at the ${FLOOR} floor, which trades qualify,
so every case is a full re-run. Slippage is subtracted per trade in R; commission is $0.07/oz taken off the P&L.\n
${table(["case", "n", "total R", "PF", "avg R", "2019–22 R", "2023→ R", "$100k @1% CAGR"],
  costRows.map((c) => [c.label, c.s.n, f1(c.s.tot), pf(c.s.pf), f2(c.s.avg), f1(c.ins.tot), f1(c.oos.tot), pct(c.a.cagr)]))}\n
The literal news window (entries 12:30–13:30 UTC) touches ${newsHit(12.5, 13.5)} trades: no rule can enter then (Asian entries
stop at 12:00, NY open entries start at 13:45). The 13:30–14:30 window, which holds the first hour of NY-open entries and the
14:30 US data/open, touches ${newsHit(13.5, 14.5)} trades.\n`);

// 4. Monte Carlo
const rs = base.map((x) => x.r);
const mc = [1, 0.5].flatMap((p) => (["shuffle", "boot"] as const).map((m) => ({ p, m, ...monteCarlo(rs, p, m) })));
md.push(`## 4. Monte Carlo (${rs.length} trade R values, 10,000 runs each, seed 20261201)\n
Shuffle reorders the actual trades; bootstrap draws ${rs.length} trades with replacement. Trades compound one after another
at a fixed % of balance (no overlap). With fixed-fraction sizing the final return of a shuffle is the same in every run
(the product does not depend on order), so only its drawdown and streak columns carry information.\n
${table(["risk", "method", "median final return", "5th pct final return", "median max DD", "95th pct max DD", "95th pct worst losing streak", "P(end below start)"],
  mc.map((x) => [`${x.p}%`, x.m === "boot" ? "bootstrap" : "shuffle", pct(x.medRet, 0), pct(x.p5Ret, 0), pct(x.medDD), pct(x.p95DD), x.p95Streak, pct(x.pBelow, 2)]))}\n`);
const grid = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((p) => ({ p, b: monteCarlo(rs, p, "boot"), s: monteCarlo(rs, p, "shuffle") }));
md.push(`Risk ladder (95th pct max DD, both methods):\n\n${table(["risk", "bootstrap p95 DD", "shuffle p95 DD", "bootstrap median return", "bootstrap 5th pct return"],
  grid.map((g) => [`${g.p}%`, pct(g.b.p95DD), pct(g.s.p95DD), pct(g.b.medRet, 0), pct(g.b.p5Ret, 0)]))}\n`);
const safe = grid.filter((g) => Math.max(g.b.p95DD, g.s.p95DD) < 0.2).at(-1);

// 5. stop variants
const STOPS: [StopKind, string][] = [["mid", "(a) range middle (live)"], ["edge", "(b) opposite range edge"], ["candle", "(c) breakout candle low/high"], ["atrFloor", "(d) max(middle, 0.5×daily ATR)"]];
const sv = STOPS.map(([k, label]) => {
  const tr = runAll({ ...LIVE, stop: k }), p1 = tr.filter((x) => x.year < CUT), p2 = tr.filter((x) => x.year >= CUT);
  return { k, label, p: [p1, p2].map((x) => ({ s: stats(x), a: account(x, 1) })) };
});
md.push(`## 5. Stop variants\n
Same signals and live filters (incl. the 0.25×ATR distance check against the range middle); only the stop moves, target =
rr × that variant's own risk, risk must exceed $${FLOOR}. Account columns restart at $100k in each period, 1% risk.\n`);
["2019–2022 (rules chosen here)", "2023 → (out-of-sample)"].forEach((title, pi) => md.push(`### ${title}\n\n${table(["stop", "n", "total R", "PF", "avg R", "max DD R", "$100k @1% end", "CAGR", "max DD %"],
  sv.map((v) => { const { s, a } = v.p[pi]; return [v.label, s.n, f1(s.tot), pf(s.pf), f2(s.avg), s.dd.toFixed(1), usd(a.final), pct(a.cagr), pct(a.dd)]; }))}\n`));
const live = sv[0];
// "beats" = higher total R AND higher PF than live in both periods; avg R is reported but n differs, so total R + PF decide
const oosOnly = sv.slice(1).filter((v) => v.p[1].s.pf > live.p[1].s.pf && v.p[1].s.dd < live.p[1].s.dd && v.p.every((q, pi) => q.s.tot < live.p[pi].s.tot));
const beats = sv.slice(1).filter((v) => v.p.every((q, pi) => q.s.tot > live.p[pi].s.tot && q.s.pf > live.p[pi].s.pf));

// 6. verdict
const byRule = (id: string) => [stats(is.filter((x) => x.rule === id)), stats(oos.filter((x) => x.rule === id))];
const ruleLine = Object.entries(NAMES).map(([id, nm]) => { const [a, b] = byRule(id); return `${nm} ${f1(a.tot)}R → ${f1(b.tot)}R (PF ${pf(a.pf)} → ${pf(b.pf)})`; }).join("; ");
const yearsNeg = [...new Set(base.map((x) => x.year))].filter((y) => stats(base.filter((x) => x.year === y)).tot < 0);
const costOf = (label: string) => costRows.find((c) => c.label.startsWith(label))!;
const boot1 = mc.find((x) => x.p === 1 && x.m === "boot")!, boot05 = mc.find((x) => x.p === 0.5 && x.m === "boot")!;
md.push(`## 6. Verdict

**Robust**
- The edge holds out-of-sample: 2023 → made ${f1(so.tot)}R at PF ${pf(so.pf)} vs ${f1(si.tot)}R at PF ${pf(si.pf)} on the 2019–22 window the rules were chosen on. Per rule (2019–22 → 2023→): ${ruleLine}.
- It survives realistic cost stress: $0.50 spread ${f1(costOf("Spread $0.50").s.tot)}R (PF ${pf(costOf("Spread $0.50").s.pf)}), $7/lot commission ${f1(costOf("Commission").s.tot)}R, the combined worst case ${f1(costOf("Combined").s.tot)}R (PF ${pf(costOf("Combined").s.pf)}).
- Bootstrap at 1%: P(ending below start) ${pct(boot1.pBelow, 2)}, 5th-percentile final return ${pct(boot1.p5Ret, 0)}.

**Fragile**
- Thin per-trade edge: avg ${f2(S.avg)}R, so a flat 0.2R slippage cuts it to ${f1(costOf("Slippage +0.2R").s.tot)}R (PF ${pf(costOf("Slippage +0.2R").s.pf)}). Execution quality matters more than any parameter.
- Losing years: ${yearsNeg.length ? yearsNeg.join(", ") : "none"}. Returns are lumpy (see the year table; 2025 alone is a large share of the total), so a flat 12–18 months is normal, not a signal the edge is gone.
- Read the breakdown tables before acting on any bucket: they are many small samples, and none of them were tested as filters here.

**Stop variants:** ${beats.length ? beats.map((v) => v.label).join(", ") + " beat(s) the live range-middle stop on both total R and PF in both periods." : "**None** of the three alternatives beats the live range-middle stop on both total R and PF in both 2019–22 and 2023 →. Keep the live stop."}${oosOnly.length ? ` ${oosOnly.map((v) => v.label).join(" and ")} trade total R for a higher 2023 → PF and a smaller R drawdown, but make less total R in both periods; a risk preference, not a better stop.` : ""}

**Risk per trade:** at 1% the bootstrap 95th-percentile max drawdown is ${pct(boot1.p95DD)} (median ${pct(boot1.medDD)}); at 0.5% it is ${pct(boot05.p95DD)}.
${safe ? `The largest tested risk whose 95th-percentile drawdown stays under 20% in both shuffle and bootstrap is **${safe.p}%** per trade.` : "No tested risk keeps the 95th-percentile drawdown under 20%."}
Monte Carlo treats trades as independent and sequential; real overlap between NY open and NY late on the same day, regime
clustering and costs worse than modelled all make live drawdowns deeper, so sit at or below that figure rather than at it.
`);

mkdirSync("docs", { recursive: true });
writeFileSync(path.join("docs", "robustness-2026-12.md"), md.join("\n"));

console.log(`baseline ${S.n} trades ${f1(S.tot)}R PF ${pf(S.pf)} (self-check ok) · 2019–22 ${f1(si.tot)}R · 2023→ ${f1(so.tot)}R`);
console.log("walk-forward test years: " + wf.map((w) => { const s = stats(w.te); return `${w.test} ${f1(s.tot)}R PF ${pf(s.pf)}`; }).join(" · "));
console.log("costs: " + costRows.map((c) => `${c.label.split(":")[0].split(" (")[0]} ${f1(c.s.tot)}R/PF ${pf(c.s.pf)}`).join(" · "));
console.log("MC: " + mc.map((x) => `${x.p}% ${x.m} medRet ${pct(x.medRet, 0)} p5 ${pct(x.p5Ret, 0)} p95DD ${pct(x.p95DD)} streak ${x.p95Streak} P<0 ${pct(x.pBelow, 2)}`).join(" | "));
console.log("stops: " + sv.map((v) => `${v.k} ${v.p.map((q) => `${f1(q.s.tot)}R/PF ${pf(q.s.pf)}`).join(" → ")}`).join(" · "));
console.log(`beats live in both periods: ${beats.map((v) => v.k).join(", ") || "none"} · max risk with p95 DD < 20%: ${safe?.p ?? "none"}%`);
console.log("wrote docs/robustness-2026-12.md");
