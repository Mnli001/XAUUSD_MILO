# exp-ny-orb-pml-x-target: WATCH

**Hypothesis.** The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by setting the target to `rr` R, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 266a503ebc007e2e, run 2026-12-05T09:20:00.813Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=2**.

| params | IS n | IS avg R |
|---|---|---|
| rr=2 | 361 | 0.053 |
| rr=3 | 361 | 0.044 |
| rr=4 | 361 | 0.0395 |

Neighbours: rr=3 → 0.044.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 361 | 0.35 | 49.6% | 0.761 | -0.643 | 1.183 | 0.053 | 1.16 | 19.1 | 18.2 | 7 | 1.13 | 0.026 / 9.3 |
| out-of-sample | 337 | 0.52 | 53.4% | 0.799 | -0.683 | 1.17 | 0.109 | 1.34 | 36.6 | 11.2 | 6 | 2.15 | 0.085 / 28.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -4.1 · 2020 -4.3 · 2021 2.7 · 2022 24.1 · 2023 19.9 · 2024 9 · 2025 7.7. Long 399 trades 0.116R avg · short 299 trades 0.031R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.061
- pass — entry one bar later: OOS avg R: 0.103 (337 trades)
- pass — without the top 5% winners: OOS avg R without the best 17: 0.011
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020
- pass — long vs short: long 399 trades 0.116R avg, short 299 trades 0.031R avg
- pass — look-ahead probe: IS + OOS avg R 0.08 → 0.056 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 3 · 50% 27.1 · 95% 51.3
- 95th percentile max drawdown: 16.4R (bootstrap, 250 trades) · 15.4R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 12.7%
- Risk of ruin (equity to 70% within 250 trades): 0.01% at 1% risk · 0.84% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 5.6% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.085R
- met — OOS PF >= 1.2: PF 1.34
- met — p <= 0.05: p = 0.001
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 12.7%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.109R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 5.6% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2020). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
