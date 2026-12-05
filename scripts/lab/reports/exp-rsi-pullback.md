# exp-rsi-pullback: KILL

**Hypothesis.** In a strong 4-hour trend (|score| >= 35), a 15-minute RSI(14) cross back over 40 (under 60 for shorts) 07:00–18:00 UTC reaches 2R before a 0.2 daily ATR stop.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 65f62293ed44041c, run 2026-12-05T07:24:17.760Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **(deployed, no grid)**.

| params | IS n | IS avg R |
|---|---|---|
| (deployed, no grid) | 662 | -0.0124 |

Neighbours: none (single cell).

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 662 | 0.63 | 40.9% | 1.389 | -0.984 | 1.412 | -0.012 | 0.98 | -8.2 | 40.5 | 10 | -0.25 | -0.054 / -35.5 |
| out-of-sample | 553 | 0.85 | 40.5% | 1.378 | -0.972 | 1.417 | -0.02 | 0.96 | -11.2 | 35.4 | 9 | -0.38 | -0.056 / -30.8 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -3.5 · 2020 -12.8 · 2021 -23.9 · 2022 24.7 · 2023 10.2 · 2024 -16 · 2025 -12.9. Long 742 trades -0.049R avg · short 473 trades 0.036R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.091
- **FAIL** — entry one bar later: OOS avg R: -0.018 (564 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 28: -0.125
- **FAIL** — random-entry baseline: p = 0.1688 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2020, 2021, 2024, 2025
- **FAIL** — long vs short: long 742 trades -0.049R avg, short 473 trades 0.036R avg
- pass — look-ahead probe: IS + OOS avg R -0.016 → -0.026 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -37.4 · 50% -5.3 · 95% 27.7
- 95th percentile max drawdown: 46.1R (bootstrap, 250 trades) · 52.9R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 57.1%
- Risk of ruin (equity to 70% within 250 trades): 11.71% at 1% risk · 51.32% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.056R
- **p-value > 0.05** (criterion): p = 0.1688
- **OOS expectancy < 50% of in-sample** (minor): IS -0.012R, OOS -0.02R
- **one side carrying everything** (minor): long 742 trades -0.049R avg, short 473 trades 0.036R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.091
- **dies with the entry one bar later** (minor): OOS avg R: -0.018 (564 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 28: -0.125
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2020, 2021, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.056R
- **missed** — OOS PF >= 1.2: PF 0.96
- **missed** — p <= 0.05: p = 0.1688
- **missed** — 0-1 minor red flags: 6 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 57.1%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.02R a trade). Why: a realistic spread eats the whole edge (OOS -0.056R); random trades at the same hours do about as well (p = 0.1688); most of the in-sample edge did not carry into 2023–2025 (IS -0.012R, OOS -0.02R); only one direction makes money (long 742 trades -0.049R avg, short 473 trades 0.036R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.091); fifteen minutes of delay at the entry kill it (OOS avg R: -0.018 (564 trades)); without its few best winners it loses (OOS avg R without the best 28: -0.125); it lost money in more than one year (losing years (IS + OOS): 2019, 2020, 2021, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.96); it misses "Monte Carlo P(loss after 100 trades) < 25%" (57.1%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
