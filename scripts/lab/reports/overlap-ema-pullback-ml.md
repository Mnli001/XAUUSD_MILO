# overlap-ema-pullback-ml: KILL

**Hypothesis.** The overlap-ema-pullback trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 86052b97330ef52f, run 2026-12-05T09:14:51.903Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 209 | 0.1158 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 209 | 0.2 | 53.1% | 1.021 | -0.909 | 1.123 | 0.116 | 1.27 | 24.2 | 13.3 | 6 | 1.58 | 0.068 / 14.1 |
| out-of-sample | 136 | 0.21 | 40.4% | 1.051 | -0.918 | 1.145 | -0.122 | 0.78 | -16.5 | 19.2 | 8 | -1.35 | -0.163 / -22.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 2.3 · 2020 7.1 · 2021 -5.3 · 2022 19.2 · 2023 -12.9 · 2024 -1.5 · 2025 -2.4. Long 231 trades -0.04R avg · short 114 trades 0.149R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.205
- **FAIL** — entry one bar later: OOS avg R: -0.117 (144 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 7: -0.207
- **FAIL** — random-entry baseline: p = 0.7283 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2021, 2023, 2024, 2025
- **FAIL** — long vs short: long 231 trades -0.04R avg, short 114 trades 0.149R avg
- pass — look-ahead probe: IS + OOS avg R 0.022 → 0.149 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -57.7 · 50% -30.4 · 95% -2.4
- 95th percentile max drawdown: 61.8R (bootstrap, 250 trades) · 28.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 87.5%
- Risk of ruin (equity to 70% within 250 trades): 48.35% at 1% risk · 89.08% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.163R
- **p-value > 0.05** (criterion): p = 0.7283
- **OOS expectancy < 50% of in-sample** (minor): IS 0.116R, OOS -0.122R
- **single-year dependence** (minor): IS + OOS 7.7R, best year 19.2R
- **one side carrying everything** (minor): long 231 trades -0.04R avg, short 114 trades 0.149R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.205
- **dies with the entry one bar later** (minor): OOS avg R: -0.117 (144 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 7: -0.207
- **more than one losing year** (minor): losing years (IS + OOS): 2021, 2023, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.163R
- **missed** — OOS PF >= 1.2: PF 0.78
- **missed** — p <= 0.05: p = 0.7283
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 87.5%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.122R a trade). Why: a realistic spread eats the whole edge (OOS -0.163R); random trades at the same hours do about as well (p = 0.7283); most of the in-sample edge did not carry into 2023–2025 (IS 0.116R, OOS -0.122R); one good year carries the whole record (IS + OOS 7.7R, best year 19.2R); only one direction makes money (long 231 trades -0.04R avg, short 114 trades 0.149R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.205); fifteen minutes of delay at the entry kill it (OOS avg R: -0.117 (144 trades)); without its few best winners it loses (OOS avg R without the best 7: -0.207); it lost money in more than one year (losing years (IS + OOS): 2021, 2023, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.78); it misses "Monte Carlo P(loss after 100 trades) < 25%" (87.5%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
