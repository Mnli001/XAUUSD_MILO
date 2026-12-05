# asian-fade-london-ml: KILL

**Hypothesis.** The asian-fade-london trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 8672e8c8c15dd532, run 2026-12-05T09:14:47.144Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 34 | 0.2169 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 34 | 0.03 | 47.1% | 1.592 | -1.006 | 1.583 | 0.217 | 1.41 | 7.4 | 5.1 | 4 | 0.91 | 0.17 / 5.8 |
| out-of-sample | 22 | 0.03 | 45.5% | 1.826 | -1.008 | 1.811 | 0.28 | 1.51 | 6.2 | 6.7 | 6 | 0.9 | 0.235 / 5.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 1.9 · 2020 7.3 · 2021 -1.9 · 2022 0 · 2023 10 · 2024 -3.8 · 2025 -0.1. Long 31 trades 0.238R avg · short 25 trades 0.246R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.191
- pass — entry one bar later: OOS avg R: 0.282 (22 trades)
- pass — without the top 5% winners: OOS avg R without the best 2: 0.113
- **FAIL** — random-entry baseline: p = 0.0959 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2021, 2024, 2025
- pass — long vs short: long 31 trades 0.238R avg, short 25 trades 0.246R avg
- pass — look-ahead probe: IS + OOS avg R 0.242 → 0.248 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 33.1 · 50% 70 · 95% 106.6
- 95th percentile max drawdown: 18.9R (bootstrap, 250 trades) · 6.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 2.6%
- Risk of ruin (equity to 70% within 250 trades): 0.01% at 1% risk · 0.76% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 56 trades in IS + OOS
- **p-value > 0.05** (criterion): p = 0.0959
- **more than one losing year** (minor): losing years (IS + OOS): 2021, 2024, 2025

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.235R
- met — OOS PF >= 1.2: PF 1.51
- **missed** — p <= 0.05: p = 0.0959
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 2.6%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.28R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (56 trades in IS + OOS); random trades at the same hours do about as well (p = 0.0959); it lost money in more than one year (losing years (IS + OOS): 2021, 2024, 2025). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the real trades would have to beat 95% of random ones; no more than one year in 2019 → mid-2025 could be a loser.
