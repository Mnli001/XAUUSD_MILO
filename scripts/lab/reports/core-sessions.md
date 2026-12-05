# core-sessions: WATCH

**Hypothesis.** The first 15-minute close out of the Asian (00–07 UTC), New York opening (12:30–13:30) or second-hour (13:30–14:30) range, in the direction the daily and 4-hour trends agree on, reaches 2–3R before the stop at the range middle.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 2a4124a7b9316dc5, run 2026-12-05T07:24:15.122Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 216 | 0.1528 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 216 | 0.21 | 47.7% | 1.223 | -0.823 | 1.487 | 0.153 | 1.36 | 33 | 8.9 | 7 | 1.87 | 0.128 / 27.7 |
| out-of-sample | 205 | 0.31 | 51.7% | 1.122 | -0.839 | 1.337 | 0.175 | 1.43 | 35.8 | 11.4 | 6 | 2.12 | 0.154 / 31.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -1.4 · 2020 4.6 · 2021 11.2 · 2022 18.8 · 2023 -2.1 · 2024 14.5 · 2025 24. Long 290 trades 0.198R avg · short 131 trades 0.087R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.133
- pass — entry one bar later: OOS avg R: 0.157 (205 trades)
- pass — without the top 5% winners: OOS avg R without the best 11: 0.04
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2023
- pass — long vs short: long 290 trades 0.198R avg, short 131 trades 0.087R avg
- pass — look-ahead probe: IS + OOS avg R 0.163 → 0.121 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 14 · 50% 43.3 · 95% 74.3
- 95th percentile max drawdown: 17.9R (bootstrap, 250 trades) · 14.7R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 6.4%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.91% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 7.3% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2023

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.154R
- met — OOS PF >= 1.2: PF 1.43
- met — p <= 0.05: p = 0.001
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 6.4%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.175R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 7.3% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2023). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
