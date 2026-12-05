# exp-ny-orb: KILL

**Hypothesis.** The first 15-minute close beyond the 13:30–14:00 UTC New York opening range, 14:00–17:00 UTC in the 4-hour trend's direction, reaches 1.5R before the far edge of the range.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 112bb89235bb0c2e, run 2026-12-05T07:24:16.198Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 405 | 0.0003 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 405 | 0.39 | 47.7% | 0.725 | -0.66 | 1.099 | 0 | 1 | 0.1 | 30.9 | 8 | 0.01 | -0.029 / -11.8 |
| out-of-sample | 370 | 0.57 | 53.8% | 0.727 | -0.699 | 1.04 | 0.068 | 1.21 | 25.2 | 11.1 | 6 | 1.53 | 0.044 / 16.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -8.9 · 2020 -10.4 · 2021 -2.4 · 2022 21 · 2023 11.5 · 2024 5.4 · 2025 8.7. Long 441 trades 0.071R avg · short 334 trades -0.019R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.019
- pass — entry one bar later: OOS avg R: 0.061 (370 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 19: -0.007
- pass — random-entry baseline: p = 0.005 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020, 2021
- **FAIL** — long vs short: long 441 trades 0.071R avg, short 334 trades -0.019R avg
- pass — look-ahead probe: IS + OOS avg R 0.033 → 0.041 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -4.8 · 50% 17.1 · 95% 39.5
- 95th percentile max drawdown: 19R (bootstrap, 250 trades) · 17.7R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 21.1%
- Risk of ruin (equity to 70% within 250 trades): 0.02% at 1% risk · 2.38% at 2% risk

## Red flags
- **OOS expectancy < 50% of in-sample** (minor): IS 0R, OOS 0.068R
- **profit from fewer than 10% of trades** (minor): the best 4.9% of OOS trades hold all the net profit
- **one side carrying everything** (minor): long 441 trades 0.071R avg, short 334 trades -0.019R avg
- **dies without the top 5% winners** (minor): OOS avg R without the best 19: -0.007
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020, 2021

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: 0.044R
- met — OOS PF >= 1.2: PF 1.21
- met — p <= 0.05: p = 0.005
- **missed** — 0-1 minor red flags: 5 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 21.1%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.068R a trade, not enough to trust. Why: most of the in-sample edge did not carry into 2023–2025 (IS 0R, OOS 0.068R); the net profit rests on a handful of trades (the best 4.9% of OOS trades hold all the net profit); only one direction makes money (long 441 trades 0.071R avg, short 334 trades -0.019R avg); without its few best winners it loses (OOS avg R without the best 19: -0.007); it lost money in more than one year (losing years (IS + OOS): 2019, 2020, 2021); it misses "OOS expectancy > 0.05R at $0.50 spread" (0.044R). What would have to be true: the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; longs and shorts would both have to pay; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS expectancy > 0.05R at $0.50 spread".
