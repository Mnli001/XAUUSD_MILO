# exp-smc-ob-ml: KILL

**Hypothesis.** The exp-smc-ob trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition f80aa840cf8762b3, run 2026-12-05T09:14:44.601Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 110 | 0.1863 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 110 | 0.11 | 50% | 1.101 | -0.728 | 1.512 | 0.186 | 1.51 | 20.5 | 8.1 | 4 | 1.62 | 0.16 / 17.6 |
| out-of-sample | 87 | 0.13 | 49.4% | 1.045 | -0.699 | 1.495 | 0.163 | 1.46 | 14.2 | 4.8 | 4 | 1.34 | 0.141 / 12.3 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -0.4 · 2020 -6.2 · 2021 15.7 · 2022 10.7 · 2023 5.2 · 2024 9.1 · 2025 0. Long 119 trades 0.235R avg · short 78 trades 0.087R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.119
- pass — entry one bar later: OOS avg R: 0.163 (87 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 5: -0.006
- pass — random-entry baseline: p = 0.036 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020
- pass — long vs short: long 119 trades 0.235R avg, short 78 trades 0.087R avg
- pass — look-ahead probe: IS + OOS avg R 0.176 → 0.178 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 11.7 · 50% 40.5 · 95% 69.8
- 95th percentile max drawdown: 17R (bootstrap, 250 trades) · 10.2R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 7.2%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.73% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 5.7% of OOS trades hold all the net profit
- **dies without the top 5% winners** (minor): OOS avg R without the best 5: -0.006
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.141R
- met — OOS PF >= 1.2: PF 1.46
- met — p <= 0.05: p = 0.036
- **missed** — 0-1 minor red flags: 3 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 7.2%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.163R a trade, not enough to trust. Why: the net profit rests on a handful of trades (the best 5.7% of OOS trades hold all the net profit); without its few best winners it loses (OOS avg R without the best 5: -0.006); it lost money in more than one year (losing years (IS + OOS): 2019, 2020). What would have to be true: the profit would have to be spread over more of the trades; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser.
