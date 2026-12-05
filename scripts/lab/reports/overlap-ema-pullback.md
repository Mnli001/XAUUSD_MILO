# overlap-ema-pullback: KILL

**Hypothesis.** In a strong daily trend with the 4-hour trend agreeing, a 15-minute pullback to the 20 EMA during the London–New York overlap (12:00–16:00 UTC) resumes the trend.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 8725f248db56963c, run 2026-12-05T07:24:33.857Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **thr=65, rr=1.5** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| thr=35, rr=1.5 | 541 | -0.0486 |
| thr=35, rr=2 | 519 | -0.0699 |
| thr=50, rr=1.5 | 445 | -0.0085 |
| thr=50, rr=2 | 428 | -0.0217 |
| thr=65, rr=1.5 | 347 | 0.0087 |
| thr=65, rr=2 | 333 | 0.0077 |

Neighbours: thr=50, rr=1.5 → -0.0085; thr=65, rr=2 → 0.0077.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 347 | 0.33 | 47.3% | 1.076 | -0.948 | 1.135 | 0.009 | 1.02 | 3 | 20.4 | 12 | 0.15 | -0.036 / -12.6 |
| out-of-sample | 282 | 0.43 | 39% | 1.091 | -0.965 | 1.13 | -0.163 | 0.72 | -46 | 47.4 | 9 | -2.55 | -0.202 / -56.9 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 2.3 · 2020 -12.7 · 2021 -2.1 · 2022 13.9 · 2023 -23.4 · 2024 -9.4 · 2025 -13.9. Long 485 trades -0.111R avg · short 144 trades 0.077R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.241
- **FAIL** — entry one bar later: OOS avg R: -0.184 (297 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 15: -0.254
- **FAIL** — random-entry baseline: p = 0.9061 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2021, 2023, 2024, 2025
- **FAIL** — long vs short: long 485 trades -0.111R avg, short 144 trades 0.077R avg
- pass — look-ahead probe: IS + OOS avg R -0.068 → -0.065 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -68.6 · 50% -41.4 · 95% -13.4
- 95th percentile max drawdown: 72.4R (bootstrap, 250 trades) · 58.8R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 93.6%
- Risk of ruin (equity to 70% within 250 trades): 72.53% at 1% risk · 96.87% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.202R
- **p-value > 0.05** (criterion): p = 0.9061
- **OOS expectancy < 50% of in-sample** (minor): IS 0.009R, OOS -0.163R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 485 trades -0.111R avg, short 144 trades 0.077R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.241
- **dies with the entry one bar later** (minor): OOS avg R: -0.184 (297 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 15: -0.254
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2021, 2023, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.202R
- **missed** — OOS PF >= 1.2: PF 0.72
- **missed** — p <= 0.05: p = 0.9061
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 93.6%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.163R a trade). Why: a realistic spread eats the whole edge (OOS -0.202R); random trades at the same hours do about as well (p = 0.9061); most of the in-sample edge did not carry into 2023–2025 (IS 0.009R, OOS -0.163R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 485 trades -0.111R avg, short 144 trades 0.077R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.241); fifteen minutes of delay at the entry kill it (OOS avg R: -0.184 (297 trades)); without its few best winners it loses (OOS avg R without the best 15: -0.254); it lost money in more than one year (losing years (IS + OOS): 2020, 2021, 2023, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.72); it misses "Monte Carlo P(loss after 100 trades) < 25%" (93.6%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
