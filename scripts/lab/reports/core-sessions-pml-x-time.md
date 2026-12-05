# core-sessions-pml-x-time: PASS

**Hypothesis.** The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by closing every trade after `hours` hours, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition d8e8c2dd079bec5f, run 2026-12-05T09:19:51.415Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **hours=8**.

| params | IS n | IS avg R |
|---|---|---|
| hours=2 | 167 | 0.0809 |
| hours=4 | 167 | 0.0977 |
| hours=8 | 167 | 0.1706 |

Neighbours: hours=4 → 0.0977.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 167 | 0.16 | 50.9% | 1.028 | -0.718 | 1.431 | 0.171 | 1.48 | 28.5 | 6.3 | 6 | 2.05 | 0.146 / 24.4 |
| out-of-sample | 177 | 0.27 | 54.2% | 1.033 | -0.809 | 1.278 | 0.19 | 1.51 | 33.7 | 9.6 | 6 | 2.22 | 0.169 / 29.9 |
| final hold-out | 59 | 0.16 | 55.9% | 1.106 | -0.795 | 1.391 | 0.268 | 1.77 | 15.8 | 8.6 | 5 | 1.8 | 0.258 / 15.2 |

Per year (IS + OOS, R): 2019 -0.3 · 2020 10.9 · 2021 7.2 · 2022 10.4 · 2023 5.4 · 2024 18.9 · 2025 9.7. Long 244 trades 0.211R avg · short 100 trades 0.108R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.148
- pass — entry one bar later: OOS avg R: 0.208 (177 trades)
- pass — without the top 5% winners: OOS avg R without the best 9: 0.061
- pass — random-entry baseline: p = 0.002 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 244 trades 0.211R avg, short 100 trades 0.108R avg
- pass — look-ahead probe: IS + OOS avg R 0.181 → 0.131 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 18.4 · 50% 47.3 · 95% 76.8
- 95th percentile max drawdown: 15.9R (bootstrap, 250 trades) · 12.8R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 4.6%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.34% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 8.5% of OOS trades hold all the net profit

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.169R
- met — OOS PF >= 1.2: PF 1.51
- met — p <= 0.05: p = 0.002
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 4.6%
- met — final hold-out positive: 59 trades, 0.268R avg

## Verdict: PASS
