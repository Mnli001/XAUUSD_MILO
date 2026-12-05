# core-sessions-pml-x-partial: PASS

**Hypothesis.** The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by closing a `size` share at +1R and running the rest to the target, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition a8ff471d899d7017, run 2026-12-05T09:19:45.198Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **size=0.33**.

| params | IS n | IS avg R |
|---|---|---|
| size=0.33 | 167 | 0.1797 |
| size=0.5 | 167 | 0.1621 |
| size=0.67 | 167 | 0.1444 |

Neighbours: size=0.5 → 0.1621.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 167 | 0.16 | 53.3% | 1.002 | -0.759 | 1.321 | 0.18 | 1.51 | 30 | 7 | 5 | 2.28 | 0.155 / 25.9 |
| out-of-sample | 177 | 0.27 | 54.2% | 0.988 | -0.793 | 1.247 | 0.173 | 1.48 | 30.7 | 10 | 6 | 2.2 | 0.152 / 26.9 |
| final hold-out | 59 | 0.16 | 57.6% | 1.092 | -0.85 | 1.284 | 0.269 | 1.75 | 15.9 | 7.3 | 5 | 1.87 | 0.259 / 15.3 |

Per year (IS + OOS, R): 2019 -1 · 2020 11.5 · 2021 6.7 · 2022 12.7 · 2023 1 · 2024 15.2 · 2025 14.1. Long 244 trades 0.218R avg · short 100 trades 0.076R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.13
- pass — entry one bar later: OOS avg R: 0.177 (177 trades)
- pass — without the top 5% winners: OOS avg R without the best 9: 0.072
- pass — random-entry baseline: p = 0.003 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 244 trades 0.218R avg, short 100 trades 0.076R avg
- pass — look-ahead probe: IS + OOS avg R 0.176 → 0.123 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 16.6 · 50% 43 · 95% 70.3
- 95th percentile max drawdown: 15.3R (bootstrap, 250 trades) · 12.2R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 4.7%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.32% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 9.6% of OOS trades hold all the net profit

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.152R
- met — OOS PF >= 1.2: PF 1.48
- met — p <= 0.05: p = 0.003
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 4.7%
- met — final hold-out positive: 59 trades, 0.269R avg

## Verdict: PASS
