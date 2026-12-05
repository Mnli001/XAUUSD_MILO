# kn-ema-m15: KILL

**Hypothesis.** On the m15 chart, EMA 5 crossing EMA 13 (the KN Smart TP SL indicator) with a 1.5 x ATR(14) stop reaches its R target before the stop more often than costs allow.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition d33b1ccdb7906292, run 2026-12-05T12:12:19.918Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=3, trend=both, session=ldn-ny** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1, trend=none, session=all | 3102 | -0.1337 |
| rr=1, trend=none, session=ldn-ny | 1756 | -0.1009 |
| rr=1, trend=h4, session=all | 2199 | -0.1552 |
| rr=1, trend=h4, session=ldn-ny | 1107 | -0.1039 |
| rr=1, trend=both, session=all | 1615 | -0.1558 |
| rr=1, trend=both, session=ldn-ny | 829 | -0.1071 |
| rr=2, trend=none, session=all | 2386 | -0.1352 |
| rr=2, trend=none, session=ldn-ny | 1523 | -0.0418 |
| rr=2, trend=h4, session=all | 1926 | -0.1358 |
| rr=2, trend=h4, session=ldn-ny | 1038 | -0.0291 |
| rr=2, trend=both, session=all | 1427 | -0.1394 |
| rr=2, trend=both, session=ldn-ny | 775 | -0.0368 |
| rr=3, trend=none, session=all | 2023 | -0.1305 |
| rr=3, trend=none, session=ldn-ny | 1380 | -0.0346 |
| rr=3, trend=h4, session=all | 1779 | -0.1266 |
| rr=3, trend=h4, session=ldn-ny | 997 | -0.0053 |
| rr=3, trend=both, session=all | 1334 | -0.1176 |
| rr=3, trend=both, session=ldn-ny | 749 | 0.0012 |

Neighbours: rr=2, trend=both, session=ldn-ny → -0.0368; rr=3, trend=h4, session=ldn-ny → -0.0053; rr=3, trend=both, session=all → -0.1176.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 749 | 0.72 | 30.2% | 2.56 | -1.104 | 2.318 | 0.001 | 1 | 0.9 | 77.4 | 18 | 0.02 | -0.058 / -43.8 |
| out-of-sample | 589 | 0.9 | 26.7% | 2.598 | -1.103 | 2.356 | -0.116 | 0.86 | -68.6 | 68.6 | 18 | -1.68 | -0.169 / -99.6 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 3.6 · 2020 -51.9 · 2021 1.1 · 2022 46.3 · 2023 -19.8 · 2024 -37.3 · 2025 -13.4. Long 879 trades -0.082R avg · short 459 trades 0.01R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.222
- **FAIL** — entry one bar later: OOS avg R: -0.136 (597 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 30: -0.281
- **FAIL** — random-entry baseline: p = 0.5554 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2023, 2024, 2025
- **FAIL** — long vs short: long 879 trades -0.082R avg, short 459 trades 0.01R avg
- pass — look-ahead probe: IS + OOS avg R -0.051 → -0.05 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -72.8 · 50% -29.5 · 95% 15.1
- 95th percentile max drawdown: 81R (bootstrap, 250 trades) · 107.2R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 75.7%
- Risk of ruin (equity to 70% within 250 trades): 58.73% at 1% risk · 88.09% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.169R
- **p-value > 0.05** (criterion): p = 0.5554
- **OOS expectancy < 50% of in-sample** (minor): IS 0.001R, OOS -0.116R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 879 trades -0.082R avg, short 459 trades 0.01R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.222
- **dies with the entry one bar later** (minor): OOS avg R: -0.136 (597 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 30: -0.281
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2023, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.169R
- **missed** — OOS PF >= 1.2: PF 0.86
- **missed** — p <= 0.05: p = 0.5554
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 75.7%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.116R a trade). Why: a realistic spread eats the whole edge (OOS -0.169R); random trades at the same hours do about as well (p = 0.5554); most of the in-sample edge did not carry into 2023–2025 (IS 0.001R, OOS -0.116R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 879 trades -0.082R avg, short 459 trades 0.01R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.222); fifteen minutes of delay at the entry kill it (OOS avg R: -0.136 (597 trades)); without its few best winners it loses (OOS avg R without the best 30: -0.281); it lost money in more than one year (losing years (IS + OOS): 2020, 2023, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.86); it misses "Monte Carlo P(loss after 100 trades) < 25%" (75.7%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
