# shanghai-open-breakout: KILL

**Hypothesis.** The first 15-minute close beyond the 00:00–01:00 UTC (Shanghai open) range, 01:00–05:00 UTC with the daily and 4-hour trends, starts the day's move and reaches its target before 20:00 UTC.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 05349a188c68a565, run 2026-12-05T07:24:38.948Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **rr=3, stop=edge** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| rr=1.5, stop=mid | 295 | -0.2123 |
| rr=1.5, stop=edge | 315 | -0.1595 |
| rr=2, stop=mid | 295 | -0.2281 |
| rr=2, stop=edge | 315 | -0.1413 |
| rr=3, stop=mid | 295 | -0.2593 |
| rr=3, stop=edge | 315 | -0.1344 |

Neighbours: rr=2, stop=edge → -0.1413; rr=3, stop=mid → -0.2593.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 315 | 0.3 | 26.3% | 2.549 | -1.094 | 2.329 | -0.134 | 0.83 | -42.3 | 63.1 | 14 | -1.44 | -0.191 / -60 |
| out-of-sample | 296 | 0.45 | 31.1% | 2.444 | -1.095 | 2.233 | 0.005 | 1.01 | 1.5 | 45.6 | 16 | 0.05 | -0.045 / -13.3 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 -6.4 · 2020 3.4 · 2021 -22.8 · 2022 -17.7 · 2023 -16.1 · 2024 2.6 · 2025 15.3. Long 401 trades 0.04R avg · short 210 trades -0.27R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.095
- **FAIL** — entry one bar later: OOS avg R: -0.008 (296 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 15: -0.152
- **FAIL** — random-entry baseline: p = 0.3037 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2019, 2021, 2022, 2023
- **FAIL** — long vs short: long 401 trades 0.04R avg, short 210 trades -0.27R avg
- pass — look-ahead probe: IS + OOS avg R -0.067 → -0.059 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -41.9 · 50% 1.2 · 95% 46.3
- 95th percentile max drawdown: 56.4R (bootstrap, 250 trades) · 45.5R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 49.3%
- Risk of ruin (equity to 70% within 250 trades): 18.97% at 1% risk · 56.00% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.045R
- **p-value > 0.05** (criterion): p = 0.3037
- **OOS expectancy < 50% of in-sample** (minor): IS -0.134R, OOS 0.005R
- **profit from fewer than 10% of trades** (minor): the best 0.3% of OOS trades hold all the net profit
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 401 trades 0.04R avg, short 210 trades -0.27R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.095
- **dies with the entry one bar later** (minor): OOS avg R: -0.008 (296 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 15: -0.152
- **more than one losing year** (minor): losing years (IS + OOS): 2019, 2021, 2022, 2023

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.045R
- **missed** — OOS PF >= 1.2: PF 1.01
- **missed** — p <= 0.05: p = 0.3037
- **missed** — 0-1 minor red flags: 8 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 49.3%

## Verdict: KILL

**Autopsy.** KILL: out of sample it made 0.005R a trade, not enough to trust. Why: a realistic spread eats the whole edge (OOS -0.045R); random trades at the same hours do about as well (p = 0.3037); most of the in-sample edge did not carry into 2023–2025 (IS -0.134R, OOS 0.005R); the net profit rests on a handful of trades (the best 0.3% of OOS trades hold all the net profit); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 401 trades 0.04R avg, short 210 trades -0.27R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.095); fifteen minutes of delay at the entry kill it (OOS avg R: -0.008 (296 trades)); without its few best winners it loses (OOS avg R without the best 15: -0.152); it lost money in more than one year (losing years (IS + OOS): 2019, 2021, 2022, 2023); it misses "OOS PF >= 1.2" (PF 1.01); it misses "Monte Carlo P(loss after 100 trades) < 25%" (49.3%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; the profit would have to be spread over more of the trades; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
