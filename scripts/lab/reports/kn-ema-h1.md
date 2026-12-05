# kn-ema-h1: KILL

**Hypothesis.** On the h1 chart, EMA 5 crossing EMA 13 (the KN Smart TP SL indicator) with a 1.5 x ATR(14) stop reaches its R target before the stop more often than costs allow.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 6eec1b28c43373b6, run 2026-12-05T12:12:10.084Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=2, trend=h4, session=ldn-ny** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1, trend=none, session=all | 801 | -0.0637 |
| rr=1, trend=none, session=ldn-ny | 570 | -0.1195 |
| rr=1, trend=h4, session=all | 441 | -0.0411 |
| rr=1, trend=h4, session=ldn-ny | 279 | 0.0165 |
| rr=1, trend=both, session=all | 317 | 0.0107 |
| rr=1, trend=both, session=ldn-ny | 206 | 0.0588 |
| rr=2, trend=none, session=all | 662 | -0.1023 |
| rr=2, trend=none, session=ldn-ny | 503 | -0.1895 |
| rr=2, trend=h4, session=all | 414 | -0.0046 |
| rr=2, trend=h4, session=ldn-ny | 263 | 0.0645 |
| rr=2, trend=both, session=all | 295 | 0.0092 |
| rr=2, trend=both, session=ldn-ny | 193 | 0.0441 |
| rr=3, trend=none, session=all | 598 | -0.073 |
| rr=3, trend=none, session=ldn-ny | 471 | -0.2222 |
| rr=3, trend=h4, session=all | 391 | -0.0159 |
| rr=3, trend=h4, session=ldn-ny | 254 | -0.0552 |
| rr=3, trend=both, session=all | 279 | 0.0148 |
| rr=3, trend=both, session=ldn-ny | 186 | -0.0467 |

Neighbours: rr=1, trend=h4, session=ldn-ny → 0.0165; rr=3, trend=h4, session=ldn-ny → -0.0552; rr=2, trend=none, session=ldn-ny → -0.1895; rr=2, trend=both, session=ldn-ny → 0.0441; rr=2, trend=h4, session=all → -0.0046.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 263 | 0.25 | 39.5% | 1.782 | -1.059 | 1.683 | 0.065 | 1.1 | 17 | 20.2 | 7 | 0.74 | 0.033 / 8.8 |
| out-of-sample | 208 | 0.32 | 33.2% | 1.871 | -1.056 | 1.771 | -0.085 | 0.88 | -17.8 | 23.2 | 8 | -0.88 | -0.112 / -23.4 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 2.2 · 2020 9 · 2021 -10.4 · 2022 12.7 · 2023 -6 · 2024 0 · 2025 -11.9. Long 257 trades 0.052R avg · short 214 trades -0.066R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.14
- **FAIL** — entry one bar later: OOS avg R: -0.085 (208 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 11: -0.2
- **FAIL** — random-entry baseline: p = 0.6653 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2021, 2023, 2025
- **FAIL** — long vs short: long 257 trades 0.052R avg, short 214 trades -0.066R avg
- pass — look-ahead probe: IS + OOS avg R -0.002 → -0.006 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -56.7 · 50% -21.7 · 95% 15
- 95th percentile max drawdown: 64.8R (bootstrap, 250 trades) · 41.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 73.3%
- Risk of ruin (equity to 70% within 250 trades): 40.44% at 1% risk · 79.82% at 2% risk

## Red flags
- **martingale / grid / no-stop (a loss beyond 1.5R)** (fatal): worst trade -1.54R before costs
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.112R
- **p-value > 0.05** (criterion): p = 0.6653
- **OOS expectancy < 50% of in-sample** (minor): IS 0.065R, OOS -0.085R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 257 trades 0.052R avg, short 214 trades -0.066R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.14
- **dies with the entry one bar later** (minor): OOS avg R: -0.085 (208 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 11: -0.2
- **more than one losing year** (minor): losing years (IS + OOS): 2021, 2023, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.112R
- **missed** — OOS PF >= 1.2: PF 0.88
- **missed** — p <= 0.05: p = 0.6653
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 73.3%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.085R a trade). Why: some losses run far past the planned stop (worst trade -1.54R before costs); a realistic spread eats the whole edge (OOS -0.112R); random trades at the same hours do about as well (p = 0.6653); most of the in-sample edge did not carry into 2023–2025 (IS 0.065R, OOS -0.085R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 257 trades 0.052R avg, short 214 trades -0.066R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.14); fifteen minutes of delay at the entry kill it (OOS avg R: -0.085 (208 trades)); without its few best winners it loses (OOS avg R without the best 11: -0.2); it lost money in more than one year (losing years (IS + OOS): 2021, 2023, 2025); it misses "OOS PF >= 1.2" (PF 0.88); it misses "Monte Carlo P(loss after 100 trades) < 25%" (73.3%). What would have to be true: every trade would need a hard stop that holds; the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
