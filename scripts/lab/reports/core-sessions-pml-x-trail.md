# core-sessions-pml-x-trail: PASS

**Hypothesis.** The core-sessions trades kept by the pooled meta-labeling filter (as core-sessions-pml), managed by trailing the stop by `k` 15-minute ATRs from +1R (target kept or dropped), earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 317ed49c9a50aa83, run 2026-12-05T09:19:48.717Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **k=3, target=keep**.

| params | IS n | IS avg R |
|---|---|---|
| k=1, target=keep | 167 | 0.1046 |
| k=1, target=none | 167 | 0.1113 |
| k=2, target=keep | 168 | 0.1297 |
| k=2, target=none | 168 | 0.1103 |
| k=3, target=keep | 167 | 0.1586 |
| k=3, target=none | 167 | 0.1478 |

Neighbours: k=2, target=keep → 0.1297; k=3, target=none → 0.1478.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 167 | 0.16 | 53.3% | 0.96 | -0.755 | 1.27 | 0.159 | 1.45 | 26.5 | 8.5 | 5 | 1.96 | 0.134 / 22.3 |
| out-of-sample | 177 | 0.27 | 53.7% | 1.029 | -0.776 | 1.325 | 0.193 | 1.54 | 34.1 | 9.1 | 6 | 2.25 | 0.171 / 30.3 |
| final hold-out | 59 | 0.16 | 57.6% | 1.094 | -0.85 | 1.286 | 0.27 | 1.75 | 15.9 | 7.4 | 5 | 1.81 | 0.26 / 15.3 |

Per year (IS + OOS, R): 2019 -0.3 · 2020 10.9 · 2021 3.5 · 2022 11.9 · 2023 5 · 2024 16.5 · 2025 12.8. Long 244 trades 0.217R avg · short 100 trades 0.075R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.15
- pass — entry one bar later: OOS avg R: 0.23 (176 trades)
- pass — without the top 5% winners: OOS avg R without the best 9: 0.063
- pass — random-entry baseline: p = 0.002 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 244 trades 0.217R avg, short 100 trades 0.075R avg
- pass — look-ahead probe: IS + OOS avg R 0.176 → 0.139 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 19.4 · 50% 47.7 · 95% 77.2
- 95th percentile max drawdown: 15.8R (bootstrap, 250 trades) · 12.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 4.3%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.27% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 8.5% of OOS trades hold all the net profit

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.171R
- met — OOS PF >= 1.2: PF 1.54
- met — p <= 0.05: p = 0.002
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 4.3%
- met — final hold-out positive: 59 trades, 0.27R avg

## Verdict: PASS
