# core-sessions-pml-x-target: PASS

**Hypothesis.** The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by setting the target to `rr` R, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition c89a66bdb273e050, run 2026-12-05T09:19:54.330Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **rr=2**.

| params | IS n | IS avg R |
|---|---|---|
| rr=2 | 167 | 0.2033 |
| rr=3 | 167 | 0.1913 |
| rr=4 | 167 | 0.1758 |

Neighbours: rr=3 → 0.1913.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 167 | 0.16 | 52.7% | 1.084 | -0.777 | 1.394 | 0.203 | 1.55 | 34 | 6.9 | 5 | 2.4 | 0.178 / 29.8 |
| out-of-sample | 177 | 0.27 | 52.5% | 1.1 | -0.812 | 1.354 | 0.192 | 1.5 | 34.1 | 11.2 | 6 | 2.24 | 0.171 / 30.3 |
| final hold-out | 59 | 0.16 | 54.2% | 1.263 | -0.797 | 1.584 | 0.32 | 1.88 | 18.9 | 7.5 | 5 | 2.08 | 0.31 / 18.3 |

Per year (IS + OOS, R): 2019 -1.3 · 2020 13.2 · 2021 7.1 · 2022 14.8 · 2023 1.2 · 2024 16.1 · 2025 17.7. Long 244 trades 0.25R avg · short 100 trades 0.07R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.149
- pass — entry one bar later: OOS avg R: 0.185 (177 trades)
- pass — without the top 5% winners: OOS avg R without the best 9: 0.097
- pass — random-entry baseline: p = 0.002 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 244 trades 0.25R avg, short 100 trades 0.07R avg
- pass — look-ahead probe: IS + OOS avg R 0.198 → 0.145 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 19 · 50% 47.9 · 95% 77.5
- 95th percentile max drawdown: 16.3R (bootstrap, 250 trades) · 13R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 4.4%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.36% at 2% risk

## Red flags
- none

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.171R
- met — OOS PF >= 1.2: PF 1.5
- met — p <= 0.05: p = 0.002
- met — 0-1 minor red flags: 0 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 4.4%
- met — final hold-out positive: 59 trades, 0.32R avg

## Verdict: PASS
