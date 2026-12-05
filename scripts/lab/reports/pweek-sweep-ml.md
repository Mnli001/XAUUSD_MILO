# pweek-sweep-ml: KILL

**Hypothesis.** The pweek-sweep trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 35cd5af99695aa26, run 2026-12-05T09:14:51.434Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 94 | 0.1101 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 94 | 0.09 | 50% | 0.833 | -0.613 | 1.359 | 0.11 | 1.36 | 10.3 | 4 | 4 | 1.16 | 0.09 / 8.4 |
| out-of-sample | 72 | 0.11 | 43.1% | 0.785 | -0.605 | 1.297 | -0.007 | 0.98 | -0.5 | 5.9 | 5 | -0.06 | -0.023 / -1.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 3.7 · 2020 4.7 · 2021 -1.6 · 2022 3.5 · 2023 1.5 · 2024 -2.3 · 2025 0.5. Long 53 trades 0.108R avg · short 113 trades 0.037R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.039
- **FAIL** — entry one bar later: OOS avg R: -0.009 (73 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 4: -0.123
- **FAIL** — random-entry baseline: p = 0.3736 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2021, 2024
- pass — long vs short: long 53 trades 0.108R avg, short 113 trades 0.037R avg
- pass — look-ahead probe: IS + OOS avg R 0.059 → 0.028 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -24.8 · 50% -1.8 · 95% 21.9
- 95th percentile max drawdown: 32R (bootstrap, 250 trades) · 11.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 53.6%
- Risk of ruin (equity to 70% within 250 trades): 1.58% at 1% risk · 26.98% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.023R
- **p-value > 0.05** (criterion): p = 0.3736
- **OOS expectancy < 50% of in-sample** (minor): IS 0.11R, OOS -0.007R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.039
- **dies with the entry one bar later** (minor): OOS avg R: -0.009 (73 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 4: -0.123
- **more than one losing year** (minor): losing years (IS + OOS): 2021, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.023R
- **missed** — OOS PF >= 1.2: PF 0.98
- **missed** — p <= 0.05: p = 0.3736
- **missed** — 0-1 minor red flags: 5 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 53.6%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.007R a trade). Why: a realistic spread eats the whole edge (OOS -0.023R); random trades at the same hours do about as well (p = 0.3736); most of the in-sample edge did not carry into 2023–2025 (IS 0.11R, OOS -0.007R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.039); fifteen minutes of delay at the entry kill it (OOS avg R: -0.009 (73 trades)); without its few best winners it loses (OOS avg R without the best 4: -0.123); it lost money in more than one year (losing years (IS + OOS): 2021, 2024); it misses "OOS PF >= 1.2" (PF 0.98); it misses "Monte Carlo P(loss after 100 trades) < 25%" (53.6%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
