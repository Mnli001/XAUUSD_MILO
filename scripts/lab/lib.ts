/**
 * Quant lab, the pure part: trade metrics, Monte Carlo, the critic's verdict, red flags, autopsy and the ledger rule.
 * No candles and no files here, so tests/lab.test.ts can feed it synthetic trade lists. The rules it enforces are
 * docs/RESEARCH_RULES.md; scripts/lab/run.ts builds the inputs from the broker's candles.
 */

export type Side = 1 | -1;
/** One closed trade: entry time (ms), R after costs, side, the risk in $ (entry to stop) and the R before costs. */
export type Trade = { at: number; r: number; side: Side; risk: number; gross: number };

/** Costs in $ per trade: the spread once, slippage on the way in and on the way out. */
export const SPREAD = 0.3, SPREAD_HI = 0.5, SLIP = 0.05;
export const costOf = (spread: number) => spread + 2 * SLIP;
export const BASE_COST = costOf(SPREAD);
/** The same trade at another cost per trade ($). */
export const reprice = (t: Trade, cost: number): Trade => ({ ...t, r: t.gross - cost / t.risk });

/** In-sample, out-of-sample, final hold-out (docs/RESEARCH_RULES.md). */
export const IS_FROM = Date.UTC(2019, 0, 1), OOS_FROM = Date.UTC(2023, 0, 1), FINAL_FROM = Date.UTC(2025, 6, 1);
export const MIN_TRADES = 150;
const WK = 7 * 864e5;
export const weekdays = (from: number, to: number) => ((to - from) / WK) * 5;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = (x: number, d = 3) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : x);

export function maxDrawdown(rs: readonly number[]): number {
  let s = 0, pk = 0, dd = 0;
  for (const r of rs) { s += r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s); }
  return dd;
}
export function longestLosingStreak(rs: readonly number[]): number {
  let run = 0, best = 0;
  for (const r of rs) { run = r <= 0 ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

export type Metrics = {
  n: number; perDay: number; winPct: number; avgWin: number; avgLoss: number; payoff: number | null; exp: number;
  pf: number | null; totalR: number; maxDd: number; streak: number; t: number; exp50: number; total50: number;
};
/** Everything the report shows for one segment; trades in time order. `days` = weekdays in the segment. */
export function metrics(ts: readonly Trade[], days: number): Metrics {
  const rs = ts.map((t) => t.r), wins = rs.filter((r) => r > 0), losses = rs.filter((r) => r <= 0);
  const n = rs.length, m = mean(rs), g = wins.reduce((a, b) => a + b, 0), l = -losses.reduce((a, b) => a + b, 0);
  const sd = n > 1 ? Math.sqrt(rs.reduce((a, r) => a + (r - m) ** 2, 0) / (n - 1)) : 0;
  const hi = ts.map((t) => reprice(t, costOf(SPREAD_HI)).r);
  const avgWin = mean(wins), avgLoss = mean(losses);
  return {
    n, perDay: round(n / Math.max(1e-9, days), 2), winPct: round((100 * wins.length) / Math.max(1, n), 1),
    avgWin: round(avgWin), avgLoss: round(avgLoss), payoff: losses.length && avgLoss < 0 ? round(avgWin / -avgLoss) : null,
    exp: round(m), pf: l > 0 ? round(g / l, 2) : null, totalR: round(g - l, 1), maxDd: round(maxDrawdown(rs), 1),
    streak: longestLosingStreak(rs), t: sd > 0 ? round(m / (sd / Math.sqrt(n)), 2) : 0, exp50: round(mean(hi)), total50: round(hi.reduce((a, b) => a + b, 0), 1),
  };
}

/** A small seeded generator (mulberry32): the same seed gives the same Monte Carlo. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pct = (sorted: number[], p: number) => (sorted.length ? sorted[Math.floor(p * (sorted.length - 1))] : 0);

export type MonteCarlo = { runs: number; p5: number; p50: number; p95: number; ddP95: number; ddP95Shuffled: number; pLoss100: number; ruin1: number; ruin2: number };
/**
 * 10,000 runs on a trade sequence. Bootstrap (with replacement) of 250 trades: total R percentiles, the 95th
 * percentile max drawdown, P(total < 0 after the first 100), and the risk of ruin (equity at 70% of the start at any
 * point) risking 1% and 2% a trade. Shuffled order (the real trades, no replacement): the 95th percentile drawdown.
 */
export function monteCarlo(rs: readonly number[], { runs = 10_000, horizon = 250, seed = 1 } = {}): MonteCarlo {
  if (!rs.length) return { runs, p5: 0, p50: 0, p95: 0, ddP95: 0, ddP95Shuffled: 0, pLoss100: 1, ruin1: 1, ruin2: 1 };
  const rand = rng(seed), totals: number[] = [], dds: number[] = [], shuffled: number[] = [];
  let loss100 = 0, ruin1 = 0, ruin2 = 0;
  const seq = [...rs];
  for (let k = 0; k < runs; k++) {
    let s = 0, pk = 0, dd = 0, e1 = 1, e2 = 1, r1 = false, r2 = false;
    for (let j = 0; j < horizon; j++) {
      const r = rs[Math.floor(rand() * rs.length)];
      s += r; pk = Math.max(pk, s); dd = Math.max(dd, pk - s);
      e1 *= 1 + 0.01 * r; e2 *= 1 + 0.02 * r;
      if (e1 <= 0.7) r1 = true;
      if (e2 <= 0.7) r2 = true;
      if (j === 99 && s < 0) loss100++;
    }
    totals.push(s); dds.push(dd);
    if (r1) ruin1++;
    if (r2) ruin2++;
    for (let j = seq.length - 1; j > 0; j--) { const x = Math.floor(rand() * (j + 1)); [seq[j], seq[x]] = [seq[x], seq[j]]; }
    shuffled.push(maxDrawdown(seq));
  }
  totals.sort((a, b) => a - b); dds.sort((a, b) => a - b); shuffled.sort((a, b) => a - b);
  return { runs, p5: round(pct(totals, 0.05), 1), p50: round(pct(totals, 0.5), 1), p95: round(pct(totals, 0.95), 1), ddP95: round(pct(dds, 0.95), 1), ddP95Shuffled: round(pct(shuffled, 0.95), 1), pLoss100: round(loss100 / runs), ruin1: round(ruin1 / runs, 4), ruin2: round(ruin2 / runs, 4) };
}

/** One-sided permutation p-value: the share of random replications whose mean R is at least the real one. */
export const pValue = (real: number, nullMeans: readonly number[]) => (1 + nullMeans.filter((m) => m >= real).length) / (1 + nullMeans.length);

export type Check = { name: string; pass: boolean; detail: string };
/** fatal: KILL whatever else; criterion: already one of the pass criteria; minor: counts against the pass bar. */
export type Flag = { name: string; level: "fatal" | "criterion" | "minor"; detail: string };
export type Verdict = "PASS" | "WATCH" | "KILL";

export type LabInput = {
  is: Trade[]; oos: Trade[]; isDays: number; oosDays: number;
  /** OOS trades with the entry one bar later. */
  delayed: Trade[];
  /** Average R over IS + OOS with the higher-timeframe inputs one more closed bar old; null when it reads none. */
  probe: number | null;
  /** Mean R of each random replication of the OOS trades (same count, same hours, random day and side). */
  nullMeans: number[];
  fragile: boolean;
  /** Opens the final hold-out: called at most once, and only when everything else passed. */
  final: () => { trades: Trade[]; days: number };
  seed?: number;
};
export type LabResult = {
  verdict: Verdict; is: Metrics; oos: Metrics; final: Metrics | null; p: number; mc: MonteCarlo;
  checks: Check[]; flags: Flag[]; criteria: Check[]; years: Record<string, number>; sides: { long: Metrics; short: Metrics }; autopsy: string;
};

const yearOf = (ms: number) => new Date(ms).getUTCFullYear();
/** The fewest best trades whose R adds up to the net profit, as a share of all trades (1 when it never does). */
export function profitShare(rs: readonly number[]): number {
  const total = rs.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return 1;
  const sorted = [...rs].sort((a, b) => b - a);
  let s = 0;
  for (let k = 0; k < sorted.length; k++) { s += sorted[k]; if (s >= total) return (k + 1) / rs.length; }
  return 1;
}

/** The critic, the Monte Carlo, the red flags and the verdict for one hypothesis at its chosen parameters. */
export function judge(x: LabInput): LabResult {
  const both = [...x.is, ...x.oos];
  const is = metrics(x.is, x.isDays), oos = metrics(x.oos, x.oosDays), all = metrics(both, x.isDays + x.oosDays);
  const oosR = x.oos.map((t) => t.r);
  const p = pValue(oos.exp, x.nullMeans);
  const mc = monteCarlo(oosR, { seed: x.seed ?? 1 });
  const years: Record<string, number> = {};
  for (const t of both) years[yearOf(t.at)] = round((years[yearOf(t.at)] ?? 0) + t.r, 1);
  const longs = both.filter((t) => t.side > 0), shorts = both.filter((t) => t.side < 0);
  const sides = { long: metrics(longs, x.isDays + x.oosDays), short: metrics(shorts, x.isDays + x.oosDays) };

  const x2 = mean(x.oos.map((t) => reprice(t, 2 * BASE_COST).r));
  const cut = Math.ceil(0.05 * x.oos.length), trimmed = [...oosR].sort((a, b) => b - a).slice(cut);
  const delayed = mean(x.delayed.map((t) => t.r));
  const losingYears = Object.entries(years).filter(([, r]) => r < 0).map(([y]) => y);
  const sideBad = [["long", sides.long], ["short", sides.short]].filter(([, m]) => (m as Metrics).n >= 20 && (m as Metrics).exp <= 0).map(([s]) => s);
  // Below 0.05R there is no edge to collapse: a near-zero average moving about is noise, not a sign of look-ahead.
  const probeBad = x.probe !== null && all.exp >= 0.05 && x.probe <= 0.25 * all.exp;
  const checks: Check[] = [
    { name: "costs x2", pass: x2 > 0, detail: `OOS avg R at $${(2 * BASE_COST).toFixed(2)} a trade: ${round(x2)}` },
    { name: "entry one bar later", pass: delayed > 0, detail: `OOS avg R: ${round(delayed)} (${x.delayed.length} trades)` },
    { name: "without the top 5% winners", pass: mean(trimmed) > 0, detail: `OOS avg R without the best ${cut}: ${round(mean(trimmed))}` },
    { name: "random-entry baseline", pass: p <= 0.05, detail: `p = ${round(p, 4)} over ${x.nullMeans.length} replications (same count, same hours, random day and side)` },
    { name: "per-year", pass: losingYears.length <= 1, detail: `losing years (IS + OOS): ${losingYears.join(", ") || "none"}` },
    { name: "long vs short", pass: sideBad.length === 0, detail: `long ${sides.long.n} trades ${sides.long.exp}R avg, short ${sides.short.n} trades ${sides.short.exp}R avg` },
    { name: "look-ahead probe", pass: !probeBad, detail: x.probe === null ? "reads no higher-timeframe input" : `IS + OOS avg R ${all.exp} → ${round(x.probe)} with the inputs one more bar old` },
  ];
  const failed = (name: string) => !checks.find((c) => c.name === name)!.pass;
  const best = Math.max(...Object.values(years), 0);
  const flags: Flag[] = [];
  const flag = (on: boolean, name: string, level: Flag["level"], detail: string) => { if (on) flags.push({ name, level, detail }); };
  flag(all.winPct > 70 && all.payoff !== null && all.payoff < 0.5, "fake 90% (tiny wins, huge losses)", "fatal", `win ${all.winPct}%, payoff ${all.payoff}`);
  flag(all.n < MIN_TRADES, `fewer than ${MIN_TRADES} trades`, "fatal", `${all.n} trades in IS + OOS`);
  flag(both.some((t) => t.gross < -1.5), "martingale / grid / no-stop (a loss beyond 1.5R)", "fatal", `worst trade ${round(Math.min(...both.map((t) => t.gross)), 2)}R before costs`);
  flag(probeBad, "look-ahead suspicion", "fatal", checks[6].detail);
  flag(oos.exp50 <= 0, "expectancy <= 0 at $0.50 spread", "criterion", `OOS ${oos.exp50}R`);
  flag(p > 0.05, "p-value > 0.05", "criterion", `p = ${round(p, 4)}`);
  flag(is.exp <= 0 || oos.exp < 0.5 * is.exp, "OOS expectancy < 50% of in-sample", "minor", `IS ${is.exp}R, OOS ${oos.exp}R`);
  flag(profitShare(oosR) < 0.1, "profit from fewer than 10% of trades", "minor", `the best ${round(100 * profitShare(oosR), 1)}% of OOS trades hold all the net profit`);
  flag(x.fragile, "FRAGILE params", "minor", "a neighbour of the chosen parameters loses in-sample");
  flag(all.totalR > 0 && all.totalR - best <= 0, "single-year dependence", "minor", `IS + OOS ${all.totalR}R, best year ${best}R`);
  flag(failed("long vs short"), "one side carrying everything", "minor", checks[5].detail);
  flag(failed("costs x2"), "dies at double costs", "minor", checks[0].detail);
  flag(failed("entry one bar later"), "dies with the entry one bar later", "minor", checks[1].detail);
  flag(failed("without the top 5% winners"), "dies without the top 5% winners", "minor", checks[2].detail);
  flag(failed("per-year"), "more than one losing year", "minor", checks[4].detail);

  const minor = flags.filter((f) => f.level === "minor").length;
  const criteria: Check[] = [
    { name: "OOS expectancy > 0.05R at $0.50 spread", pass: oos.exp50 > 0.05, detail: `${oos.exp50}R` },
    { name: "OOS PF >= 1.2", pass: oos.pf !== null && oos.pf >= 1.2, detail: `PF ${oos.pf}` },
    { name: "p <= 0.05", pass: p <= 0.05, detail: `p = ${round(p, 4)}` },
    { name: "0-1 minor red flags", pass: minor <= 1, detail: `${minor} minor` },
    { name: "Monte Carlo P(loss after 100 trades) < 25%", pass: mc.pLoss100 < 0.25, detail: `${round(100 * mc.pLoss100, 1)}%` },
  ];
  // Each minor flag past the first is a miss of its own: a WATCH may not hide a pile of small problems.
  const misses = criteria.filter((c) => !c.pass).length + Math.max(0, minor - 2);
  const fatal = flags.some((f) => f.level === "fatal");
  let verdict: Verdict = "KILL", final: Metrics | null = null;
  if (!fatal && misses === 0) {
    const f = x.final();
    final = metrics(f.trades, f.days);
    criteria.push({ name: "final hold-out positive", pass: final.exp > 0, detail: `${final.n} trades, ${final.exp}R avg` });
    verdict = final.exp > 0 ? "PASS" : "WATCH";
  } else if (!fatal && misses === 1 && oos.exp > 0) verdict = "WATCH";
  const res: LabResult = { verdict, is, oos, final, p: round(p, 4), mc, checks, flags, criteria, years, sides, autopsy: "" };
  res.autopsy = verdict === "PASS" ? "" : autopsy(res);
  return res;
}

const WHY: Record<string, [string, string]> = {
  "fake 90% (tiny wins, huge losses)": ["it wins often but each loss wipes out many wins", "losses would have to be cut to the size of the wins"],
  [`fewer than ${MIN_TRADES} trades`]: ["there are too few trades to tell an edge from luck", `the setup would have to fire at least ${MIN_TRADES} times in 2019 → mid-2025`],
  "martingale / grid / no-stop (a loss beyond 1.5R)": ["some losses run far past the planned stop", "every trade would need a hard stop that holds"],
  "look-ahead suspicion": ["its results collapse when the higher-timeframe inputs are one bar older, a sign it reads the future", "the edge would have to survive one more bar of delay on the trend inputs"],
  "expectancy <= 0 at $0.50 spread": ["a realistic spread eats the whole edge", "the average trade would have to make more than the extra cost"],
  "p-value > 0.05": ["random trades at the same hours do about as well", "the real trades would have to beat 95% of random ones"],
  "OOS expectancy < 50% of in-sample": ["most of the in-sample edge did not carry into 2023–2025", "the out-of-sample average would have to hold at least half the in-sample one"],
  "profit from fewer than 10% of trades": ["the net profit rests on a handful of trades", "the profit would have to be spread over more of the trades"],
  "FRAGILE params": ["the chosen settings sit on a peak: their neighbours lose", "nearby settings would have to make money too"],
  "single-year dependence": ["one good year carries the whole record", "the other years together would have to be positive"],
  "one side carrying everything": ["only one direction makes money", "longs and shorts would both have to pay"],
  "dies at double costs": ["doubling the costs makes it lose", "the edge per trade would have to be wider than the costs twice over"],
  "dies with the entry one bar later": ["fifteen minutes of delay at the entry kill it", "the edge would have to survive a slightly late fill"],
  "dies without the top 5% winners": ["without its few best winners it loses", "the typical trade would have to be profitable, not just the outliers"],
  "more than one losing year": ["it lost money in more than one year", "no more than one year in 2019 → mid-2025 could be a loser"],
};
/** "Why it died / what would have to be true", in plain words, from the flags and the missed criteria. */
export function autopsy(r: Pick<LabResult, "verdict" | "flags" | "criteria" | "oos">): string {
  const why: string[] = [], need: string[] = [];
  for (const f of r.flags) { const w = WHY[f.name]; if (w) { why.push(`${w[0]} (${f.detail})`); need.push(w[1]); } }
  // A missed criterion already told by a flag is not repeated; the minor-flag count is the flags above.
  const told: Record<string, string> = { "OOS expectancy > 0.05R at $0.50 spread": "expectancy <= 0 at $0.50 spread", "p <= 0.05": "p-value > 0.05", "0-1 minor red flags": "" };
  for (const c of r.criteria) {
    if (c.pass || (c.name in told && (told[c.name] === "" || r.flags.some((f) => f.name === told[c.name])))) continue;
    why.push(`it misses "${c.name}" (${c.detail})`); need.push(`it would have to meet "${c.name}"`);
  }
  const head = r.verdict === "WATCH"
    ? `WATCH: positive out of sample (${r.oos.exp}R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method.`
    : `KILL: ${r.oos.exp > 0 ? `out of sample it made ${r.oos.exp}R a trade, not enough to trust` : `out of sample it lost (${r.oos.exp}R a trade)`}.`;
  return `${head} Why: ${why.join("; ") || "no single check, the record is simply weak"}. What would have to be true: ${[...new Set(need)].join("; ") || "a clearly positive out-of-sample record"}.`;
}

// ---- Ledger ----

export type LedgerEntry = {
  id: string; hypothesis: string; params: Record<string, unknown>; grid: Record<string, readonly unknown[]>;
  defHash: string; dataHash: string; range: { from: string; to: string }; verdict: Verdict; finalOpened: boolean; finalSeenBefore: boolean;
  metrics: { is: Metrics; oos: Metrics; final: Metrics | null; p: number; mc: MonteCarlo }; flags: string[]; at: string;
};
/** Why a run may not go ahead: the same definition already ran (re-running it unchanged is silent re-tuning). */
export function ledgerRefusal(ledger: readonly LedgerEntry[], id: string, defHash: string, force: boolean): string | null {
  if (force) return null;
  const prior = ledger.find((e) => e.id === id && e.defHash === defHash);
  return prior ? `${id}: definition unchanged since ${prior.at} (verdict ${prior.verdict}); not re-run. Change the hypothesis or pass --force.` : null;
}
