# exp-smc-ob: KILL

**Hypothesis.** After a swing sweep, a reclaim and a break of structure, the first close back out of the order block / FVG in the 4-hour trend's direction (07:00–18:00 UTC) reaches 3R before a stop beyond the sweep.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition c5ad8d498e41e6fb, run 2026-12-05T07:24:16.954Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 182 | -0.0338 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 182 | 0.17 | 39% | 1.305 | -0.89 | 1.466 | -0.034 | 0.94 | -6.2 | 20.3 | 7 | -0.35 | -0.068 / -12.4 |
| out-of-sample | 120 | 0.18 | 45% | 1.332 | -0.813 | 1.639 | 0.152 | 1.34 | 18.3 | 6.9 | 6 | 1.25 | 0.124 / 14.8 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -5.6 · 2020 -5.9 · 2021 0.7 · 2022 3.6 · 2023 13.4 · 2024 4.7 · 2025 0.1. Long 175 trades 0.108R avg · short 127 trades -0.053R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.095
- pass — entry one bar later: OOS avg R: 0.152 (120 trades)
- pass — without the top 5% winners: OOS avg R without the best 6: 0.006
- pass — random-entry baseline: p = 0.02 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020
- **FAIL** — long vs short: long 175 trades 0.108R avg, short 127 trades -0.053R avg
- pass — look-ahead probe: IS + OOS avg R 0.04 → 0.054 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 3.7 · 50% 37.9 · 95% 73.1
- 95th percentile max drawdown: 23.2R (bootstrap, 250 trades) · 14.8R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 12.6%
- Risk of ruin (equity to 70% within 250 trades): 0.09% at 1% risk · 4.22% at 2% risk

## Red flags
- **OOS expectancy < 50% of in-sample** (minor): IS -0.034R, OOS 0.152R
- **profit from fewer than 10% of trades** (minor): the best 5.8% of OOS trades hold all the net profit
- **single-year dependence** (minor): IS + OOS 12.1R, best year 13.4R
- **one side carrying everything** (minor): long 175 trades 0.108R avg, short 127 trades -0.053R avg
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.124R
- met — OOS PF >= 1.2: PF 1.34
- met — p <= 0.05: p = 0.02
- **missed** — 0-1 minor red flags: 5 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 12.6%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.152R a trade, not enough to trust. Why: most of the in-sample edge did not carry into 2023–2025 (IS -0.034R, OOS 0.152R); the net profit rests on a handful of trades (the best 5.8% of OOS trades hold all the net profit); one good year carries the whole record (IS + OOS 12.1R, best year 13.4R); only one direction makes money (long 175 trades 0.108R avg, short 127 trades -0.053R avg); it lost money in more than one year (losing years (IS + OOS): 2019, 2020). What would have to be true: the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; the other years together would have to be positive; longs and shorts would both have to pay; no more than one year in 2019 → mid-2025 could be a loser.
