# ny-1500-fade: KILL

**Hypothesis.** A 13:30→15:00 UTC move of at least k daily ATR (the US data spike) overshoots, so fading it at the 15:00 UTC (10:00 ET) close pays before 20:00 UTC.

Data 2019-01-01 → 2026-11-24 (hash 695dfe74d4cb4458), definition 2aec0bc976bde726, run 2026-12-05T07:24:25.139Z. In-sample 2019-01-01 → 2022-12-31, out-of-sample 2023-01-01 → 2025-06-30, final hold-out 2025-07-01 → end (sealed: opened only for a PASS candidate).

## Parameters
Chosen on in-sample average R: **k=0.3, rr=2** — **FRAGILE**.

| params | IS n | IS avg R |
|---|---|---|
| k=0.3, rr=1 | 198 | -0.1114 |
| k=0.3, rr=1.5 | 198 | -0.0966 |
| k=0.3, rr=2 | 198 | -0.0824 |
| k=0.5, rr=1 | 72 | -0.2605 |
| k=0.5, rr=1.5 | 72 | -0.2115 |
| k=0.5, rr=2 | 72 | -0.1551 |
| k=0.7, rr=1 | 28 | -0.3837 |
| k=0.7, rr=1.5 | 28 | -0.448 |
| k=0.7, rr=2 | 28 | -0.4658 |

Neighbours: k=0.5, rr=2 → -0.1551; k=0.3, rr=1.5 → -0.0966.

## Metrics (R after $0.30 spread + slippage; last column at $0.50 spread: avg / total)
| segment | n | /day | win | avg win | avg loss | payoff | expectancy | PF | total | max DD | losing streak | t | $0.50 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| in-sample | 198 | 0.19 | 41.9% | 1.252 | -1.046 | 1.198 | -0.082 | 0.86 | -16.3 | 23.9 | 9 | -0.94 | -0.146 / -28.8 |
| out-of-sample | 171 | 0.26 | 38% | 1.478 | -1.071 | 1.38 | -0.102 | 0.85 | -17.5 | 19.3 | 10 | -1.02 | -0.167 / -28.5 |
| final hold-out | sealed | | | | | | | | | | | | |

Per year (IS + OOS, R): 2019 0.9 · 2020 -1.1 · 2021 -14.3 · 2022 -2 · 2023 -6.3 · 2024 -9.3 · 2025 -1.9. Long 185 trades -0.179R avg · short 184 trades -0.004R avg.

## Critic
- **FAIL** — costs x2: OOS avg R at $0.80 a trade: -0.231
- **FAIL** — entry one bar later: OOS avg R: -0.102 (171 trades)
- **FAIL** — without the top 5% winners: OOS avg R without the best 9: -0.216
- **FAIL** — random-entry baseline: p = 0.4376 over 1000 replications (same count, same hours, random day and side)
- **FAIL** — per-year: losing years (IS + OOS): 2020, 2021, 2022, 2023, 2024, 2025
- **FAIL** — long vs short: long 185 trades -0.179R avg, short 184 trades -0.004R avg
- pass — look-ahead probe: IS + OOS avg R -0.092 → -0.073 with the inputs one more bar old

## Monte Carlo (10,000 runs on the OOS trades)
- Total R after 250 trades: 5% -59.1 · 50% -26.1 · 95% 7.9
- 95th percentile max drawdown: 65.3R (bootstrap, 250 trades) · 36.6R (the real trades reshuffled)
- P(total R < 0 after 100 trades): 79.0%
- Risk of ruin (equity to 70% within 250 trades): 45.80% at 1% risk · 85.10% at 2% risk

## Red flags
- **expectancy <= 0 at $0.50 spread** (criterion): OOS -0.167R
- **p-value > 0.05** (criterion): p = 0.4376
- **OOS expectancy < 50% of in-sample** (minor): IS -0.082R, OOS -0.102R
- **FRAGILE params** (minor): a neighbour of the chosen parameters loses in-sample
- **one side carrying everything** (minor): long 185 trades -0.179R avg, short 184 trades -0.004R avg
- **dies at double costs** (minor): OOS avg R at $0.80 a trade: -0.231
- **dies with the entry one bar later** (minor): OOS avg R: -0.102 (171 trades)
- **dies without the top 5% winners** (minor): OOS avg R without the best 9: -0.216
- **more than one losing year** (minor): losing years (IS + OOS): 2020, 2021, 2022, 2023, 2024, 2025

## Pass bar
- **missed** — OOS expectancy > 0.05R at $0.50 spread: -0.167R
- **missed** — OOS PF >= 1.2: PF 0.85
- **missed** — p <= 0.05: p = 0.4376
- **missed** — 0-1 minor red flags: 7 minor
- **missed** — Monte Carlo P(loss after 100 trades) < 25%: 79%

## Verdict: KILL

**Autopsy.** KILL: out of sample it lost (-0.102R a trade). Why: a realistic spread eats the whole edge (OOS -0.167R); random trades at the same hours do about as well (p = 0.4376); most of the in-sample edge did not carry into 2023–2025 (IS -0.082R, OOS -0.102R); the chosen settings sit on a peak: their neighbours lose (a neighbour of the chosen parameters loses in-sample); only one direction makes money (long 185 trades -0.179R avg, short 184 trades -0.004R avg); doubling the costs makes it lose (OOS avg R at $0.80 a trade: -0.231); fifteen minutes of delay at the entry kill it (OOS avg R: -0.102 (171 trades)); without its few best winners it loses (OOS avg R without the best 9: -0.216); it lost money in more than one year (losing years (IS + OOS): 2020, 2021, 2022, 2023, 2024, 2025); it misses "OOS PF >= 1.2" (PF 0.85); it misses "Monte Carlo P(loss after 100 trades) < 25%" (79%). What would have to be true: the average trade would have to make more than the extra cost; the real trades would have to beat 95% of random ones; the out-of-sample average would have to hold at least half the in-sample one; nearby settings would have to make money too; longs and shorts would both have to pay; the edge per trade would have to be wider than the costs twice over; the edge would have to survive a slightly late fill; the typical trade would have to be profitable, not just the outliers; no more than one year in 2019 → mid-2025 could be a loser; it would have to meet "OOS PF >= 1.2"; it would have to meet "Monte Carlo P(loss after 100 trades) < 25%".
