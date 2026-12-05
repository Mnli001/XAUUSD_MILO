# core-sessions-x-time: PASS

**Hypothesis.** The core-sessions trades, managed by closing every trade after `hours` hours, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition e4f60ba49702b346, run 2026-12-05T09:19:29.593Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **hours=8**.

| params | IS n | IS avg R |
|---|---|---|
| hours=2 | 216 | 0.0058 |
| hours=4 | 216 | 0.0314 |
| hours=8 | 216 | 0.1193 |

Neighbours: hours=4 → 0.0314.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 216 | 0.21 | 47.2% | 1.136 | -0.791 | 1.437 | 0.119 | 1.29 | 25.8 | 11.3 | 7 | 1.51 | 0.095 / 20.4 |
| out-of-sample | 205 | 0.31 | 53.2% | 1.016 | -0.81 | 1.254 | 0.161 | 1.42 | 32.9 | 10.6 | 6 | 2.05 | 0.14 / 28.7 |
| final hold-out | 120 | 0.33 | 54.2% | 1.035 | -0.765 | 1.354 | 0.21 | 1.6 | 25.2 | 9.6 | 6 | 2.11 | 0.202 / 24.3 |

Per year (IS + OOS, R): 2019 -1.4 · 2020 3 · 2021 10.9 · 2022 13.3 · 2023 0.3 · 2024 16.7 · 2025 16.6. Long 290 trades 0.152R avg · short 131 trades 0.112R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.119
- pass — entry one bar later: OOS avg R: 0.169 (205 trades)
- pass — without the top 5% winners: OOS avg R without the best 11: 0.026
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 290 trades 0.152R avg, short 131 trades 0.112R avg
- pass — look-ahead probe: IS + OOS avg R 0.139 → 0.105 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 11.3 · 50% 40.1 · 95% 68.9
- 95th percentile max drawdown: 17.4R (bootstrap, 250 trades) · 14.3R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 7.6%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.70% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 6.8% of OOS trades hold all the net profit

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.14R
- met — OOS PF >= 1.2: PF 1.42
- met — p <= 0.05: p = 0.001
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 7.6%
- met — final hold-out positive: 120 trades, 0.21R avg

## Verdict: PASS
