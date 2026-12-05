# exp-ny-orb-pml-x-partial: WATCH

**Hypothesis.** The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by closing a `size` share at +1R and running the rest to the target, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 4c30d4724c548291, run 2026-12-05T09:19:56.815Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **size=0.67**.

| params | IS n | IS avg R |
|---|---|---|
| size=0.33 | 362 | 0.03 |
| size=0.5 | 361 | 0.0318 |
| size=0.67 | 361 | 0.0346 |

Neighbours: size=0.5 → 0.0318.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 361 | 0.35 | 52.1% | 0.654 | -0.639 | 1.024 | 0.035 | 1.11 | 12.5 | 17.2 | 7 | 0.85 | 0.007 / 2.6 |
| out-of-sample | 337 | 0.52 | 57% | 0.683 | -0.685 | 0.998 | 0.095 | 1.32 | 31.8 | 9.9 | 6 | 2.17 | 0.071 / 23.9 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -3.6 · 2020 -2.3 · 2021 1.6 · 2022 16.2 · 2023 8.6 · 2024 11 · 2025 13.2. Long 400 trades 0.089R avg · short 298 trades 0.029R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.047
- pass — entry one bar later: OOS avg R: 0.093 (337 trades)
- pass — without the top 5% winners: OOS avg R without the best 17: 0.023
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020
- pass — long vs short: long 400 trades 0.089R avg, short 298 trades 0.029R avg
- pass — look-ahead probe: IS + OOS avg R 0.064 → 0.047 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 3.1 · 50% 23.7 · 95% 44.5
- 95th percentile max drawdown: 14.6R (bootstrap, 250 trades) · 13.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 12.2%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.52% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 7.1% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.071R
- met — OOS PF >= 1.2: PF 1.32
- met — p <= 0.05: p = 0.001
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 12.2%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.095R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 7.1% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2020). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
