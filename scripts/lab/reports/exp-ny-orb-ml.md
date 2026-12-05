# exp-ny-orb-ml: WATCH

**Hypothesis.** The exp-ny-orb trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition c4e8ae94e8f57b7d, run 2026-12-05T09:14:43.876Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 223 | 0.1035 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 223 | 0.21 | 56.1% | 0.726 | -0.691 | 1.051 | 0.103 | 1.34 | 23.1 | 8.8 | 5 | 1.81 | 0.077 / 17.2 |
| out-of-sample | 258 | 0.4 | 55% | 0.76 | -0.717 | 1.06 | 0.096 | 1.3 | 24.8 | 7.4 | 6 | 1.76 | 0.072 / 18.7 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -3.9 · 2020 -0.4 · 2021 2.8 · 2022 24.2 · 2023 6.8 · 2024 8.2 · 2025 9.3. Long 304 trades 0.119R avg · short 177 trades 0.065R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.049
- pass — entry one bar later: OOS avg R: 0.074 (265 trades)
- pass — without the top 5% winners: OOS avg R without the best 13: 0.024
- pass — random-entry baseline: p = 0.009 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020
- pass — long vs short: long 304 trades 0.119R avg, short 177 trades 0.065R avg
- pass — look-ahead probe: IS + OOS avg R 0.099 → 0.091 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 1.5 · 50% 24.1 · 95% 46.5
- 95th percentile max drawdown: 16.6R (bootstrap, 250 trades) · 14.1R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 13.4%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 1.12% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 6.6% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.072R
- met — OOS PF >= 1.2: PF 1.3
- met — p <= 0.05: p = 0.009
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 13.4%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.096R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 6.6% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2020). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
