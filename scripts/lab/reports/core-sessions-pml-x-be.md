# core-sessions-pml-x-be: PASS

**Hypothesis.** The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by moving the stop to the entry once a trade has reached +`at` R, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition a46c2f2976bfb247, run 2026-12-05T09:19:42.666Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **at=1.5**.

| params | IS n | IS avg R |
|---|---|---|
| at=0.75 | 167 | 0.2097 |
| at=1 | 167 | 0.1925 |
| at=1.5 | 167 | 0.2159 |

Neighbours: at=1 → 0.1925.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 167 | 0.16 | 52.1% | 1.114 | -0.761 | 1.464 | 0.216 | 1.59 | 36.1 | 7.1 | 5 | 2.49 | 0.191 / 31.9 |
| out-of-sample | 177 | 0.27 | 50.8% | 1.154 | -0.763 | 1.511 | 0.211 | 1.56 | 37.4 | 10.7 | 8 | 2.39 | 0.19 / 33.6 |
| final hold-out | 59 | 0.16 | 54.2% | 1.301 | -0.797 | 1.632 | 0.341 | 1.93 | 20.1 | 7.5 | 5 | 2.13 | 0.33 / 19.5 |

Per year (IS + OOS, R): 2019 -0.3 · 2020 12.5 · 2021 7.5 · 2022 16.4 · 2023 3.8 · 2024 21.1 · 2025 13.1. Long 244 trades 0.268R avg · short 100 trades 0.081R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.168
- pass — entry one bar later: OOS avg R: 0.205 (177 trades)
- pass — without the top 5% winners: OOS avg R without the best 9: 0.082
- pass — random-entry baseline: p = 0.002 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 244 trades 0.268R avg, short 100 trades 0.081R avg
- pass — look-ahead probe: IS + OOS avg R 0.214 → 0.149 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 22.8 · 50% 52.5 · 95% 83.1
- 95th percentile max drawdown: 15.7R (bootstrap, 250 trades) · 12.7R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 3.5%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.26% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 9.6% of OOS trades hold all the net profit

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.19R
- met — OOS PF >= 1.2: PF 1.56
- met — p <= 0.05: p = 0.002
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 3.5%
- met — final hold-out positive: 59 trades, 0.341R avg

## Verdict: PASS
