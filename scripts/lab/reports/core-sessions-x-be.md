# core-sessions-x-be: WATCH

**Hypothesis.** The core-sessions trades, managed by moving the stop to the entry once a trade has reached +`at` R, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition e47040ae696f9bcd, run 2026-12-05T09:19:20.144Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **at=1.5**.

| params | IS n | IS avg R |
|---|---|---|
| at=0.75 | 216 | 0.1408 |
| at=1 | 216 | 0.1136 |
| at=1.5 | 216 | 0.1507 |

Neighbours: at=1 → 0.1136.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 216 | 0.21 | 46.8% | 1.237 | -0.804 | 1.54 | 0.151 | 1.35 | 32.5 | 8.9 | 7 | 1.84 | 0.126 / 27.2 |
| out-of-sample | 205 | 0.31 | 49.8% | 1.145 | -0.77 | 1.487 | 0.183 | 1.47 | 37.4 | 11.7 | 8 | 2.25 | 0.162 / 33.2 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -1.4 · 2020 4.6 · 2021 11 · 2022 18.6 · 2023 -1.5 · 2024 17.5 · 2025 22.2. Long 290 trades 0.206R avg · short 131 trades 0.079R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.141
- pass — entry one bar later: OOS avg R: 0.167 (205 trades)
- pass — without the top 5% winners: OOS avg R without the best 11: 0.049
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2023
- pass — long vs short: long 290 trades 0.206R avg, short 131 trades 0.079R avg
- pass — look-ahead probe: IS + OOS avg R 0.166 → 0.117 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 16.3 · 50% 45.4 · 95% 75.8
- 95th percentile max drawdown: 17R (bootstrap, 250 trades) · 14.1R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 5.3%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.58% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 7.8% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2023

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.162R
- met — OOS PF >= 1.2: PF 1.47
- met — p <= 0.05: p = 0.001
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 5.3%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.183R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 7.8% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2023). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
