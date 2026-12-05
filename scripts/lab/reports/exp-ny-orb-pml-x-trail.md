# exp-ny-orb-pml-x-trail: KILL

**Hypothesis.** The exp-ny-orb trades kept by the pooled meta-labeling filter (as exp-ny-orb-pml), managed by trailing the stop by `k` 15-minute ATRs from +1R (target kept or dropped), earn more per trade than with the method's own exit.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 7ed6c6002cb61b5f, run 2026-12-05T09:19:58.342Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **k=3, target=none**.

| params | IS n | IS avg R |
|---|---|---|
| k=1, target=keep | 361 | 0.0258 |
| k=1, target=none | 360 | 0.0422 |
| k=2, target=keep | 362 | 0.02 |
| k=2, target=none | 360 | 0.0294 |
| k=3, target=keep | 362 | 0.0172 |
| k=3, target=none | 360 | 0.0503 |

Neighbours: k=2, target=none → 0.0294; k=3, target=keep → 0.0172.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 360 | 0.35 | 48.1% | 0.775 | -0.62 | 1.25 | 0.05 | 1.16 | 18.1 | 19.9 | 7 | 0.92 | 0.023 / 8.3 |
| out-of-sample | 337 | 0.52 | 52.8% | 0.844 | -0.661 | 1.276 | 0.134 | 1.43 | 45.1 | 10.9 | 6 | 2.25 | 0.11 / 37.1 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -5.2 · 2020 -3.5 · 2021 -2.8 · 2022 29.1 · 2023 21.8 · 2024 14.5 · 2025 9.4. Long 399 trades 0.143R avg · short 298 trades 0.02R avg.

## Critic
- pass — costs x2: OOS avg R at $0.80 a trade: 0.086
- pass — entry one bar later: OOS avg R: 0.138 (337 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 17: -0.036
- pass — random-entry baseline: p = 0.001 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020, 2021
- pass — long vs short: long 399 trades 0.143R avg, short 298 trades 0.02R avg
- pass — look-ahead probe: IS + OOS avg R 0.091 → 0.043 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% 5.5 · 50% 33.3 · 95% 62.1
- 95th percentile max drawdown: 16.7R (bootstrap, 250 trades) · 15.8R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 10.7%
- Risk of ruin (equity to 70% within 250 trades): 0.00% at 1% risk · 0.79% at 2% risk

## Red flags
- **profit from fewer than 10% of trades** (minor): the best 3.6% of OOS trades hold all the net profit
- **dies without the top 5% winners** (minor): OOS avg R without the best 17: -0.036
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020, 2021

## Pass bar
- met — OOS expectancy > 0.05R at $0.50 spread: 0.11R
- met — OOS PF >= 1.2: PF 1.43
- met — p <= 0.05: p = 0.001
- **missed** — 0-1 minor red flags: 3 minor
- met — Monte Carlo P(loss after 100 trades) < 25%: 10.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.134R a trade, not enough to trust. Why: the net profit rests on a handful of trades (the best 3.6% of OOS trades hold all the net profit); without its few best winners it loses (OOS avg R without the best 17: -0.036); it lost money in more than one year (losing years (IS + OOS): 2019, 2020, 2021). What would have to be true: the profit would have to be spread over more of the trades; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser.
