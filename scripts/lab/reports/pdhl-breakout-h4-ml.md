# pdhl-breakout-h4-ml: KILL

**Hypothesis.** The pdhl-breakout-h4 trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 4ebe21089272a7fb, run 2026-12-05T09:14:49.074Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 355 | 0.1278 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 355 | 0.34 | 43.9% | 1.332 | -0.817 | 1.632 | 0.128 | 1.28 | 45.4 | 14.9 | 14 | 1.88 | 0.102 / 36.4 |
| out-of-sample | 286 | 0.44 | 38.1% | 1.199 | -0.855 | 1.403 | -0.072 | 0.86 | -20.6 | 40.3 | 9 | -1.03 | -0.094 / -26.9 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 1 · 2020 17.2 · 2021 3.1 · 2022 23.8 · 2023 -9.3 · 2024 -15 · 2025 6.1. Long 415 trades 0.037R avg · short 226 trades 0.041R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.116
- **FAIL** — entry one bar later: OOS avg R: -0.047 (298 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 15: -0.24
- **FAIL** — random-entry baseline: p = 0.7313 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2023, 2024
- pass — long vs short: long 415 trades 0.037R avg, short 226 trades 0.041R avg
- pass — look-ahead probe: IS + OOS avg R 0.039 → 0.01 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -48.7 · 50% -18.3 · 95% 13.2
- 95th percentile max drawdown: 55R (bootstrap, 250 trades) · 43.5R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 73.5%
- Risk of ruin (equity to 70% within 250 trades): 27.54% at 1% risk · 73.17% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.094R
- **p-value > 0.05** (criterion): p = 0.7313
- **OOS expectancy < 50% of in-sample** (minor): IS 0.128R, OOS -0.072R
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.116
- **dies with the entry one bar later** (minor): OOS avg R: -0.047 (298 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 15: -0.24
- **more than one losing year** (minor): losing years (IS + OOS): 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.094R
- **missed** — OOS PF >= 1.2: PF 0.86
- **missed** — p <= 0.05: p = 0.7313
- **missed** — 0-1 minor red flags: 5 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 73.5%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.072R a trade). Why: a realistic spread eats the whole edge (OOS -0.094R); random trades at the same hours do about as well (p = 0.7313); most of the in-sample edge did not carry into 2023–2025 (IS 0.128R, OOS -0.072R); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.116); fifteen minutes of delay at the entry kill it (OOS avg R: -0.047 (298 trades)); without its few best winners it loses (OOS avg R without the best 15: -0.24); it lost money in more than one year (losing years (IS + OOS): 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.86); it misses "Monte Carlo P(loss after 100 trades) < 25%" (73.5%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
