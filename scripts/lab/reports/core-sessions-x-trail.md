# core-sessions-x-trail: PASS

**Hypothesis.** The core-sessions trades, managed by trailing the stop by `k` 15-minute ATRs from +1R (target kept or dropped), earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 745225d0c16d7ac3, run 2026-12-05T09:19:26.953Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (opened once, this run).

## Parameters
Chosen on in-sample average R: **k=3, target=keep**.

| params | IS n | IS avg R |
|---|---|---|
| k=1, target=keep | 216 | 0.0145 |
| k=1, target=none | 216 | 0.0197 |
| k=2, target=keep | 216 | 0.058 |
| k=2, target=none | 216 | 0.0421 |
| k=3, target=keep | 216 | 0.0954 |
| k=3, target=none | 216 | 0.0805 |

Neighbours: k=2, target=keep → 0.058; k=3, target=none → 0.0805.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 216 | 0.21 | 48.6% | 1.046 | -0.804 | 1.301 | 0.095 | 1.23 | 20.6 | 12.6 | 9 | 1.25 | 0.071 / 15.3 |
| out-of-sample | 205 | 0.31 | 54.1% | 0.985 | -0.781 | 1.261 | 0.175 | 1.49 | 35.9 | 10.2 | 6 | 2.27 | 0.155 / 31.7 |
| final hold-out | 120 | 0.33 | 54.2% | 1.048 | -0.829 | 1.264 | 0.188 | 1.49 | 22.5 | 7.4 | 6 | 1.84 | 0.18 / 21.6 |

Per year (IS + OOS, R): 2019 -1.4 · 2020 1.1 · 2021 6.4 · 2022 14.4 · 2023 2.8 · 2024 14.9 · 2025 18.5. Long 290 trades 0.158R avg · short 131 trades 0.082R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.134
- pass — entry one bar later: OOS avg R: 0.195 (205 trades)
- pass — without the top 5% winners: OOS avg R without the best 11: 0.043
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- pass — per-year: losing years (IS + OOS): 2019
- pass — long vs short: long 290 trades 0.158R avg, short 131 trades 0.082R avg
- pass — look-ahead probe: IS + OOS avg R 0.134 → 0.1 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 15.6 · 50% 43.5 · 95% 73
- 95th percentile max drawdown: 16.2R (bootstrap, 250 trades) · 13.4R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 5.3%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.51% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 7.8% of OOS trades hold all the net profit

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.155R
- met — OOS PF >= 1.2: PF 1.49
- met — p <= 0.05: p = 0.001
- met — 0-1 minor red flags: 1 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 5.3%
- met — final hold-out positive: 120 trades, 0.188R avg

## Verdict: PASS
