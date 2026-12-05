# core-sessions-x-partial: WATCH

**Hypothesis.** The core-sessions trades, managed by closing a `size` share at +1R and running the rest to the target, earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition b80a77750a5df815, run 2026-12-05T09:19:22.734Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **size=0.33**.

| params | IS n | IS avg R |
|---|---|---|
| size=0.33 | 216 | 0.1096 |
| size=0.5 | 216 | 0.0873 |
| size=0.67 | 216 | 0.065 |

Neighbours: size=0.5 → 0.0873.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 216 | 0.21 | 49.1% | 1.07 | -0.816 | 1.311 | 0.11 | 1.26 | 23.7 | 8.7 | 7 | 1.49 | 0.085 / 18.3 |
| out-of-sample | 205 | 0.31 | 53.2% | 0.985 | -0.789 | 1.248 | 0.154 | 1.42 | 31.6 | 11.3 | 6 | 2.13 | 0.133 / 27.3 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -2.1 · 2020 3.6 · 2021 8.1 · 2022 14.4 · 2023 -3 · 2024 11.6 · 2025 22.6. Long 290 trades 0.162R avg · short 131 trades 0.063R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.113
- pass — entry one bar later: OOS avg R: 0.143 (205 trades)
- pass — without the top 5% winners: OOS avg R without the best 11: 0.048
- pass — random-entry baseline: p = 0.003 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2023
- pass — long vs short: long 290 trades 0.162R avg, short 131 trades 0.063R avg
- pass — look-ahead probe: IS + OOS avg R 0.131 → 0.098 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 12.1 · 50% 38.2 · 95% 65.1
- 95th percentile max drawdown: 16.1R (bootstrap, 250 trades) · 13.2R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 6.5%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.45% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 8.3% of OOS trades hold all the net profit
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2023

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.133R
- met — OOS PF >= 1.2: PF 1.42
- met — p <= 0.05: p = 0.003
- **missed** — 0-1 minor red flags: 2 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 6.5%

## Verdict: WATCH

**Autopsy.** WATCH: positive out of sample (0.154R a trade) but short of the pass bar, so it may only run as a 🧪 paper/forward method. Why: the net profit rests on a handful of trades (the best 8.3% of OOS trades hold all the net profit); it lost money in more than one year (losing years (IS + OOS): 2019, 2023). What would have to be true: the profit would have to be spread over more of the trades; no more than one year in 2019 → mid-2025 could be a loser.
