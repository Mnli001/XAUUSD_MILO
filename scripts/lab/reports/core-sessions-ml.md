# core-sessions-ml: PASS

**Hypothesis.** The core-sessions trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition eceb2526d7528663, run 2026-12-05T09:14:42.700Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 119 | 0.3957 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 119 | 0.11 | 59.7% | 1.243 | -0.858 | 1.449 | 0.396 | 2.14 | 47.1 | 5.7 | 5 | 3.49 | 0.367 / 43.6 |
| out-of-sample | 105 | 0.16 | 56.2% | 1.231 | -0.851 | 1.447 | 0.319 | 1.86 | 33.5 | 7.7 | 6 | 2.64 | 0.294 / 30.9 |
| final hold-out | 10 | 0.03 | 70% | 1.222 | -0.806 | 1.516 | 0.614 | 3.54 | 6.1 | 1.4 | 2 | 1.81 | 0.599 / 6 |

Per year (IS + OOS, R): 2019 -0.4 · 2020 10.7 · 2021 15.7 · 2022 20 · 2023 9.8 · 2024 17 · 2025 6.5. Long 156 trades 0.376R avg · short 68 trades 0.323R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.269
- pass — entry one bar later: OOS avg R: 0.157 (205 trades)
- pass — without the top 5% winners: OOS avg R without the best 6: 0.183
- pass — random-entry baseline: p = 0.002 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 156 trades 0.376R avg, short 68 trades 0.323R avg
- pass — look-ahead probe: IS + OOS avg R 0.36 → 0.205 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 48 · 50% 80.2 · 95% 112.7
- 95th percentile max drawdown: 12.6R (bootstrap, 250 trades) · 9.4R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 0.5%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.01% at 2% risk

## Red flags
- none

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.294R
- met — OOS PF >= 1.2: PF 1.86
- met — p <= 0.05: p = 0.002
- met — 0-1 minor red flags: 0 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 0.5%
- met — final hold-out positive: 10 trades, 0.614R avg

## Verdict: PASS
