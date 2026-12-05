# pdhl-breakout-h4: KILL

**Hypothesis.** The first 15-minute close beyond the previous UTC day's high or low, 07:00–17:00 UTC in the 4-hour trend's direction, continues far enough to pay.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 4d40f4054ef1a1ed, run 2026-12-05T07:24:27.685Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **k=0.35, rr=3** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| k=0.15, rr=1.5 | 507 | -0.1882 |
| k=0.15, rr=2 | 507 | -0.1945 |
| k=0.15, rr=3 | 507 | -0.2415 |
| k=0.25, rr=1.5 | 507 | -0.1262 |
| k=0.25, rr=2 | 507 | -0.1229 |
| k=0.25, rr=3 | 507 | -0.1147 |
| k=0.35, rr=1.5 | 507 | -0.0294 |
| k=0.35, rr=2 | 507 | -0.0243 |
| k=0.35, rr=3 | 507 | -0.0012 |

Neighbours: k=0.25, rr=3 → -0.1147; k=0.35, rr=2 → -0.0243.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 507 | 0.49 | 39.8% | 1.263 | -0.838 | 1.506 | -0.001 | 1 | -0.6 | 28.5 | 14 | -0.02 | -0.025 / -12.8 |
| out-of-sample | 405 | 0.62 | 42.2% | 1.12 | -0.864 | 1.296 | -0.027 | 0.95 | -10.8 | 34.5 | 10 | -0.46 | -0.047 / -19 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -3.2 · 2020 2.1 · 2021 -9.5 · 2022 12.1 · 2023 -5.2 · 2024 -17.7 · 2025 16. Long 545 trades -0.004R avg · short 367 trades -0.026R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.067
- **FAIL** — entry one bar later: OOS avg R: -0.028 (405 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 21: -0.186
- **FAIL** — random-entry baseline: p = 0.4216 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2021, 2023, 2024
- **FAIL** — long vs short: long 545 trades -0.004R avg, short 367 trades -0.026R avg
- pass — look-ahead probe: IS + OOS avg R -0.012 → 0.01 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -36.4 · 50% -6.9 · 95% 23.5
- 95th percentile max drawdown: 44.5R (bootstrap, 250 trades) · 42.8R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 59.7%
- Risk of ruin (equity to 70% within 250 trades): 10.46% at 1% risk · 50.95% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.047R
- **p-value > 0.05** (criterion): p = 0.4216
- **OOS expectancy < 50% of in-sample** (minor): IS -0.001R, OOS -0.027R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 545 trades -0.004R avg, short 367 trades -0.026R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.067
- **dies with the entry one bar later** (minor): OOS avg R: -0.028 (405 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 21: -0.186
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2021, 2023, 2024

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.047R
- **missed** — OOS PF >= 1.2: PF 0.95
- **missed** — p <= 0.05: p = 0.4216
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 59.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.027R a trade). Why: a realistic spread eats the whole edge (OOS -0.047R); random trades at the same hours do about as well (p = 0.4216); most of the in-sample edge did not carry into 2023–2025 (IS -0.001R, OOS -0.027R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 545 trades -0.004R avg, short 367 trades -0.026R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.067); fifteen minutes of delay at the entry kill it (OOS avg R: -0.028 (405 trades)); without its few best winners it loses (OOS avg R without the best 21: -0.186); it lost money in more than one year (losing years (IS + OOS): 2019, 2021, 2023, 2024); it misses "OOS PF >= 1.2" (PF 0.95); it misses "Monte Carlo P(loss after 100 trades) < 25%" (59.7%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
