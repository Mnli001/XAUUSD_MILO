# core-no-h4: WATCH

**Hypothesis.** Without the 4-hour filter (daily trend only): the first 15-minute close out of the Asian (00–07 UTC), New York opening (12:30–13:30) or second-hour (13:30–14:30) range, in the direction the daily and 4-hour trends agree on, reaches 2–3R before the stop at the range middle.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition f278f3868f059b9c, run 2026-12-05T12:08:44.380Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 258 | 0.0755 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 258 | 0.25 | 46.5% | 1.148 | -0.857 | 1.339 | 0.075 | 1.16 | 19.5 | 15.1 | 9 | 1.03 | 0.051 / 13.1 |
| out-of-sample | 243 | 0.37 | 49% | 1.175 | -0.823 | 1.428 | 0.156 | 1.37 | 37.8 | 11.5 | 9 | 2.05 | 0.134 / 32.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -3.2 · 2020 -5.6 · 2021 12 · 2022 16.3 · 2023 1.3 · 2024 17.5 · 2025 19.9. Long 355 trades 0.128R avg · short 146 trades 0.08R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.113
- pass — entry one bar later: OOS avg R: 0.152 (243 trades)
- pass — without the top 5% winners: OOS avg R without the best 13: 0.02
- pass — random-entry baseline: p = 0.003 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020
- pass — long vs short: long 355 trades 0.128R avg, short 146 trades 0.08R avg
- pass — look-ahead probe: IS + OOS avg R 0.114 → 0.044 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 7.5 · 50% 38.6 · 95% 69.7
- 95th percentile max drawdown: 19.7R (bootstrap, 250 trades) · 16.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 9.6%
- Risk of ruin (equity to 70% within 250 trades): 0.01% at 1% risk · 1.50% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 6.6% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.134R
- met — OOS PF >= 1.2: PF 1.37
- met — p <= 0.05: p = 0.003
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 9.6%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.156R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 6.6% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2020). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
