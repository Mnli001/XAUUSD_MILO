# exp-rsi-pullback-ml: KILL

**Hypothesis.** The exp-rsi-pullback trades that an L2 logistic model of its own 2019–2022 trades (trend, volatility, range, stop, time, distance to yesterday's and the week's levels, 5-day return, its last 10 closed trades, spread to stop) rates likely to win, kept above the in-sample threshold, earn more per trade than all of them.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition ab4e9c60d95a1456, run 2026-12-05T09:14:45.574Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 431 | 0.0534 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 431 | 0.41 | 44.3% | 1.327 | -0.96 | 1.382 | 0.053 | 1.1 | 23 | 28 | 7 | 0.89 | 0.012 / 5.1 |
| out-of-sample | 371 | 0.57 | 40.4% | 1.281 | -0.967 | 1.324 | -0.058 | 0.9 | -21.6 | 27.1 | 11 | -0.93 | -0.094 / -34.9 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -6.1 · 2020 -6.6 · 2021 -14.9 · 2022 46.2 · 2023 -0.5 · 2024 -9.5 · 2025 -16.8. Long 503 trades -0.056R avg · short 299 trades 0.099R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.13
- **FAIL** — entry one bar later: OOS avg R: -0.06 (344 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 19: -0.167
- **FAIL** — random-entry baseline: p = 0.4565 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020, 2021, 2023, 2024, 2025
- **FAIL** — long vs short: long 503 trades -0.056R avg, short 299 trades 0.099R avg
- pass — look-ahead probe: IS + OOS avg R 0.002 → 0.056 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -46.1 · 50% -14.9 · 95% 17.1
- 95th percentile max drawdown: 52.9R (bootstrap, 250 trades) · 49.1R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 69.1%
- Risk of ruin (equity to 70% within 250 trades): 22.21% at 1% risk · 67.22% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.094R
- **p-value > 0.05** (criterion): p = 0.4565
- **OOS expectancy < 50% of in-sample** (minor): IS 0.053R, OOS -0.058R
- **single-year dependence** (minor): IS + OOS 1.4R, best year 46.2R
- **one side carrying everything** (minor): long 503 trades -0.056R avg, short 299 trades 0.099R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.13
- **dies with the entry one bar later** (minor): OOS avg R: -0.06 (344 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 19: -0.167
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020, 2021, 2023, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.094R
- **missed** — OOS PF >= 1.2: PF 0.9
- **missed** — p <= 0.05: p = 0.4565
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 69.1%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.058R a trade). Why: a realistic spread eats the whole edge (OOS -0.094R); random trades at the same hours do about as well (p = 0.4565); most of the in-sample edge did not carry into 2023–2025 (IS 0.053R, OOS -0.058R); one good year carries the whole record (IS + OOS 1.4R, best year 46.2R); only one direction makes money (long 503 trades -0.056R avg, short 299 trades 0.099R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.13); fifteen minutes of delay at the entry kill it (OOS avg R: -0.06 (344 trades)); without its few best winners it loses (OOS avg R without the best 19: -0.167); it lost money in more than one year (losing years (IS + OOS): 2019, 2020, 2021, 2023, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.9); it misses "Monte Carlo P(loss after 100 trades) < 25%" (69.1%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the other years together would have to be positive; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
