# exp-ny-orb-pml-x-be: WATCH

**Hypothesis.** The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by moving the stop to the entry once a trade has reached +`at` R, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 77e43454825e42ac, run 2026-12-05T09:19:55.527Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **at=1.5**.

| params | IS n | IS avg R |
|---|---|---|
| at=0.75 | 362 | 0.0152 |
| at=1 | 361 | 0.023 |
| at=1.5 | 362 | 0.0245 |

Neighbours: at=1 → 0.023.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 362 | 0.35 | 49.7% | 0.699 | -0.643 | 1.088 | 0.025 | 1.08 | 8.9 | 20.9 | 7 | 0.57 | -0.003 / -1.1 |
| out-of-sample | 337 | 0.52 | 54.6% | 0.748 | -0.687 | 1.09 | 0.097 | 1.31 | 32.6 | 9.8 | 6 | 2.06 | 0.073 / 24.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -5.6 · 2020 -5.7 · 2021 0 · 2022 19.7 · 2023 12.1 · 2024 8.6 · 2025 12.1. Long 400 trades 0.095R avg · short 299 trades 0.012R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.049
- pass — entry one bar later: OOS avg R: 0.093 (337 trades)
- pass — without the top 5% winners: OOS avg R without the best 17: 0.024
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020
- pass — long vs short: long 400 trades 0.095R avg, short 299 trades 0.012R avg
- pass — look-ahead probe: IS + OOS avg R 0.059 → 0.043 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 1.8 · 50% 24.2 · 95% 46.5
- 95th percentile max drawdown: 15.9R (bootstrap, 250 trades) · 14.8R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 13.4%
- Risk of ruin (equity to 70% within 250 trades): 0.01% at 1% risk · 0.81% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 6.8% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.073R
- met — OOS PF >= 1.2: PF 1.31
- met — p <= 0.05: p = 0.001
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 13.4%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.097R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 6.8% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2020). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
