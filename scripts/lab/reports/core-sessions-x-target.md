# core-sessions-x-target: WATCH

**Hypothesis.** The core-sessions trades, managed by setting the target to `rr` R, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 6de3fb7310df8466, run 2026-12-05T09:19:31.942Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=2**.

| params | IS n | IS avg R |
|---|---|---|
| rr=2 | 216 | 0.1393 |
| rr=3 | 216 | 0.1353 |
| rr=4 | 216 | 0.1332 |

Neighbours: rr=3 → 0.1353.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 216 | 0.21 | 48.1% | 1.181 | -0.828 | 1.426 | 0.139 | 1.32 | 30.1 | 8.8 | 7 | 1.78 | 0.115 / 24.7 |
| out-of-sample | 205 | 0.31 | 52.2% | 1.097 | -0.837 | 1.311 | 0.173 | 1.43 | 35.4 | 13.2 | 6 | 2.16 | 0.152 / 31.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -2.4 · 2020 5.2 · 2021 7.8 · 2022 19.5 · 2023 -5 · 2024 15.2 · 2025 26.3. Long 290 trades 0.196R avg · short 131 trades 0.066R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.131
- pass — entry one bar later: OOS avg R: 0.157 (205 trades)
- pass — without the top 5% winners: OOS avg R without the best 11: 0.071
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2023
- pass — long vs short: long 290 trades 0.196R avg, short 131 trades 0.066R avg
- pass — look-ahead probe: IS + OOS avg R 0.155 → 0.126 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 14.1 · 50% 42.8 · 95% 72.6
- 95th percentile max drawdown: 17.4R (bootstrap, 250 trades) · 14.3R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 6.2%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.69% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 8.8% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2023

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.152R
- met — OOS PF >= 1.2: PF 1.43
- met — p <= 0.05: p = 0.001
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 6.2%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.173R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 8.8% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2023). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
