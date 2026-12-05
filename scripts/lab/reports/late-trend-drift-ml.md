# late-trend-drift-ml: KILL

**Hypothesis.** The late-trend-drift trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 6fdb3319a68d12b2, run 2026-12-05T09:14:52.755Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 21 | 0.1543 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 21 | 0.02 | 61.9% | 0.596 | -0.564 | 1.057 | 0.154 | 1.72 | 3.2 | 2 | 2 | 1.02 | 0.118 / 2.5 |
| out-of-sample | 18 | 0.03 | 61.1% | 0.579 | -0.502 | 1.155 | 0.159 | 1.81 | 2.9 | 2.4 | 2 | 1.01 | 0.133 / 2.4 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 0.8 · 2020 3.9 · 2021 -1.9 · 2022 0.2 · 2023 3 · 2024 -0.3 · 2025 0.2. Long 36 trades 0.224R avg · short 3 trades -0.653R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.107
- pass — entry one bar later: OOS avg R: 0.112 (44 trades)
- pass — without the top 5% winners: OOS avg R without the best 1: 0.112
- **FAIL** — random-entry baseline: p = 0.0669 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2021, 2024
- pass — long vs short: long 36 trades 0.224R avg, short 3 trades -0.653R avg
- pass — look-ahead probe: IS + OOS avg R 0.156 → 0.301 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 22.6 · 50% 39.9 · 95% 56.7
- 95th percentile max drawdown: 7.9R (bootstrap, 250 trades) · 2.7R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 0.7%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.00% at 2% risk

## Red flags
- **fewer than 150 trades** (fatal): 39 trades in IS + OOS
- **p-value > 0.05** (criterion): p = 0.0669
- **more than one losing year** (minor): losing years (IS + OOS): 2021, 2024

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.133R
- met — OOS PF >= 1.2: PF 1.81
- **missed** — p <= 0.05: p = 0.0669
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 0.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.159R a trade, not enough to trust. Why: there are too few trades to tell an edge from luck (39 trades in IS + OOS); random trades at the same hours do about as well (p = 0.0669); it lost money in more than one year (losing years (IS + OOS): 2021, 2024). What would have to be true: the setup would have to fire at least 150 times in 2019 → mid-2025; the real trades would have to beat 95% of random ones; no more than one year in 2019 → mid-2025 could be a loser.
