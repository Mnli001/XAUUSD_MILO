import { BASE_COST, FINAL_FROM, IS_FROM, judge, type LabInput, type LedgerEntry, ledgerRefusal, longestLosingStreak, maxDrawdown, metrics, monteCarlo, OOS_FROM, rng, type Trade, weekdays } from "../scripts/lab/lib";

const RISK = 10; // $ a trade: costs are 4 cents of R
const trade = (r: number, at: number, side: 1 | -1 = 1): Trade => ({ at, r, side, risk: RISK, gross: r + BASE_COST / RISK });
/** `n` trades spread evenly over [from, to), repeating `pattern`, whole cycles alternating long and short. */
const spread = (pattern: number[], n: number, from: number, to: number) =>
  Array.from({ length: n }, (_, k) => trade(pattern[k % pattern.length], from + ((to - from) * k) / n, Math.floor(k / pattern.length) % 2 ? -1 : 1));

describe("lab metrics", () => {
  test("payoff, expectancy, profit factor, max drawdown, losing streak, t-stat", () => {
    const m = metrics([2, -1, -1, 2, -1, -1, -1, 3].map((r, k) => trade(r, k)), 4);
    expect(m).toMatchObject({ n: 8, perDay: 2, winPct: 37.5, avgWin: 2.333, avgLoss: -1, payoff: 2.333, exp: 0.25, pf: 1.4, totalR: 2, maxDd: 3, streak: 3 });
    expect(metrics([1, -1, 1, 1].map((r, k) => trade(r, k)), 1).t).toBe(1); // mean 0.5, sd 1, n 4
    expect(maxDrawdown([])).toBe(0);
    expect(maxDrawdown([-1, -2, 5, -4])).toBe(4);
    expect(longestLosingStreak([1, 0, -1, 2, -1])).toBe(2); // a flat trade is not a win
  });
  test("profit at a $0.50 spread charges the extra $0.20 a trade", () => {
    expect(metrics([trade(1, 0)], 1).exp50).toBe(0.98);
  });
});

describe("lab Monte Carlo", () => {
  test("seeded: the same seed repeats exactly, another seed does not", () => {
    const rs = [2, -1, -1, 0.5, -1, 3];
    expect(monteCarlo(rs, { seed: 5 })).toEqual(monteCarlo(rs, { seed: 5 }));
    expect(monteCarlo(rs, { seed: 5 })).not.toEqual(monteCarlo(rs, { seed: 6 }));
  });
  test("a sure winner never loses or draws down; a sure loser is ruined at 1% risk", () => {
    expect(monteCarlo([1])).toMatchObject({ p5: 250, p50: 250, p95: 250, ddP95: 0, pLoss100: 0, ruin1: 0, ruin2: 0 });
    expect(monteCarlo([-1])).toMatchObject({ p50: -250, pLoss100: 1, ruin1: 1, ruin2: 1 }); // 0.99^36 < 0.7
  });
  test("a fair ±1R coin: P(behind after 100) = (1 − P(50 heads)) / 2 ≈ 46%, totals centred on 0 with sd √250", () => {
    const mc = monteCarlo([1, -1], { seed: 3 });
    expect(mc.pLoss100).toBeGreaterThan(0.44);
    expect(mc.pLoss100).toBeLessThan(0.48);
    expect(Math.abs(mc.p50)).toBeLessThanOrEqual(2);
    expect(mc.p95).toBeGreaterThan(22); // 1.645 × 15.8 ≈ 26
    expect(mc.p95).toBeLessThan(30);
    expect(mc.p5).toBeLessThan(-22);
  });
});

describe("lab verdict and red flags", () => {
  const isDays = weekdays(IS_FROM, OOS_FROM), oosDays = weekdays(OOS_FROM, FINAL_FROM);
  const quiet = (() => { const r = rng(1); return Array.from({ length: 1000 }, () => (r() - 0.5) * 0.1); })(); // random entries average ~0R
  const input = (pattern: number[], over: Partial<LabInput> = {}): LabInput & { opened: () => number } => {
    let opened = 0;
    const is = spread(pattern, 300, IS_FROM, OOS_FROM), oos = spread(pattern, 250, OOS_FROM, FINAL_FROM);
    return {
      is, oos, isDays, oosDays, delayed: oos, probe: metrics([...is, ...oos], 1).exp, nullMeans: quiet, fragile: false,
      final: () => { opened++; return { trades: spread(pattern, 120, FINAL_FROM, FINAL_FROM + 365 * 864e5), days: 260 }; },
      opened: () => opened, ...over,
    };
  };

  test("a clean positive list (2R wins, 1R losses, half the trades win) passes, opening the final hold-out once", () => {
    const x = input([2, -1, -1, 2, -1, 2]);
    const r = judge(x);
    expect(r.flags).toEqual([]);
    expect(r.checks.every((c) => c.pass)).toBe(true);
    expect(r.verdict).toBe("PASS");
    expect(x.opened()).toBe(1);
    expect(r.final?.exp).toBeGreaterThan(0);
    expect(r.autopsy).toBe("");
  });
  test('the "fake 90%" list (92% wins of 0.2R, 1R losses) is positive yet flagged and KILLed, the hold-out left sealed', () => {
    const x = input([...new Array(23).fill(0.2), -1, -1]);
    const r = judge(x);
    expect(r.oos.exp).toBeGreaterThan(0);
    expect(r.flags.map((f) => f.name)).toContain("fake 90% (tiny wins, huge losses)");
    expect(r.verdict).toBe("KILL");
    expect(x.opened()).toBe(0);
    expect(r.autopsy).toMatch(/^KILL: .*each loss wipes out many wins/);
  });
  test("a loss far past the stop is flagged as no-stop behaviour; too few trades and a collapsing look-ahead probe are fatal", () => {
    const x = input([2, -1, -1, 2, -1, 2]);
    x.oos[3] = { ...x.oos[3], r: -3, gross: -3 + BASE_COST / RISK };
    expect(judge(x).flags.map((f) => f.name)).toContain("martingale / grid / no-stop (a loss beyond 1.5R)");
    const few = input([2, -1, -1, 2, -1, 2]);
    const r = judge({ ...few, is: few.is.slice(0, 50), oos: few.oos.slice(0, 50) });
    expect(r.flags.find((f) => f.name === "fewer than 150 trades")?.level).toBe("fatal");
    expect(r.verdict).toBe("KILL");
    expect(judge(input([2, -1, -1, 2, -1, 2], { probe: 0.01 })).flags.map((f) => f.name)).toContain("look-ahead suspicion");
  });
  test("random entries doing as well make it a coin flip: p > 0.05 leaves at most WATCH", () => {
    const r = judge(input([2, -1, -1, 2, -1, 2], { nullMeans: new Array(1000).fill(1) }));
    expect(r.p).toBe(1);
    expect(r.checks.find((c) => c.name === "random-entry baseline")?.pass).toBe(false);
    expect(r.verdict).toBe("WATCH");
    expect(r.autopsy).toMatch(/random trades at the same hours/);
  });
});

describe("lab ledger", () => {
  const e = { id: "london-orb", defHash: "abc", at: "2026-12-05T00:00:00Z", verdict: "KILL" } as LedgerEntry;
  test("an unchanged definition is refused unless forced; a changed one or a new id may run", () => {
    expect(ledgerRefusal([e], "london-orb", "abc", false)).toMatch(/definition unchanged since 2026-12-05/);
    expect(ledgerRefusal([e], "london-orb", "abc", true)).toBeNull();
    expect(ledgerRefusal([e], "london-orb", "abd", false)).toBeNull();
    expect(ledgerRefusal([e], "nr7-breakout", "abc", false)).toBeNull();
  });
});
